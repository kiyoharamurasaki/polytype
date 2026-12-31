const lineStartProhibited = /^[、。，．）」』］】〉》！？!?)\]・ーぁぃぅぇぉっゃゅょァィゥェォッャュョ々ゎヮヵヶ：；:;…‥—―─％”’〕｝]/u;
const lineEndProhibited = /^[（「『［【〈《(\[“‘〔｛]$/u;
const wordJoiner = "\u2060";
const softHyphen = "\u00AD";
const latinLetter = /^[\p{Script=Latin}\u2019'-]$/u;
const hardHyphen = /^[-‐]$/u;
const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" });
const listItemBlocks = "p, ol, ul, blockquote, pre, div, figure, table";
const indivisibleInline = "[data-footnote], .keep-together, .katex, img, svg, ruby";

function blockListItem(element) {
  return element.matches("li") && [...element.childNodes].every(node =>
    node.nodeType === 1 ? node.matches(listItemBlocks) : !node.textContent.trim());
}

function paragraphBoundaries(paragraph) {
  const points = [];
  function visit(parent) {
    parent.childNodes.forEach((node, index) => {
      if (node.nodeType === 3) {
        for (const { index, segment } of segmenter.segment(node.data)) {
          points.push({ node, offset: index + segment.length, text: segment });
        }
      } else if (node.nodeType === 1) {
        if (node.matches("br, " + indivisibleInline)) {
          points.push({ node: parent, offset: index + 1, footnote: node.hasAttribute("data-footnote"), hardBreak: node.matches("br") });
        } else {
          visit(node);
        }
      }
    });
  }
  visit(paragraph);
  // Text just before a nested list or quotation ends its own line, as the last line of a paragraph does.
  let nextBlock;
  for (const point of [...points].reverse()) {
    const parent = point.node.nodeType === 1 ? point.node : point.node.parentElement;
    const block = parent.closest(listItemBlocks + ", li, figcaption");
    point.blockEnd = Boolean(nextBlock && nextBlock !== block);
    if (point.text === undefined || point.text.trim()) nextBlock = block;
  }
  let previous = "";
  const legal = points.slice(0, -1).filter((point, i) => {
    const next = points[i + 1];
    if (point.text?.trim() && point.text !== wordJoiner) previous = point.text;
    point.withinWord = latinLetter.test(point.text) && latinLetter.test(next.text);
    return point.hardBreak || !(next.footnote || next.text === wordJoiner || point.text === wordJoiner ||
        next.hardBreak || lineStartProhibited.test(next.text ?? "") || lineEndProhibited.test(previous));
  });
  return { points, legal };
}

function lineEnds(paragraph, points) {
  const range = paragraph.ownerDocument.createRange();
  const scale = paragraph.getBoundingClientRect().height / (paragraph.offsetHeight || 1);
  const minStep = parseFloat(getComputedStyle(paragraph).lineHeight) * scale * .55;
  const ends = new Set();
  let previous;
  let boundary;
  for (const point of points) {
    if (point.hardBreak) {
      ends.add(point);
      previous = boundary = undefined;
      continue;
    }
    if (point.text !== undefined && (!point.text.trim() || point.text === wordJoiner)) {
      if (previous) boundary = point;
      continue;
    }
    range.setStart(point.node, point.offset - (point.text?.length ?? 1));
    range.setEnd(point.node, point.offset);
    // After an automatic hyphen, Chrome reports the hyphen on the line above first, then the letter.
    const box = [...range.getClientRects()].at(-1);
    if (!box?.width) continue;
    if (previous && (box.top - previous.top > minStep || (box.top > previous.top && box.left < previous.left))) {
      ends.add(boundary);
    }
    previous = box;
    boundary = point;
  }
  return ends;
}

function discardEdgeBreaks(node, trailing) {
  if (node.nodeType === 3) return /\S/u.test(node.data);
  if (node.nodeType !== 1) return false;
  if (node.matches(indivisibleInline)) return true;
  if (node.matches("br")) {
    node.remove();
    return false;
  }
  const children = [...node.childNodes];
  if (trailing) children.reverse();
  return children.some(child => discardEdgeBreaks(child, trailing));
}

// The pages before a long note are filled several times. A paragraph keeps its line ends from one time to the next.
const measured = new WeakMap();

function paragraphParts(paragraph, remember) {
  if (!remember || !measured.has(paragraph)) measured.set(paragraph, { ...paragraphBoundaries(paragraph), ends: new Map() });
  const { points, legal, ends: known } = measured.get(paragraph);
  const range = paragraph.ownerDocument.createRange();
  let boundaries = legal;
  let justifyEnd = false;
  let renderedEnds;

  function fragmentAt(point, before) {
    range.selectNodeContents(paragraph);
    if (before) range.setEnd(point.node, point.offset);
    else range.setStart(point.node, point.offset);
    const part = paragraph.cloneNode(false);
    part.append(range.cloneContents());
    if ((part.querySelector("br") || !/\S/u.test(part.textContent)) && !discardEdgeBreaks(part, before)) return null;
    if (!before && paragraph.hasAttribute("data-source-block")) {
      part.dataset.fragmentStart = Number(paragraph.dataset.fragmentStart ?? 0) +
        paragraph.textContent.length - part.textContent.length;
    }
    if (paragraph.hasAttribute("data-source-start")) {
      if (before) part.dataset.sourceEnd = Number(paragraph.dataset.sourceStart) + part.textContent.length;
      else part.dataset.sourceStart = Number(paragraph.dataset.sourceEnd) - part.textContent.length;
    }
    part.removeAttribute("data-justify-end");
    part.toggleAttribute("data-hard-break-end", before && Boolean(point.hardBreak));
    if (before) {
      part.classList.add("paragraph-split");
      if (point.hyphen) {
        // The browser paints a discretionary hyphen at a wrapped line, but not at a fragment's end.
        const mark = part.ownerDocument.createElement("span");
        mark.className = "page-break-hyphen";
        mark.setAttribute("aria-hidden", "true");
        part.append(mark);
      }
      const lastBreak = [...part.children].findLast(child => child.matches("br"));
      const stretch = justifyEnd && !point.hardBreak && !point.blockEnd && !part.querySelector(listItemBlocks);
      if (stretch && lastBreak) {
        // Only the line cut by the page is stretched, not the lines the author ended with a break.
        const tail = part.ownerDocument.createElement("span");
        tail.className = "justify-tail";
        while (lastBreak.nextSibling) tail.append(lastBreak.nextSibling);
        part.append(tail);
      } else {
        part.toggleAttribute("data-justify-end", stretch);
      }
    } else {
      part.classList.remove("paragraph-split");
      part.classList.add("paragraph-continuation");
    }
    return part;
  }

  return {
    get count() { return boundaries.length; },
    withinWord: index => boundaries[index].withinWord,
    realLines(measureLines) {
      const className = paragraph.getAttribute("class");
      paragraph.classList.add("paragraph-split");
      let ends;
      let autoHyphens;
      try {
        ends = measureLines(paragraph, () => {
          const style = getComputedStyle(paragraph);
          justifyEnd = style.textAlign === "justify";
          autoHyphens = style.hyphens === "auto";
          // The first line has no indent after a heading.
          const key = [style.width, style.textIndent, style.textWrapStyle].join();
          if (!known.has(key)) known.set(key, lineEnds(paragraph, points));
          return known.get(key);
        });
      } finally {
        if (className === null) paragraph.removeAttribute("class");
        else paragraph.setAttribute("class", className);
      }
      renderedEnds = ends;
      boundaries = legal.filter(point => ends.has(point) &&
        (!point.withinWord || autoHyphens || hardHyphen.test(point.text)));
      for (const point of boundaries) {
        point.hyphen = point.text === softHyphen ||
          (point.withinWord && !hardHyphen.test(point.text));
      }
    },
    part: (index, before) => fragmentAt(boundaries[index], before),
    beforeHyphenatedWord(index) {
      const cut = boundaries[index];
      if (!cut.withinWord) return null;
      for (let i = points.indexOf(cut) - 1; i >= 0; i--) {
        const point = points[i];
        if (renderedEnds.has(point)) break;
        if (point.text && /^\s+$/u.test(point.text) && legal.includes(point)) {
          return [fragmentAt(point, true), fragmentAt(point, false)];
        }
      }
      return null;
    },
  };
}

/** A long listing continues on the next page after a whole line. A short one stays together. */
function codeParts(element, allowShort) {
  const code = element.firstElementChild;
  const lines = code?.childElementCount === 0 ? code.textContent.replace(/\n$/u, "").split("\n") : [];
  const keep = lines.length > 12 ? 3 : 1;
  return {
    count: keep === 1 && !allowShort ? 0 : Math.max(0, lines.length - 2 * keep + 1),
    part(index, before) {
      const count = index + keep;
      const part = element.cloneNode(true);
      const first = lines.slice(0, count).join("\n") + "\n";
      part.firstElementChild.textContent = before ? first : lines.slice(count).join("\n") + "\n";
      if (!before && element.hasAttribute("data-source-block")) {
        part.dataset.fragmentStart = Number(element.dataset.fragmentStart ?? 0) + first.length;
      }
      return part;
    },
  };
}

function groupParts(element) {
  const table = element.tagName === "TABLE";
  const rows = table ? [...(element.tBodies[0]?.rows ?? [])] : [...element.children];
  return {
    count: Math.max(0, rows.length - 1),
    part(index, before) {
      const count = index + 1;
      const part = element.cloneNode(false);
      let parent = part;
      if (table) {
        const columns = element.querySelector(":scope > colgroup");
        if (columns) part.append(columns.cloneNode(true));
        if (element.tHead) part.append(element.tHead.cloneNode(true));
        parent = part.createTBody();
      }
      if (part.tagName === "OL" && !before) part.start = element.start + count;
      for (const row of before ? rows.slice(0, count) : rows.slice(count)) {
        parent.append(row.cloneNode(true));
      }
      return part;
    },
  };
}

/** Find the longest legal first fragment that fits. Text and its inline markup are cloned together. */
export function splitToFit(element, fits, { hasMultipleLines, allowOneLine = false, allowShortContinuation, measureLines } = {}) {
  if (element.querySelector(":scope > .printed-toc-entry")) return null;
  const parts = element.matches("p, figcaption") || (element.matches("li") && !blockListItem(element))
    ? paragraphParts(element, Boolean(measureLines))
    : element.matches("table, ol, ul, blockquote, li") ? groupParts(element)
    : element.matches("pre") ? codeParts(element, allowOneLine) : null;
  if (!parts?.count) return null;
  if (measureLines) parts.realLines?.(measureLines);

  let low = -1;
  let high = parts.count;
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = parts.part(middle, true);
    if (!candidate || fits(candidate)) low = middle;
    else high = middle;
  }
  if (low < 0) return null;

  function wordBoundary(index) {
    let boundary = index;
    while (boundary >= 0 && parts.withinWord?.(boundary)) boundary--;
    return boundary < 0 ? index : boundary; // A single word may itself need to span pages.
  }

  const cut = parts.realLines && measureLines ? index => index : wordBoundary;
  let index = cut(low);
  if (element.matches("p") && hasMultipleLines) {
    const enough = boundary => {
      const continuation = parts.part(boundary, false);
      return continuation && hasMultipleLines(continuation);
    };
    if (!enough(index)) {
      let earlier = -1;
      let tooShort = index;
      while (earlier + 1 < tooShort) {
        const middle = Math.floor((earlier + tooShort) / 2);
        if (enough(middle)) earlier = middle;
        else tooShort = middle;
      }
      const preferred = earlier >= 0 ? parts.part(cut(earlier), true) : null;
      if (!allowShortContinuation?.(preferred, parts.part(index, false))) {
        if (earlier >= 0) index = cut(earlier);
        else if (!allowOneLine) return null;
      }
    }
  }
  for (let boundary = index; boundary >= 0; boundary--) {
    const first = parts.part(boundary, true);
    if (!first || (boundary !== index && !fits(first))) continue;
    const hyphen = first.querySelector(".page-break-hyphen");
    if (hyphen && measureLines && !measureLines(first, () => {
      const { right, width } = first.getBoundingClientRect();
      const style = getComputedStyle(first);
      const lineGap = right - hyphen.getBoundingClientRect().right;
      const em = parseFloat(style.fontSize) * width / first.offsetWidth;
      const limit = style.textAlign === "justify" ? 1.05 * em : width / 2;
      return lineGap <= limit;
    })) {
      // Keep the whole word together if truncating it makes the browser wrap it again.
      const shorter = parts.beforeHyphenatedWord?.(boundary);
      if (shorter?.[0] && fits(shorter[0])) return shorter;
      continue;
    }
    return [first, parts.part(boundary, false)];
  }
  return null;
}

/** Split the next list item, quote block or caption when it cannot fit in full. */
export function splitInsideBlock(element, fits, measureLines, start = 0) {
  if (!element.matches("blockquote, ol, ul, li, figure")) return null;
  if (element.matches("figure:has(> .figure-source)")) return null;
  const children = [...element.children];
  const index = element.matches("figure") ? children.findIndex(child => child.matches("figcaption")) : start;
  const first = children[index];
  if (!first || (element.matches("li") && !blockListItem(element))) return null;
  function wrap(part, before) {
    const outer = element.cloneNode(false);
    if (!before && element.matches("ol, ul")) {
      part?.classList.add("list-item-continuation");
      if (element.matches("ol")) outer.start = element.start + index;
    }
    if (before) outer.append(...children.slice(0, index).map(child => child.cloneNode(true)));
    if (part) outer.append(part);
    if (!before) outer.append(...children.slice(index + 1).map(child => child.cloneNode(true)));
    return outer.childElementCount ? outer : null;
  }
  const fitsFirst = part => fits(wrap(part, true));
  const measureFirst = (part, read) => {
    const { parentNode, nextSibling } = part;
    try { return measureLines(wrap(part, true), read); }
    finally { parentNode?.insertBefore(part, nextSibling); }
  };
  const parts = splitToFit(first, fitsFirst, { measureLines: measureFirst }) ?? splitInsideBlock(first, fitsFirst, measureFirst);
  return parts && [wrap(parts[0], true), wrap(parts[1], false)];
}
