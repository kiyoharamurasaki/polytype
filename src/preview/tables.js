const sizes = [1, .92, .84, .76, .68, .6, .52];
const fontPixels = element => parseFloat(getComputedStyle(element).fontSize);

/** Share the width among the columns: narrow ones keep their own width, wide ones divide the rest. */
function shareWidth(natural, total) {
  const widths = natural.map(() => 0);
  let open = natural.map((_, index) => index);
  let rest = total;
  while (open.length) {
    const share = rest / open.length;
    const narrow = open.filter(index => natural[index] <= share);
    if (!narrow.length) {
      for (const index of open) widths[index] = share;
      break;
    }
    for (const index of narrow) {
      widths[index] = natural[index];
      rest -= natural[index];
    }
    open = open.filter(index => !narrow.includes(index));
  }
  return widths;
}

/**
 * Keep a table inside the text area. The browser lays out most tables well. One with many columns or a long
 * address would run off the paper, so give its columns widths, and make its letters smaller if they need it.
 */
export function fitTable(table) {
  const available = table.parentElement.clientWidth;
  const rows = [...table.rows];
  const count = Math.max(0, ...rows.map(row => row.cells.length));
  if (!available || !count || table.offsetWidth <= available + 1) return;
  const base = fontPixels(table);
  const columns = table.ownerDocument.createElement("colgroup");
  for (let i = 0; i < count; i++) columns.append(table.ownerDocument.createElement("col"));

  for (const size of sizes) {
    const last = size === sizes.at(-1);
    table.style.cssText = `font-size: ${base * size}px; --cell-gap: ${8 * size}pt; width: max-content; white-space: nowrap;`;
    const natural = Array(count).fill(0);
    for (const row of rows) {
      [...row.cells].forEach((cell, i) => { natural[i] = Math.max(natural[i], cell.getBoundingClientRect().width); });
    }
    const scale = table.getBoundingClientRect().width / table.offsetWidth || 1;
    const wanted = natural.map(width => Math.ceil(width / scale) + 1);
    const widths = shareWidth(wanted, available);
    // Four letters to a line are enough to read a column that has to wrap.
    const readable = widths.every((width, i) => width >= wanted[i] || width >= base * size * 4 + 32 * size * .67);
    if (!readable && !last) continue;
    table.style.cssText = `font-size: ${base * size}px; --cell-gap: ${8 * size}pt; width: ${widths.reduce((a, b) => a + b, 0)}px;`;
    table.classList.add("table-fitted");
    [...columns.children].forEach((column, i) => { column.style.width = widths[i] + "px"; });
    table.prepend(columns);
    return;
  }
}
