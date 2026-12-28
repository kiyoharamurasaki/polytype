const lineStartProhibited = /^[、。，．）」』］】〉》！？!?)\]・ーぁぃぅぇぉっゃゅょァィゥェォッャュョ々ゎヮヵヶ：；:;…‥—―─％”’〕｝]/u;
const lineEndProhibited = /^[（「『［【〈《(\[“‘〔｛]$/u;
const wordJoiner = "\u2060";
const latinLetter = /^[\p{Script=Latin}\u2019'-]$/u;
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
    const box = range.getClientRects()[0];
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

function paragraphParts(paragraph) {
  const { points, legal } = paragraphBoundaries(paragraph);
  const range = paragraph.ownerDocument.createRange();
  let boundaries = legal;
  let justifyEnd = false;
  return {
    get count() { return boundaries.length; },
    withinWord: index => boundaries[index].withinWord,
    realLines(measureLines) {
      const className = paragraph.getAttribute("class");
      paragraph.classList.add("paragraph-split");
      let ends;
      try {
        ends = measureLines(paragraph, () => {
          justifyEnd = getComputedStyle(paragraph).textAlign === "justify";
          return lineEnds(paragraph, points);
        });
      } finally {
        if (className === null) paragraph.removeAttribute("class");
        else paragraph.setAttribute("class", className);
      }
      boundaries = legal.filter(point => ends.has(point) && !point.withinWord);
    },
    part(index, before) {
      const point = boundaries[index];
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
        const lastBreak = [...part.children].findLast(child => child.matches("br"));
        if (justifyEnd && !point.hardBreak && lastBreak) {
          // Only the line cut by the page is stretched, not the lines the author ended with a break.
          const tail = part.ownerDocument.createElement("span");
          tail.className = "justify-tail";
          while (lastBreak.nextSibling) tail.append(lastBreak.nextSibling);
          part.append(tail);
        } else {
          part.toggleAttribute("data-justify-end", justifyEnd && !point.hardBreak);
        }
      } else {
        part.classList.remove("paragraph-split");
        part.classList.add("paragraph-continuation");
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
export function splitToFit(element, fits, { hasMultipleLines, allowOneLine = false, measureLines } = {}) {
  if (element.querySelector(":scope > .printed-toc-entry")) return null;
  const parts = element.matches("p, figcaption") || (element.matches("li") && !blockListItem(element))
    ? paragraphParts(element)
    : element.matches("table, ol, ul, blockquote, li") ? groupParts(element) : null;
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
      if (earlier >= 0) index = cut(earlier);
      else if (!allowOneLine) return null;
    }
  }
  const first = parts.part(index, true);
  return first ? [first, parts.part(index, false)] : null;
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
