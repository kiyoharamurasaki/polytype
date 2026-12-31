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
  if (divisible || continuation) {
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

/**
 * Fill the pages of one chapter. When keeping a note whole would leave too large a gap, stop and return
 * { divided: page index, pages, starts }, unless plan.divided allows that page to divide its note.
 * plan.short and plan.tight give some pages fewer or closer lines. kept has the pages that stay as they are,
 * and what follows them.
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
    starts[pages.length] = { carried, position, blocks: [...blocks, ...deferred] };
    const page = makePage(root, firstIndex + pages.length, options);
    page.index = pages.length;
    page.short = plan.short.get(page.index) ?? 0;
    pages.push(page.page);
    const { lineHeight, fontSize } = getComputedStyle(page.body);
    // Every adjustment starts from this leading, so that none adds to another.
    page.leading = parseFloat(lineHeight) / parseFloat(fontSize);
    if (page.short || plan.tight.has(page.index)) {
      if (page.short) page.page.style.setProperty("--paper-bottom", `calc(${options.margins[1]}mm + ${page.short * parseFloat(lineHeight)}px)`);
      if (plan.tight.has(page.index)) page.page.style.setProperty("--body-leading", page.leading * .96);
    }
    page.carried = carried;
    page.wholeNotes = true;
    if (carried) {
      drawNotes(page, notes);
      if (!fitsPage(page)) page.page.classList.add("markdown-page-overflow");
    }
    return page;
  };
  let page = newPage(kept.start?.carried);
  const checkedLooseLines = new WeakSet();
  const append = element => {
    page.body.append(element);
    if (options.japanese && !checkedLooseLines.has(element)) {
      checkedLooseLines.add(element);
      if (element.matches("p, li:not(:has(p, li))")) relaxLooseJapaneseLines(element);
      else for (const p of element.querySelectorAll("p, li:not(:has(p, li))")) relaxLooseJapaneseLines(p);
    }
    drawNotes(page, notes);
    if (fitsPage(page)) return true;
    element.remove();
    drawNotes(page, notes);
    return false;
  };
  const take = () => deferred.shift() ?? content[position++];
  // Tighten the leading a little rather than send the last few lines of a chapter to a page of their own.
  function finishChapter(element) {
    const upcoming = [...deferred, ...content.slice(position, position + 4)];
    const end = upcoming.findIndex(next => next.matches("h1, [data-start-page]"));
    const last = position + 4 >= content.length;
    if ((end < 0 && !last) || !page.body.childElementCount) return false;
    const rest = [element, ...(end < 0 ? upcoming : upcoming.slice(0, end))];
    if (rest.some(next => next.matches("figure, table"))) return false;
    const originalLeading = page.page.style.getPropertyValue("--body-leading");
    const attempt = factor => {
      page.page.style.setProperty("--body-leading", page.leading * factor);
      const added = [];
      for (const next of rest) {
        if (!append(next)) break;
        added.push(next);
      }
      if (added.length === rest.length && !page.remaining) return true;
      for (const next of added) next.remove();
      // A page that is already closer keeps its leading: its lines fit only that way.
      page.page.style.setProperty("--body-leading", originalLeading);
      drawNotes(page, notes);
      return false;
    };
    if (!attempt(.96)) return false;
    for (const factor of [.995, .99, .985, .98, .975, .97, .965, .96]) {
      for (const next of rest) next.remove();
      if (attempt(factor)) {
        // The look-ahead includes deferred figure text before any untouched blocks.
        const deferredCount = Math.min(deferred.length, rest.length - 1);
        deferred.splice(0, deferredCount);
        position += rest.length - 1 - deferredCount;
        return true;
      }
    }
    return false;
  }
  const leavesLargeGap = () => {
    const last = page.body.lastElementChild;
    // A heading at the foot moves to the next page with its text.
    const kept = last?.matches("h2, h3, h4, h5, h6") ? last.previousElementSibling ?? last : last;
    const line = parseFloat(getComputedStyle(page.body).lineHeight);
    const lines = (spaceBelow(page.body) + (kept === last ? 0 : last.offsetTop + last.offsetHeight - kept.offsetTop - kept.offsetHeight)) /
      line + page.short;
    // Less than one line may remain after fillPageFeet has spread the gap.
    return lines > Math.min(plan.loose.has(page.index) ? 4.5 : 3.5, spreadableLines(page.body, line) + .9);
  };
  const stopAtNote = (index = page.index) => {
    plan.effort.pages += pages.length - kept.pages.length;
    for (const sheet of pages.slice(kept.pages.length)) sheet.remove();
    return { divided: index, pages, starts };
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
        drawNotes(page, notes);
        next = parts[1] ?? take();
      }
      break;
    }
    deferred.unshift(...spacers, ...(next ? [next] : []));
  }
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
    }
    let element = original;
    while (element && !append(element)) {
      if (finishChapter(element)) break;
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
      let between = splitToFit(element, fits, splitOptions);
      if (!between && page.body.childElementCount > 1 && page.body.lastElementChild.matches("h2, h3, h4, h5, h6") &&
          element.matches("p") && hasRoomForText()) {
        // Fit the start of the paragraph with its heading when a small change in leading makes room.
        const originalLeading = page.page.style.getPropertyValue("--body-leading");
        page.page.style.setProperty("--body-leading", page.leading * .96);
        if (append(element)) break;
        between = splitToFit(element, fits, splitOptions);
        if (!between) {
          page.page.style.setProperty("--body-leading", originalLeading);
          drawNotes(page, notes);
        }
      }
      const listOrQuote = element.matches("ol, ul, blockquote");
      const inside = (listOrQuote || (emptyPage && !between)) &&
        splitInsideBlock(element, fits, measureLines, between?.[0].childElementCount ?? 0);
      const parts = inside || between;
      if (page.wholeNotes) {
        // A note stays whole on one page, with the line that refers to it. fillPageFeet spreads a small gap
        // over the page; for a large one, fillPages first tries to rearrange the pages before.
        if (parts) page.body.append(parts[0]);
        drawNotes(page, notes);
        // Without a note, only pages after a rearranged one need this check.
        const concerned = page.notes.childElementCount || element.querySelector("[data-footnote]") || plan.short.size || plan.tight.size;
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
        drawNotes(page, notes);
        element = parts[1];
        if (element) {
          page = newPage(page.remaining, element);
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
        page.body.append(...carried);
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
  for (const index of plan.short.keys()) pages[index]?.style.setProperty("--paper-bottom", options.margins[1] + "mm");
  return { pages };
}

/** Small changes on the pages up to the one at index that may let its last note stay whole. */
function notePlans(index) {
  const pages = count => Array.from({ length: count }, (_, i) => index - i);
  const tighter = count => ({ tight: pages(count) });
  const shorter = (count, lines) => ({ short: pages(count + 1).slice(1).map(page => [page, lines]) });
  // A different number of lines on each of the three pages before, the smallest changes first.
  const uneven = [];
  for (let total = 1; total <= 9; total++) {
    for (let first = 0; first <= 3; first++) {
      for (let second = 0; second <= 3; second++) {
        const third = total - first - second;
        if (third < 0 || third > 3) continue;
        const short = [[index - 1, first], [index - 2, second], [index - 3, third]].filter(([, lines]) => lines);
        uneven.push({ short }, { short, tight: [index] });
      }
    }
  }
  return [tighter(1), shorter(1, 1), shorter(1, 2), tighter(2), shorter(1, 3), shorter(2, 2), shorter(2, 3), tighter(3),
    shorter(3, 2), shorter(3, 3), shorter(4, 3), { loose: [index] },
    shorter(3, 1), shorter(4, 1), shorter(4, 2), shorter(5, 2), shorter(5, 3), shorter(6, 3), ...uneven]
    .filter(({ tight = [], short = [] }) => [...tight, ...short.map(([page]) => page)].every(page => page >= 0));
}

// The most pages before a note that a plan changes.
const plannedPagesBefore = 6;
// Pages filled while looking for a plan: for each chapter, and beyond that for the whole manuscript.
// Plurality needs at most 400 of the shared ones, in the English A4 template.
const maxPlannedPages = 60;
const sharedPlannedPages = 500;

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
    const fill = plan => fillChapter(root, chapter, notes, options, isCurrent, pages.length + 1, plan, kept);
    // No later plan changes the pages far enough before a note: keep them instead of filling them again.
    const keepPages = result => {
      const count = result.divided - plannedPagesBefore;
      if (count <= kept.pages.length) return;
      root.append(...result.pages.slice(kept.pages.length, count));
      kept = { pages: result.pages.slice(0, count), starts: result.starts.slice(0, count), start: result.starts[count] };
    };
    const unadjusted = { short: new Map(), tight: new Set(), loose: new Set(), divided: new Set(), resized: new Set(), effort };
    let plan = unadjusted;
    let result = await fill(plan);
    while (result && "divided" in result) {
      const { divided } = result;
      if (divided < 0) {
        // Allowing earlier notes to divide can move a tall block onto a shortened page.
        // Finish this chapter with its normal page heights instead of retrying that plan.
        for (const sheet of kept.pages) sheet.remove();
        kept = { pages: [], starts: [] };
        result = await fill({ ...unadjusted, divided: { has: () => true } });
        break;
      }
      keepPages(result);
      const before = plan;
      result = undefined;
      for (const { tight = [], short = [], loose = [] } of notePlans(divided)) {
        if (effort.pages > maxPlannedPages + reserve) break;
        plan = { ...before, short: new Map([...before.short, ...short]), tight: new Set([...before.tight, ...tight]),
          loose: new Set([...before.loose, ...loose]) };
        const attempt = await fill(plan);
        if (!attempt) return null;
        if (!("divided" in attempt) || attempt.divided > divided) { result = attempt; break; }
      }
      if (!result) {
        // Small paper with many long notes would need too many attempts: divide the remaining notes as needed.
        const rest = effort.pages > maxPlannedPages + reserve;
        plan = { ...before, divided: rest ? { has: () => true } : new Set([...before.divided, divided]) };
        result = await fill(plan);
      }
    }
    if (!result) return null;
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

const structural = "h2, h3, h4, h5, h6, figure, table, blockquote, ul, ol";

function spreadPoints(body) {
  const inner = [...body.children].slice(1);
  const besideBlocks = inner.filter(element => element.matches(structural) || element.previousElementSibling.matches(structural));
  return { besideBlocks, between: inner.filter(element => !besideBlocks.includes(element)),
    items: [...body.querySelectorAll(":scope > :is(ol, ul) > li + li")] };
}

/** The space, in lines, that a page may be expected to absorb. fillPageFeet can add slightly more. */
function spreadableLines(body, line) {
  const { besideBlocks, between, items } = spreadPoints(body);
  return .06 * (body.clientHeight - spaceBelow(body)) / line + 1.5 * besideBlocks.length + .5 * (between.length + items.length);
}

/** Distribute residual space without moving content or notes to another page. */
async function fillPageFeet(pages, isCurrent) {
  let deadline = performance.now() + 25;
  for (const [index, page] of pages.entries()) {
    if (performance.now() >= deadline) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return;
      deadline = performance.now() + 25;
    }
    const following = pages[index + 1]?.querySelector(".tb > :first-child");
    if (!following || following.matches("h1, [data-start-page]") || page.classList.contains("markdown-page-overflow")) continue;
    const body = page.querySelector(".tb");
    const last = body.lastElementChild;
    if (!last) continue;
    const style = getComputedStyle(body);
    const line = parseFloat(style.lineHeight);
    const room = () => spaceBelow(body);
    // Above notes, even part of a line shows as a gap that the setting for the space above the rule does not explain.
    if (room() < (page.querySelector(".fn")?.childElementCount ? 2 : line - 1)) continue;
    // A page ends at its last block. Its margin after that block does not need space on the paper.
    last.style.marginBlockEnd = "0";
    const fits = () => room() >= 0 && body.scrollHeight <= body.clientHeight + 1;
    const leading = line / parseFloat(style.fontSize);
    const stretchLines = (low, high) => {
      for (let step = 0; step < 6; step++) {
        const factor = (low + high) / 2;
        page.style.setProperty("--body-leading", leading * factor);
        if (fits()) low = factor; else high = factor;
      }
      page.style.setProperty("--body-leading", leading * low);
      return low;
    };
    const fittedStretch = stretchLines(1, 1.08);
    // Express the following spacing limits in lines of the adjusted page.
    const fittedLine = parseFloat(getComputedStyle(body).lineHeight);
    const spread = (elements, limit) => {
      const left = room();
      if (left < line / 4 || !elements.length) return;
      const share = Math.min((left - 1) / elements.length, limit);
      const saved = elements.map(element => element.style.marginBlockStart);
      // Adjacent block margins can collapse. Increase the visible gap, including the preceding block's margin.
      const margins = elements.map(element => {
        const previous = element.previousElementSibling;
        const gap = element.offsetTop - previous.offsetTop - previous.offsetHeight;
        return Math.max(parseFloat(getComputedStyle(element).marginBlockStart), gap);
      });
      const space = amount => elements.forEach((element, i) => {
        element.style.marginBlockStart = amount ? margins[i] + amount + "px" : saved[i];
      });
      space(share);
      if (fits()) return;
      let low = 0, high = share;
      for (let step = 0; step < 5; step++) {
        const amount = (low + high) / 2;
        space(amount);
        if (fits()) low = amount; else high = amount;
      }
      space(low);
    };
    const { besideBlocks, between, items } = spreadPoints(body);
    // A heading stays as close to its text as the setting says.
    const maySpread = element => !element.previousElementSibling.matches("h1, h2, h3, h4, h5, h6");
    const beside = besideBlocks.filter(maySpread);
    // Paragraphs are told apart by their indent. A gap on some pages only would look like a different kind of break.
    const betweenBlocks = between.filter(element => maySpread(element) && !(element.matches("p") && element.previousElementSibling.matches("p")));
    // A little everywhere first: on a page with one heading, all the space would otherwise gather above it.
    spread([...beside, ...betweenBlocks], fittedLine / 4);
    spread(beside, fittedLine / 2);
    spread(beside.filter(element => !element.matches("h2, h3, h4, h5, h6")), fittedLine);
    spread(betweenBlocks, fittedLine / 2);
    spread(items, fittedLine / 2);
    if (room() >= 2) stretchLines(fittedStretch, 1.12);
  }
}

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
  const options = { width, height, margins, twoSided, japanese,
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
    await fillPageFeet(pages, isCurrent);
    if (!isCurrent()) return null;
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
