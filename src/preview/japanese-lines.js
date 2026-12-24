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
