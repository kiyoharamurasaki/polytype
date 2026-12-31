import { matchImage } from "../manuscript-folder.js";
import { splitInsideBlock, splitToFit } from "./split.js";
import { numberPrintedContents, preparePrintedContents } from "./contents.js";
import { fitTable } from "./tables.js";
import { joinRubies, protectJapaneseLines, relaxLooseJapaneseLines, trimAdjacentMarks } from "./japanese-lines.js";

const sampleFigures = {
  ja: new URL("../../samples/figure-1.svg", import.meta.url),
  en: new URL("../../samples/figure-1.en.svg", import.meta.url),
  de: new URL("../../samples/figure-1.de.svg", import.meta.url),
};
const externalImagePath = /^[a-z][a-z0-9+.-]*:|^\/\//iu;
const renders = new WeakMap();
const imageURLs = new WeakMap();

function findImage(path, images, language) {
  if (path === "sample:figure-1") return (sampleFigures[language] ?? sampleFigures.ja).href;
  try {
    let relative = path;
    if (externalImagePath.test(path)) {
      const url = new URL(path, "https://local.invalid");
      if (!["https:", "http:", "file:"].includes(url.protocol)) return null;
      relative = url.pathname.replace(/^\//u, "");
    }
    const file = matchImage(decodeURIComponent(relative), images);
    return file instanceof Blob ? file : null;
  } catch {
    return null;
  }
}

async function loadFigure(figure, images, urls, bundledImages, language) {
  const { imagePath, imageAlt, imageTitle } = figure.dataset;
  const source = bundledImages?.get(imagePath) ?? findImage(imagePath, images, language);
  const doc = figure.ownerDocument;
  if (source) {
    const image = doc.createElement("img");
    image.alt = imageAlt || imageTitle;
    if (imageTitle) image.title = imageTitle;
    if (typeof source === "string") {
      image.src = source; // Only bundled figures resolve to URLs.
    } else {
      const url = URL.createObjectURL(source);
      urls.push(url);
      image.src = url;
    }
    try {
      await image.decode();
      figure.prepend(image);
      if (!figure.querySelector("figcaption").textContent) figure.querySelector("figcaption").remove();
      return;
    } catch {
      // A missing or unreadable image doesn't prevent the manuscript from laying out.
    }
  }
  const message = doc.createElement("p");
  let name = imagePath;
  try { name = decodeURIComponent(imagePath); } catch { /* Keep the path as written. */ }
  message.textContent = "画像を読み込めません：" + name;
  figure.prepend(message);
  figure.dataset.missingLocalImage = "";
}

function makePage(root, index, options) {
  const doc = root.ownerDocument;
  const page = doc.createElement("section");
  page.className = "page markdown-page";
  page.toggleAttribute("data-ruby-layout", Boolean(options.hasRuby));
  const [top, bottom, inner, outer] = options.margins;
  const mirrored = options.twoSided && index % 2 === 0;
  const css = page.style;
  css.setProperty("--paper-width", options.width + "mm");
  css.setProperty("--paper-height", options.height + "mm");
  css.setProperty("--paper-top", top + "mm");
  css.setProperty("--paper-bottom", bottom + "mm");
  css.setProperty("--paper-left", (mirrored ? outer : inner) + "mm");
  css.setProperty("--paper-right", (mirrored ? inner : outer) + "mm");
  if (options.tocDigits) css.setProperty("--toc-number-width", options.tocDigits + "ch");
  page.innerHTML = '<div class="ta"><div class="tb"></div><aside class="fn"></aside></div>';
  root.append(page);
  return { page, body: page.querySelector(".tb"), notes: page.querySelector(".fn") };
}

function createNoteTemplates(doc, definitions, japanese) {
  const templates = new Map();
  return key => {
    const definition = definitions.get(key);
    if (!definition) return null;
    if (!templates.has(key)) {
      const note = doc.createElement("div");
      note.className = "footnote";
      note.dataset.noteKey = key;
      note.innerHTML = `<span>${definition.number}</span><div>${definition.html}</div>`;
      if (japanese) {
        joinRubies(note.lastElementChild);
        protectJapaneseLines(note.lastElementChild);
        trimAdjacentMarks(note.lastElementChild);
      }
      templates.set(key, note);
    }
    return templates.get(key).cloneNode(true);
  };
}

function spaceBelow(body) {
  const last = body.lastElementChild;
  return last ? body.offsetTop + body.clientHeight - last.offsetTop - last.offsetHeight : body.clientHeight;
}

function resetSpace(node) {
  node.style.removeProperty("margin-block-start");
  node.previousElementSibling?.style.removeProperty("margin-block-end");
}

/** Move a block away from the one before it. */
function addSpace(node, distance) {
  const previous = node.previousElementSibling;
  const margins = [0, parseFloat(getComputedStyle(previous).marginBlockEnd), parseFloat(getComputedStyle(node).marginBlockStart)];
  // Touching margins collapse, so leave the whole space to one of them.
  const space = Math.max(...margins) + Math.min(...margins);
  previous.style.marginBlockEnd = "0";
  node.style.marginBlockStart = space + distance + "px";
}

/**
 * Every line of text stands on the same rows, counted from the top of the page, so that the lines of facing pages
 * and of both sides of a sheet meet. The styles give headings, quotes and lists whole rows. After blocks of another
 * height (a figure, a table, code, a formula), move the next text down to the next row.
 */
function alignToRows(body, element = body.lastElementChild) {
  if (!element || element.matches(offRows)) return;
  resetSpace(element);
  if (!element.previousElementSibling) return;
  // A figure and its credit, or two tables, stay as close to each other as they are.
  let block = element;
  while (block.previousElementSibling?.matches(offRows)) block = block.previousElementSibling;
  if (block !== element) resetSpace(block);
  const row = parseFloat(getComputedStyle(body).lineHeight);
  // Layout offsets, unlike client rectangles, are the same at every zoom.
  const top = node => node.offsetTop - body.offsetTop;
  // A reading over the first line pushes that line down a little.
  const ruby = element.querySelector("ruby") ? Math.max(0, (element.offsetHeight + .6) % row - .6) : 0;
  const past = (top(element) + (ruby < row * .25 ? ruby : 0)) % row;
  if (past < .6 || row - past < .6) return;
  // Go back a little when that is nearer: a line with a formula may be a hair taller than a row.
  const rest = past < row * (block === element ? .25 : .4) ? -past : row - past;
  // Share the rest between the space above and below the blocks.
  const above = block !== element && block.previousElementSibling ? rest / 2 : 0;
  if (above) addSpace(block, above);
  addSpace(element, rest - above);
}

/** Text that did not fit may have moved the figure or table before it: without that text, move it back. */
function resetLastBlock(body) {
  let block = body.lastElementChild;
  if (!block?.matches(offRows)) return;
  while (block.previousElementSibling?.matches(offRows)) block = block.previousElementSibling;
  resetSpace(block);
}

function fitsPage({ body, notes }) {
  return body.scrollHeight <= body.clientHeight + 1 &&
    (!notes.childElementCount || notes.getBoundingClientRect().bottom <= body.parentElement.getBoundingClientRect().bottom + 1);
}

function fitNote(page, note) {
  const blocks = [...note.lastElementChild.children];
  const makePart = (children, continuing = false) => {
    const part = note.cloneNode(false);
    const body = note.lastElementChild.cloneNode(false);
    part.append(note.firstElementChild.cloneNode(true), body);
    body.append(...children);
    if (continuing) part.dataset.noteContinuation = "";
    return part;
  };
  let head;
  for (const [index, block] of blocks.entries()) {
    const earlier = () => blocks.slice(0, index).map(node => node.cloneNode(true));
    const fits = fragment => {
      const part = makePart([...earlier(), fragment]);
      page.notes.append(part);
      const enough = fitsPage(page);
      part.remove();
      return enough;
    };
    const whole = block.cloneNode(true);
    if (fits(whole)) { head = makePart([...earlier(), whole]); continue; }
    const measureLines = (fragment, read) => {
      const { parentNode, nextSibling } = fragment;
      const part = makePart([...earlier(), fragment]);
      page.notes.append(part);
      try { return read(); }
      finally {
        part.remove();
        parentNode?.insertBefore(fragment, nextSibling);
      }
    };
    const parts = splitToFit(block, fits, { measureLines }) ?? splitInsideBlock(block, fits, measureLines);
    if (parts) return [makePart([...earlier(), parts[0]]), makePart([parts[1], ...blocks.slice(index + 1)].filter(Boolean), true)];
    if (head) return [head, makePart(blocks.slice(index), true)];
    return null;
  }
  return null;
}

function drawNotes(page, createNote) {
  resetLastBlock(page.body);
  const keys = [...new Set(Array.from(page.body.querySelectorAll("[data-footnote]"), ref => ref.dataset.footnote))];
  const sameKeys = keys.length === page.noteKeys?.length && keys.every((key, index) => key === page.noteKeys[index]);
  // Even with the same references, a longer body may leave less room for the last note.
  if (sameKeys && !page.remaining && (!page.notes.childElementCount || fitsPage(page))) return;
  page.noteKeys = keys;
  page.remaining = undefined;
  const content = keys.filter(key => key !== page.carried?.dataset.noteKey).map(createNote).filter(Boolean);
  if (page.carried) content.unshift(page.carried.cloneNode(true));
  page.notes.replaceChildren(...content);
  page.notes.style.removeProperty("zoom");
  for (const formula of page.notes.querySelectorAll(".katex-display")) fitFormula(formula);
  const last = content.at(-1);
  if (!last || fitsPage(page)) return;
  const continuation = last.hasAttribute("data-note-continuation");
  const divisible = !page.wholeNotes && last.offsetHeight >= 1.8 * parseFloat(getComputedStyle(page.notes).lineHeight);
  // The rest of a divided note comes before new text: divide it again only when it is longer than the page.
  if (divisible || (continuation && (!page.wholeNotes || !page.body.childElementCount))) {
    last.remove();
    const parts = fitNote(page, last);
    if (parts) {
      page.notes.append(parts[0]);
      page.remaining = parts[1];
      return;
    }
    page.notes.append(last);
  }
  if (content.length === 1 && (!page.wholeNotes || continuation)) {
    const line = parseFloat(getComputedStyle(page.body).lineHeight);
    const gap = parseFloat(getComputedStyle(page.notes).marginBlockStart);
    const available = page.body.parentElement.clientHeight - 2 * line - gap;
    if (available > 0 && page.notes.offsetHeight > available) page.notes.style.zoom = available / page.notes.offsetHeight;
  }
}

function canFlowAroundFigure(element) {
  return element?.matches(":is(p, ol, ul):not([data-start-page])") && element.textContent.trim() && !element.querySelector("img, table");
}

function belongsToFigure(element) {
  return element?.matches("p:not([data-start-page])") &&
    (isFigureSource(element) || (!element.textContent.trim() && element.querySelector("br")));
}

function isFigureSource(element) {
  return element.matches("p") && /^\s*(?:出典|Source|Quelle)\s*[:：]/iu.test(element.textContent);
}

/** A moved figure may carry its note past later ones: number the notes of each chapter in printed order again. */
function renumberNotes(pages) {
  const chapters = new Map();
  for (const page of pages) {
    for (const ref of page.querySelectorAll(".tb [data-footnote]")) {
      const key = ref.dataset.footnote;
      const chapter = key.slice(0, key.lastIndexOf("-"));
      if (!chapters.has(chapter)) chapters.set(chapter, new Map());
      const labels = chapters.get(chapter);
      if (!labels.has(key)) labels.set(key, ref.textContent);
    }
  }
  const changed = new Map();
  for (const labels of chapters.values()) {
    const old = [...labels.values()];
    const sorted = [...old].sort((a, b) => a - b);
    // A number with more digits could move the line breaks that were already measured.
    if (old.some((label, index) => label.length !== sorted[index].length)) continue;
    [...labels.keys()].forEach((key, index) => { if (old[index] !== sorted[index]) changed.set(key, sorted[index]); });
  }
  if (!changed.size) return;
  for (const page of pages) {
    for (const ref of page.querySelectorAll(".tb [data-footnote]")) {
      if (changed.has(ref.dataset.footnote)) ref.textContent = changed.get(ref.dataset.footnote);
    }
    for (const note of page.querySelectorAll(".fn [data-note-key]")) {
      if (changed.has(note.dataset.noteKey)) note.firstElementChild.textContent = changed.get(note.dataset.noteKey);
    }
  }
}

/** Two attempts that start a page with the same text, and shorten the same pages from there, end in the same way. */
function startKey({ carried, position, blocks }, index, plan) {
  return [index, position, ...[carried, ...blocks].map(block => block ? block.localName + block.textContent.length : ""),
    ...[...plan.short].filter(([page, lines]) => page >= index && lines).sort(([a], [b]) => a - b).flat()].join();
}

/**
 * Fill the pages of one chapter. When keeping a note whole would leave too large a gap, stop and return
 * { divided: page index, pages, starts }, unless plan.divided allows that page to divide its note.
 * plan.short gives some pages fewer lines, or one more (-1). plan.gaps lets a page keep a larger gap. plan.failed has
 * the page starts that already led to such a stop. kept has the pages that stay as they are, and what follows them.
 */
async function fillChapter(root, content, notes, options, isCurrent, firstIndex, plan, kept) {
  const pages = [...kept.pages];
  // What each page starts with, to continue from there in another attempt.
  const starts = [...kept.starts];
  const resized = plan.resized;
  for (const image of resized) {
    if (kept.pages.some(sheet => sheet.contains(image))) continue;
    image.style.removeProperty("max-height");
    resized.delete(image);
  }
  let position = kept.start?.position ?? 0;
  const deferred = [...kept.start?.blocks ?? []];
  const newPage = (carried, ...blocks) => {
    const start = starts[pages.length] = { carried, position, blocks: [...blocks, ...deferred] };
    const page = makePage(root, firstIndex + pages.length, options);
    page.index = pages.length;
    page.short = plan.short.get(page.index) ?? 0;
    pages.push(page.page);
    if (page.short) {
      const row = parseFloat(getComputedStyle(page.body).lineHeight);
      const footer = parseFloat(getComputedStyle(page.page).getPropertyValue("--page-number-bottom")) || 12;
      // One row more must stay clear of the page number.
      if (page.short < 0 && options.margins[1] - row * 25.4 / 96 < footer + 5) page.short = 0;
      page.page.style.setProperty("--paper-bottom", `calc(${options.margins[1]}mm + ${page.short * row}px)`);
    }
    page.carried = carried;
    page.failure = plan.failed?.get(startKey(start, page.index, plan));
    page.wholeNotes = true;
    if (carried) {
      drawNotes(page, notes);
      if (!fitsPage(page)) page.page.classList.add("markdown-page-overflow");
    }
    return page;
  };
  let page = newPage(kept.start?.carried);
  const append = element => {
    page.body.append(element);
    if (options.japanese && !options.checkedLines.has(element)) {
      options.checkedLines.add(element);
      if (element.matches("p, li:not(:has(p, li))")) relaxLooseJapaneseLines(element);
      else for (const p of element.querySelectorAll("p, li:not(:has(p, li))")) relaxLooseJapaneseLines(p);
    }
    alignToRows(page.body, element);
    drawNotes(page, notes);
    if (fitsPage(page)) return true;
    element.remove();
    drawNotes(page, notes);
    return false;
  };
  const take = () => deferred.shift() ?? content[position++];
  const leavesLargeGap = () => {
    const last = page.body.lastElementChild;
    // A heading at the foot moves to the next page with its text.
    const kept = last?.matches("h2, h3, h4, h5, h6") ? last.previousElementSibling ?? last : last;
    const line = parseFloat(getComputedStyle(page.body).lineHeight);
    const lines = (spaceBelow(page.body) + (kept === last ? 0 : last.offsetTop + last.offsetHeight - kept.offsetTop - kept.offsetHeight)) /
      line + page.short;
    page.gap = lines;
    return lines > (plan.gaps.get(page.index) ?? plan.gap);
  };
  const stopAtNote = (index = page.index) => {
    plan.effort.pages += pages.length - kept.pages.length;
    for (const sheet of pages.slice(kept.pages.length)) sheet.remove();
    return { divided: index, gap: page.gap, pages, starts };
  };
  const hasRoomForText = () => {
    const body = page.body;
    return spaceBelow(body) >= 2 * parseFloat(getComputedStyle(body).lineHeight);
  };
  function measureLines(element, read) {
    page.body.append(element);
    try { return read(); }
    finally { element.remove(); }
  }
  function imageHeight(element, image) {
    page.body.append(element);
    try { return image.offsetHeight; } finally { element.remove(); }
  }
  function trySmallerFigure(element, factors) {
    const image = element.querySelector("img");
    const height = image.offsetHeight || imageHeight(element, image);
    resized.add(image);
    for (const factor of factors) {
      image.style.maxHeight = height * factor + "px";
      if (append(element)) return true;
    }
    image.style.removeProperty("max-height");
    return false;
  }
  function fillBeforeFigure(fits, hasMultipleLines, withHeadings = false) {
    const spacers = [];
    let next = take();
    // Source credits and standalone breaks stay after the figure.
    while (belongsToFigure(next) || next?.matches("figure:has(img)")) {
      spacers.push(next);
      next = take();
    }
    while (canFlowAroundFigure(next) || (withHeadings && next?.matches("h3, h4, h5, h6"))) {
      if (next.matches("h3, h4, h5, h6")) {
        // A heading moves ahead of the figure only together with the start of its text.
        const heading = next;
        next = take();
        if (canFlowAroundFigure(next) && append(heading)) {
          if (append(next)) { next = take(); continue; }
          const parts = splitToFit(next, fits, { hasMultipleLines, measureLines });
          if (parts) {
            page.body.append(parts[0]);
            alignToRows(page.body);
            drawNotes(page, notes);
            next = parts[1] ?? take();
            break;
          }
          heading.remove();
          drawNotes(page, notes);
        }
        if (next) deferred.unshift(next);
        next = heading;
        break;
      }
      if (append(next)) {
        next = take();
        continue;
      }
      const parts = splitToFit(next, fits, { hasMultipleLines, measureLines }) ?? splitInsideBlock(next, fits, measureLines);
      if (parts) {
        page.body.append(parts[0]);
        alignToRows(page.body);
        drawNotes(page, notes);
        next = parts[1] ?? take();
      }
      break;
    }
    deferred.unshift(...spacers, ...(next ? [next] : []));
  }
  const stopAtKnown = () => ({ ...stopAtNote(page.failure.divided), gap: page.failure.gap });
  let deadline = performance.now() + 25;
  for (let original = take(); original; original = take()) {
    if (performance.now() >= deadline) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return null;
      deadline = performance.now() + 25;
    }
    if (page.page.classList.contains("markdown-page-overflow") ||
        (original.matches("h1, [data-start-page]") && page.body.childElementCount)) {
      page = newPage(page.remaining, original);
      if (page.failure) return stopAtKnown();
    }
    let element = original;
    while (element && !append(element)) {
      const fits = candidate => {
        const fits = append(candidate);
        if (fits) {
          candidate.remove();
          drawNotes(page, notes);
        }
        return fits;
      };
      const emptyPage = !page.body.childElementCount;
      const hasMultipleLines = continuation => {
        page.body.append(continuation);
        const lineHeight = parseFloat(getComputedStyle(continuation).lineHeight);
        let enough = continuation.offsetHeight >= lineHeight * 1.5;
        // Japanese books accept a single carried line unless it is very short.
        if (!enough && options.japanese) {
          const range = continuation.ownerDocument.createRange();
          range.selectNodeContents(continuation);
          enough = range.getBoundingClientRect().width >= continuation.getBoundingClientRect().width / 3;
        }
        continuation.remove();
        return enough;
      };
      const allowShortContinuation = (preferred, continuation) => {
        if (!continuation || !hasRoomForText()) return false;
        if (preferred && !append(preferred)) return false;
        const space = spaceBelow(page.body);
        if (preferred) {
          preferred.remove();
          drawNotes(page, notes);
        }
        const line = parseFloat(getComputedStyle(page.body).lineHeight);
        if (space < 2.5 * line) return false;
        return measureLines(continuation, () => {
          const range = continuation.ownerDocument.createRange();
          range.selectNodeContents(continuation);
          return range.getBoundingClientRect().width >= continuation.getBoundingClientRect().width / 2;
        });
      };
      const splitOptions = { hasMultipleLines, allowOneLine: emptyPage, allowShortContinuation, measureLines };
      const between = splitToFit(element, fits, splitOptions);
      const listOrQuote = element.matches("ol, ul, blockquote");
      const inside = (listOrQuote || (emptyPage && !between)) &&
        splitInsideBlock(element, fits, measureLines, between?.[0].childElementCount ?? 0);
      const parts = inside || between;
      if (page.wholeNotes) {
        // A note stays whole on one page, with the line that refers to it. A small gap stays above the notes;
        // for a large one, fillPages first tries to rearrange the pages before.
        if (parts) {
          page.body.append(parts[0]);
          alignToRows(page.body);
        }
        drawNotes(page, notes);
        // Without a note, only pages after a rearranged one need this check.
        const concerned = page.notes.childElementCount || element.querySelector("[data-footnote]") || plan.short.size;
        const largeGap = concerned && leavesLargeGap();
        if (parts) parts[0].remove();
        const tooLong = emptyPage && !parts;
        // Text after a figure may still fill the gap before it.
        const beforeFigure = !emptyPage && element.matches("figure:has(img)") && !plan.divided.has(page.index);
        if (tooLong || (!beforeFigure && largeGap)) {
          if (!tooLong && !plan.divided.has(page.index)) return stopAtNote();
          page.wholeNotes = false;
          drawNotes(page, notes);
          continue;
        }
        drawNotes(page, notes);
      }
      if (parts) {
        page.body.append(parts[0]);
        alignToRows(page.body);
        drawNotes(page, notes);
        element = parts[1];
        if (element) {
          page = newPage(page.remaining, element);
          if (page.failure) return stopAtKnown();
        }
      } else if (page.body.childElementCount || page.carried) {
        if (page.body.childElementCount && element.matches("figure:has(img)") && hasRoomForText()) {
          // Keep the figure in reading order when a small size adjustment is enough.
          if (trySmallerFigure(element, [.95, .9])) break;
          fillBeforeFigure(fits, hasMultipleLines);
          if (hasRoomForText()) {
            if (trySmallerFigure(element, [.85, .8, .75, .7])) break;
            fillBeforeFigure(fits, hasMultipleLines, true);
          }
          const blocked = deferred.find(next => !belongsToFigure(next) && !next.matches("figure"));
          if (!plan.divided.has(page.index) && blocked?.querySelector("[data-footnote]") && leavesLargeGap()) return stopAtNote();
        }
        const last = page.body.lastElementChild;
        // When possible, keep a section heading with the next block.
        const carried = [];
        // Headings that follow one another move together.
        for (let heading = last; heading?.matches("h2, h3, h4, h5, h6"); heading = heading.previousElementSibling) carried.unshift(heading);
        // A credit left on its own follows the line it credits.
        if (isFigureSource(element) && last?.matches("p")) carried.push(last);
        if (carried.length >= page.body.childElementCount) carried.length = 0;
        if (carried.length) {
          for (const block of carried) block.remove();
          drawNotes(page, notes);
        }
        page = newPage(page.remaining, ...carried, element);
        if (page.failure) return stopAtKnown();
        for (const block of carried) {
          page.body.append(block);
          alignToRows(page.body);
        }
      } else {
        // A block that needs the full page rules this plan out.
        if (page.short) return stopAtNote(-1);
        // A single indivisible row, figure caption, or note may exceed the paper.
        // Keep it accessible and mark this page so the caller can report the overflow.
        page.page.classList.add("markdown-page-overflow");
        page.body.append(element);
        drawNotes(page, notes);
        break;
      }
    }
  }
  while (page.remaining) page = newPage(page.remaining);
  for (const [index, lines] of plan.short) if (lines > 0) pages[index]?.style.setProperty("--paper-bottom", options.margins[1] + "mm");
  return { pages };
}

