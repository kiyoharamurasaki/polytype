import { readFile, writeFile } from "node:fs/promises";

const title = "Polytype — Typeset Markdown for print";
const previewTitle = "Polytype Preview — Typeset Markdown for print";
const changelogLink = [
  'data-preview-link="./changelog.html" data-text="changelog" hidden',
  'href="./changelog.html" data-text="changelog"',
];
const updates = {
  "index.html": [
    [title, previewTitle],
    ['class="preview-label" hidden', 'class="preview-label"'],
    ['class="browser-note" hidden', 'class="browser-note"'],
    ['aria-label="Polytype">Polytype', 'aria-label="Polytype Preview">Polytype'],
    changelogLink,
  ],
  "about.html": [changelogLink],
  "legal.html": [changelogLink],
  "sitemap.xml": [[
    '  <url><loc>https://polytype.ink/legal.html</loc></url>\n</urlset>',
    '  <url><loc>https://polytype.ink/legal.html</loc></url>\n  <url><loc>https://polytype.ink/changelog.html</loc></url>\n</urlset>',
  ]],
  "README.md": [["# Polytype\n", "# Polytype Preview\n\n**v0.1.0 Preview**（2027-01-01）\n"]],
  "src/ulss/generate.js": [['"Polytype 0.1"', '"Polytype 0.1.0 Preview"']],
  "styles/wabun-binder.ulss": [["@generator Polytype 0.1\n", "@generator Polytype 0.1.0 Preview\n"]],
};

const files = [];
for (const [path, changes] of Object.entries(updates)) {
  const file = new URL("../" + path, import.meta.url);
  const source = await readFile(file, "utf8");
  let next = source;
  for (const [before, after] of changes) {
    if (next.includes(before)) next = next.replaceAll(before, after);
    else if (!next.includes(after)) throw new Error("Release text not found in " + path + ": " + before);
  }
  files.push({ file, source, next });
}
for (const { file, source, next } of files) {
  if (next !== source) await writeFile(file, next);
}
