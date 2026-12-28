/** Read the original Markdown of the blocks and footnotes shown on one sheet. */
export function pageMarkdown(page, manuscript) {
  const fragments = new Map();
  for (const element of page.querySelectorAll(".tb > [data-source-block], .tb > figure > .figure-source[data-source-block]")) {
    const { sourceBlock, sourceStart, sourceEnd } = element.dataset;
    const text = manuscript.blocks[sourceBlock]?.sourceText;
    if (text === undefined) continue;
    const fragment = sourceStart === undefined ? text : text.slice(Number(sourceStart), Number(sourceEnd));
    if (!fragments.has(sourceBlock)) fragments.set(sourceBlock, new Set());
    fragments.get(sourceBlock).add(fragment);
  }
  const notes = new Set([...page.querySelectorAll(".fn [data-note-key], .tb [data-footnote]")]
    .map(element => element.dataset.noteKey ?? element.dataset.footnote));
  const blocks = [...fragments.values()].map(parts => [...parts].join(""));
  return [...blocks, ...[...notes].map(key => manuscript.notes.get(key)?.sourceText)].filter(Boolean).join("\n\n");
}