/** Small changes on the pages up to the one at index that may let its last note stay whole. */
function notePlans(index) {
  const pages = count => Array.from({ length: count }, (_, i) => index - i);
  const shorter = (count, lines) => ({ short: pages(count + 1).slice(1).map(page => [page, lines]) });
  // A different number of lines on each of the three pages before, the smallest changes first.
  const uneven = [];
  for (let total = 1; total <= 9; total++) {
    for (let first = 0; first <= 3; first++) {
      for (let second = 0; second <= 3; second++) {
        const third = total - first - second;
        if (third < 0 || third > 3) continue;
        const short = [[index - 1, first], [index - 2, second], [index - 3, third]].filter(([, lines]) => lines);
        uneven.push({ short });
      }
    }
  }
  return [shorter(1, 1), shorter(1, 2), shorter(1, 3), shorter(2, 2), shorter(2, 3), shorter(3, 2), shorter(3, 3), ...uneven,
    shorter(4, 1), shorter(4, 2), shorter(4, 3), shorter(5, 2), shorter(5, 3), shorter(6, 3),
    // One row more, in the margin below.
    ...[1, 2, 3].map(count => ({ short: pages(count).map(page => [page, -1]) }))]
    .filter(({ short }) => short.every(([page]) => page >= 0));
}

