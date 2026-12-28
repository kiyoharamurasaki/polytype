// Chromium still offers a soft break before these marks in some contexts.
// Keep the neighbouring character with the mark without changing the text.
const keepTogether = /[^\s\u2060](?:[ \t]+)?[―─—…‥”’]+|[―—…‥]{2,}|[“‘〔｛][ \t]*\S/gu;

export function protectJapaneseLines(root) {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.parentElement.closest("code, .url, .katex, [data-footnote], ruby")) textNodes.push(node);
  }
  for (const node of textNodes) {
    const matches = [...node.data.matchAll(keepTogether)];
    if (!matches.length) continue;
    const fragment = doc.createDocumentFragment();
    let start = 0;
    for (const match of matches) {
      const span = doc.createElement("span");
      span.className = "keep-together";
      span.textContent = match[0];
      fragment.append(node.data.slice(start, match.index), span);
      start = match.index + match[0].length;
    }
    fragment.append(node.data.slice(start));
    node.replaceWith(fragment);
  }
}

const japaneseGlyph = /[\u3040-\u30ff\u4e00-\u9fff]/u;

const unbreakable = /[^\s\u2060\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]{8,}/u;

export function relaxLooseJapaneseLines(paragraph) {
  const style = getComputedStyle(paragraph);
  const leading = parseFloat(style.lineHeight);
  if (style.textWrapStyle !== "pretty" || style.textAlign !== "justify" || paragraph.offsetHeight + 1 < 2 * leading) return;
  // Only a long unbreakable run can leave a line of Japanese this loose.
  if (!unbreakable.test(paragraph.textContent)) return;
  const scale = paragraph.getBoundingClientRect().width / paragraph.offsetWidth;
  const limit = parseFloat(style.fontSize) * scale * 1.3;
  const doc = paragraph.ownerDocument;
  const range = doc.createRange();
  function hasLooseLine() {
    const walker = doc.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let previous;
    let adjacent = false;
    let pairs = 0;
    let loose = 0;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement.closest("rt, sup, .katex")) { adjacent = false; continue; }
      for (let i = 0; i < node.data.length; i++) {
        const japanese = japaneseGlyph.test(node.data[i]);
        if (!japanese) { adjacent = false; continue; }
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getClientRects()[0];
        if (!box?.width) continue;
        if (previous) {
          if (Math.abs(box.top - previous.top) > leading * scale * .5 || box.left < previous.left) {
            if (pairs >= 6 && loose * 2 >= pairs) return true;
            pairs = loose = 0;
          } else if (adjacent) {
            pairs++;
            if (box.left - previous.left > limit) loose++;
          }
        }
        previous = box;
        adjacent = true;
      }
    }
    return pairs >= 6 && loose * 2 >= pairs;
  }
  if (!hasLooseLine()) return;
  paragraph.classList.add("loose-lines");
  if (hasLooseLine()) paragraph.classList.remove("loose-lines");
}

const opening = "「『（〔［｛【〈《“‘";
const closing = "」』）〕］｝】〉》、。，．";
const middle = "・：；";
const edges = new RegExp(`[${opening}${closing}]`, "u");

/** Safari lacks text-spacing-trim. Give adjoining full-width marks the font's half-width forms. */
export function trimAdjacentMarks(root) {
  if (CSS.supports("text-spacing-trim", "trim-start")) return;
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const marks = [];
  let previous;
  let block;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches("br, img")) previous = undefined;
      continue;
    }
    const parent = node.parentElement;
    if (parent.closest("code, .url, .katex, [data-footnote], ruby")) { previous = undefined; continue; }
    const owner = parent.closest("p, li, h1, h2, h3, h4, h5, h6, figcaption, td, th, dt, dd, blockquote");
    if (owner !== block) { block = owner; previous = undefined; }
    for (let i = 0; i < node.data.length; i++) {
      const text = node.data[i];
      if (text === "\u2060") continue;
      const current = { node, i, text };
      if (previous) {
        if (opening.includes(text) && (opening + closing + middle).includes(previous.text)) marks.push(current);
        else if (closing.includes(previous.text) && (closing + middle).includes(text)) marks.push(previous);
      }
      previous = edges.test(text) || middle.includes(text) ? current : { text: " " };
    }
  }
  for (const { node, i } of marks.reverse()) {
    const mark = node.splitText(i);
    mark.splitText(1);
    const span = doc.createElement("span");
    span.className = "half-mark";
    mark.replaceWith(span);
    span.append(mark);
  }
}
