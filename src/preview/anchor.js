export function pageAnchor(sheet, view) {
  if (!sheet?.dataset.pageNumber) return null;
  const top = view.getBoundingClientRect().top;
  const blocks = [...sheet.querySelectorAll(".tb > [data-source-block]")];
  const block = blocks.find(element => element.getBoundingClientRect().bottom > top) ?? blocks.at(-1);
  if (!block) return null;
  return {
    block: Number(block.dataset.sourceBlock),
    offset: Number(block.dataset.fragmentStart ?? 0),
    page: Number(sheet.dataset.pageNumber),
    y: block.getBoundingClientRect().top - top,
  };
}

export function restorePageAnchor(root, view, anchor) {
  const fragments = [...root.querySelectorAll('.tb > [data-source-block="' + anchor.block + '"]')]
    .filter(element => element.getClientRects().length);
  const fragment = fragments.findLast(element => Number(element.dataset.fragmentStart ?? 0) <= anchor.offset);
  if (!fragment) return;
  const offset = anchor.offset - Number(fragment.dataset.fragmentStart ?? 0);
  let remaining = offset;
  const walker = root.ownerDocument.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  let top = fragment.getBoundingClientRect().top;
  while (offset && walker.nextNode()) {
    const node = walker.currentNode;
    if (remaining < node.length) {
      const range = root.ownerDocument.createRange();
      range.setStart(node, remaining);
      range.collapse(true);
      top = range.getBoundingClientRect().top;
      break;
    }
    remaining -= node.length;
  }
  view.scrollTop += top - view.getBoundingClientRect().top - anchor.y;
}