// The most pages before a note that a plan changes.
const plannedPagesBefore = 6;
// Pages filled while looking for a plan: for each chapter, and beyond that for the whole manuscript.
const maxPlannedPages = 60;
const sharedPlannedPages = 3000;
const maxPagesForNote = 250;
// Rows that may stay empty above the notes. A larger gap is allowed only when nothing else helps, and then the note divides.
const noteGaps = [1.5, 2.5, 3.5];

async function fillPages(root, content, notes, options, isCurrent) {
  const chapters = [];
  for (const element of content) {
    if (!chapters.length || element.matches("h1, [data-start-page]")) chapters.push([]);
    chapters.at(-1).push(element);
  }
  const pages = [];
  let reserve = sharedPlannedPages;
  for (const chapter of chapters) {
    const effort = { pages: 0 };
    let kept = { pages: [], starts: [] };
    const fill = (plan, from = kept) => fillChapter(root, chapter, notes, options, isCurrent, pages.length + 1, plan, from);
    // No later plan changes the pages far enough before a note: keep them instead of filling them again.
    const keepPages = (result, before) => {
      const count = result.divided - before;
      if (count <= kept.pages.length) return kept;
      root.append(...result.pages.slice(kept.pages.length, count));
      return { pages: result.pages.slice(0, count), starts: result.starts.slice(0, count), start: result.starts[count] };
    };
    const unadjusted = { short: new Map(), gap: noteGaps[0], gaps: new Map(), divided: new Set(), resized: new Set(), effort };
    let plan = unadjusted;
    let result = await fill(plan);
    while (result && "divided" in result) {
      const { divided } = result;
      if (divided < 0) {
        // Allowing earlier notes to divide can move a tall block onto a shortened page.
        // Finish this chapter with its normal page heights instead of retrying that plan.
        for (const sheet of kept.pages) sheet.remove();
        kept = { pages: [], starts: [] };
        plan = { ...unadjusted, gap: noteGaps.at(-1), divided: { has: () => true } };
        result = await fill(plan);
        break;
      }
      kept = keepPages(result, plannedPagesBefore);
      // Most plans change only the last three pages: they start from there.
      let near = keepPages(result, 3);
      const before = plan;
      // Where each plan failed, and with how large a gap: a plan is worth another try only where that gap is allowed.
      const failures = new Map([[{ short: [] }, result], ...notePlans(divided).map(change => [change])]);
      const already = effort.pages;
      const spent = () => effort.pages > maxPlannedPages + reserve || effort.pages - already > maxPagesForNote;
      result = undefined;
      search: for (const gap of noteGaps) {
        const gaps = new Map(before.gaps);
        const failed = new Map();
        for (let page = divided - 3; page <= divided; page++) gaps.set(page, Math.max(gap, gaps.get(page) ?? 0));
        for (const [change, failure] of failures) {
          if (failure ? failure.divided < divided - 3 || !(failure.gap <= gap) : spent()) continue;
          plan = { ...before, gaps, failed, short: new Map([...before.short, ...change.short]) };
          const far = change.short.some(([page]) => page < divided - 3);
          if (far) near = undefined;
          else if (!near) {
            const again = await fill(before);
            if (!again) return null;
            near = keepPages(again, 3);
          }
          const attempt = await fill(plan, far ? kept : near);
          if (!attempt) return null;
          if (!("divided" in attempt) || attempt.divided > divided) {
            result = attempt;
            plan = { ...plan, failed: undefined };
            break search;
          }
          const reason = { divided: attempt.divided, gap: attempt.gap };
          failures.set(change, reason);
          if (reason.divided < 0) continue;
          for (let index = (far ? kept : near).pages.length + 1; index < attempt.starts.length; index++) {
            failed.set(startKey(attempt.starts[index], index, plan), reason);
          }
        }
      }
      if (!result) {
        // Small paper with many long notes would need too many attempts: divide the remaining notes as needed.
        plan = effort.pages > maxPlannedPages + reserve ? { ...before, gap: noteGaps.at(-1), divided: { has: () => true } }
          : { ...before, divided: new Set([...before.divided, divided]) };
        result = await fill(plan);
      }
    }
    if (!result) return null;
    // One line alone on the last page of a chapter: give it a row in the margin below the page before.
    const last = result.pages.length - 1;
    const end = result.pages[last]?.querySelector(".tb");
    if (last > kept.pages.length && end.childElementCount === 1 && end.lastElementChild.matches("p") &&
        end.lastElementChild.offsetHeight < 1.5 * parseFloat(getComputedStyle(end).lineHeight)) {
      const refill = async plan => {
        for (const sheet of result.pages.slice(kept.pages.length)) sheet.remove();
        result = await fill(plan);
        return result?.pages && !("divided" in result) ? result.pages.length : Infinity;
      };
      if (await refill({ ...plan, short: new Map([...plan.short, [last - 1, -1]]) }) > last) await refill(plan);
      if (!result) return null;
    }
    reserve -= Math.max(0, effort.pages - maxPlannedPages);
    pages.push(...result.pages);
  }
  return pages;
}

