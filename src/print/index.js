export function printSelection(value, pageCount) {
  const pages = new Set();
  for (const part of value.trim().split(/[,、]\s*/u)) {
    const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/u.exec(part.trim());
    if (!match) return null;
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || first > last || last > pageCount) return null;
    for (let page = first; page <= last; page++) pages.add(page);
  }
  return pages;
}

export function printPages(pages, [width, height], selection) {
  const style = document.createElement("style");
  style.textContent = "@page { size: " + width + "mm " + height + "mm; margin: 0; }";
  document.head.append(style);
  pages.forEach((page, index) => page.toggleAttribute("data-print-skip", !!selection && !selection.has(index + 1)));
  function restore() {
    style.remove();
    for (const page of pages) page.removeAttribute("data-print-skip");
  }
  window.addEventListener("afterprint", restore, { once: true });
  try { window.print(); } catch (error) {
    window.removeEventListener("afterprint", restore);
    restore();
    throw error;
  }
}