/** Paper cannot scroll: shrink a displayed formula that is wider than its column. */
function fitFormula(formula) {
  const root = formula.querySelector(".katex-html");
  if (!root) return;
  const width = element => element.getBoundingClientRect().width;
  const tag = root.querySelector(":scope > .tag, :scope > .katex-tag");
  const bases = [...root.children].filter(element => element !== tag);
  const needed = bases.reduce((sum, element) => sum + width(element), 0) + (tag ? 2 * (width(tag) + 8) : 0);
  const available = width(formula);
  if (needed > available) formula.style.fontSize = `${Math.floor(available / needed * 990) / 10}%`;
}

const lineMarker = /^\s*(?:[・•●○■□◆◇▪①-⑳❶-❿]|[(（]?[0-9０-９]{1,2}[)）.．])/u;

/** Lines that each start with a mark, as in ①②③, form a list: they start at the same place. */
function hasMarkedLines(paragraph) {
  const lines = [""];
  for (const node of paragraph.childNodes) {
    if (node.nodeName === "BR") lines.push(""); else lines[lines.length - 1] += node.textContent;
  }
  return lines.length > 1 && lines.every(line => lineMarker.test(line));
}

/** Blocks that may have another empty row above. A heading keeps its distance to the text below it. */
function roomyBlocks(body) {
  return [...body.children].slice(1).filter(element =>
    element.matches("h2, h3, h4, h5, h6, figure, table, blockquote, ul, ol") &&
    !element.previousElementSibling.matches("h1, h2, h3, h4, h5, h6"));
}

/** Put empty rows at the foot of a page above its headings, figures, quotes and lists, one for each at most. */
function fillPageFeet(pages) {
  for (const [index, page] of pages.entries()) {
    const following = pages[index + 1]?.querySelector(".tb > :first-child");
    if (!following || following.matches("h1, [data-start-page]") || page.classList.contains("markdown-page-overflow")) continue;
    const body = page.querySelector(".tb");
    const row = parseFloat(getComputedStyle(body).lineHeight);
    for (const block of roomyBlocks(body)) {
      if (spaceBelow(body) < row + 1) break;
      addSpace(block, row);
    }
  }
}

// Blocks whose height is not a whole number of rows.
const offRows = "figure, .figure-source, table, pre, .katex-display";

function revokeURLs(urls = []) {
  for (const url of urls) URL.revokeObjectURL(url);
}

export function cancelMarkdownRender(container) {
  renders.delete(container);
}

/** Release files associated with a rendered preview when closing it. */
export function clearMarkdownPages(container) {
  cancelMarkdownRender(container);
  revokeURLs(imageURLs.get(container));
  imageURLs.delete(container);
  container.replaceChildren();
}

/**
 * Lay out a parsed manuscript. Load src/styles/markdown-preview.css before calling.
 * images maps manuscript-relative paths to user-supplied File or Blob objects.
 */
export async function paginateMarkdown(container, manuscript, {
  images = new Map(), width = 210, height = 297, margins = [27, 25, 37, 26], twoSided = true, contentsTitle = "",
  prepare, install = pages => container.replaceChildren(...pages),
} = {}) {
  const request = {};
  renders.set(container, request);
  const doc = container.ownerDocument;
  const urls = [];
  const staging = doc.createElement("div");
  staging.className = "markdown-measuring";
  prepare?.(staging);
  const language = (staging.lang || container.closest("[lang]")?.lang || "").toLowerCase().split("-")[0];
  const japanese = language === "ja";
  const createNote = createNoteTemplates(doc, manuscript.notes, japanese);
  const options = { width, height, margins, twoSided, japanese, checkedLines: new WeakSet(),
    hasRuby: manuscript.blocks.some(block => block.html.includes("<ruby>")) };
  const measurement = makePage(staging, 1, options);
  const template = doc.createElement("template");
  const blocks = manuscript.blocks.flatMap((block, index) => {
    template.innerHTML = block.html;
    return [...template.content.children].map(element => {
      element.dataset.sourceBlock = index;
      return element;
    });
  });
  const { content, hasEntries } = preparePrintedContents(blocks, contentsTitle);
  for (const element of content) {
    const block = manuscript.blocks[element.dataset.sourceBlock];
    if (element.matches("p") && element.textContent === block?.sourceText) {
      element.dataset.sourceStart = 0;
      element.dataset.sourceEnd = block.sourceText.length;
    }
  }
  measurement.body.append(...content);
  for (const paragraph of measurement.body.querySelectorAll(":scope > p:has(> br)")) {
    if (hasMarkedLines(paragraph)) paragraph.classList.add("marked-lines");
  }
  if (japanese) {
    joinRubies(measurement.body);
    protectJapaneseLines(measurement.body);
    trimAdjacentMarks(measurement.body);
  }
  // A credit belongs to its figure: keep the two in one unbreakable block.
  let creditedFigure;
  for (const element of content) {
    if (isFigureSource(element)) {
      element.classList.add("figure-source");
      creditedFigure?.append(element);
    } else creditedFigure = element.matches("figure") ? element : undefined;
  }
  content.splice(0, content.length, ...measurement.body.children);
  let installed = false;
  try {
    const figures = [...measurement.body.querySelectorAll("figure[data-image-path]")];
    // Keep remote URLs in manuscript data inert, and finish decoding before measurement.
    await Promise.all(figures.map(figure => loadFigure(figure, images, urls, manuscript.bundledImages, language)));
    if (renders.get(container) !== request) return null;
    container.append(staging);
    for (const [key, definition] of manuscript.notes) {
      if (definition.html.includes('class="katex')) measurement.notes.append(createNote(key));
    }
    staging.getBoundingClientRect(); // Start loading the maths fonts before waiting for them.
    await doc.fonts.ready;
    if (renders.get(container) !== request) return null;
    for (const formula of measurement.body.querySelectorAll(".katex-display")) fitFormula(formula);
    for (const table of measurement.body.querySelectorAll("table")) fitTable(table);
    measurement.page.remove();

    const isCurrent = () => renders.get(container) === request;
    const attempts = hasEntries ? 3 : 1;
    if (hasEntries) options.tocDigits = 3;
    let pages;
    for (let attempt = 0; attempt < attempts; attempt++) {
      staging.replaceChildren();
      pages = await fillPages(staging, content, createNote, options, isCurrent);
      if (!pages || !isCurrent()) return null;
      const digits = String(pages.length).length;
      if (!hasEntries || digits <= options.tocDigits) break;
      options.tocDigits = digits;
    }
    if (hasEntries) numberPrintedContents(pages);
    renumberNotes(pages);
    fillPageFeet(pages);
    install(pages);
    revokeURLs(imageURLs.get(container));
    imageURLs.set(container, urls);
    installed = true;
    return pages;
  } finally {
    staging.remove();
    if (!installed) revokeURLs(urls);
  }
}
