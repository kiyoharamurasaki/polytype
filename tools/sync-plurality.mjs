import { mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const editions = {
  ja: { repo: "nishio/plurality-japanese", commit: "989d08b5f3bfdc01f714e188a50f8561857a553f", folder: "japanese" },
  en: { repo: "pluralitybook/plurality", commit: "5cca93370df137e60aa8a1d821342f0158cedff5", folder: "english" },
  de: { repo: "GermanPluralityBook/pluralitaet", commit: "fdbbd8997b49e118d8937d29e944d145553a1748", folder: "deutsch" },
};
const root = fileURLToPath(new URL("../library/plurality/", import.meta.url));
const raw = (edition, path) => `https://raw.githubusercontent.com/${edition.repo}/${edition.commit}/${path.split("/").map(encodeURIComponent).join("/")}`;

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function write(path, bytes) {
  const destination = join(root, path);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
}

async function batch(items, operation) {
  const results = [];
  for (let i = 0; i < items.length; i += 8) {
    results.push(...await Promise.all(items.slice(i, i + 8).map((item, j) => operation(item, i + j))));
  }
  return results;
}

const trees = new Map();
const editionsByRepo = new Map(Object.values(editions).map(edition => [edition.repo.toLowerCase(), edition]));
for (const edition of Object.values(editions)) {
  const uri = `https://api.github.com/repos/${edition.repo}/git/trees/${edition.commit}?recursive=1`;
  const tree = JSON.parse(await download(uri));
  if (tree.truncated) throw new Error(`Incomplete tree: ${edition.repo}`);
  trees.set(edition, new Map(tree.tree.filter(item => item.type === "blob").map(item => [item.path, item])));
}

const assets = new Map();
const manifest = {};
const figureSources = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)|!\[[^\]]*\]\(<?([^\s)>]+)/giu;
for (const [lang, edition] of Object.entries(editions)) {
  const folder = `contents/${edition.folder}/`;
  const files = [...trees.get(edition).keys()].filter(path => path.startsWith(folder) && /^\d.*\.md$/u.test(path.slice(folder.length)));
  // The human-edited Japanese chapter is the book's preface. The separate 1-preface
  // in this tree is the alternate text used by the earlier Polytype sample.
  const paths = files.filter(path => lang !== "ja" || path !== folder + "1-preface.md");
  const figures = {};
  const chapters = await batch(paths, async (path, index) => {
    const bytes = await download(raw(edition, path));
    for (const [, html, markdown] of bytes.toString().matchAll(figureSources)) {
      const reference = html ?? markdown;
      const match = /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/[^/]+\/(figs\/.+)$/iu.exec(reference);
      const origin = match && editionsByRepo.get(match[1].toLowerCase());
      const assetPath = match && decodeURIComponent(match[2]);
      const asset = origin && trees.get(origin).get(assetPath);
      if (!asset || !/\.(?:png|jpe?g|gif|webp)$/iu.test(assetPath)) {
        throw new Error(`Unsupported figure in ${path}: ${reference}`);
      }
      const local = "figures/" + asset.sha + extname(assetPath).toLowerCase();
      assets.set(local, { origin, assetPath });
      figures[reference] = local;
    }
    const file = lang + "/" + String(index + 1).padStart(2, "0") + ".md";
    await write(file, bytes);
    return { file, path };
  });
  manifest[lang] = { repo: edition.repo, commit: edition.commit, chapters, figures };
  console.log(`${lang}: ${chapters.length} chapters`);
}
await batch([...assets], async ([local, { origin, assetPath }]) => {
  await write(local, await download(raw(origin, assetPath)));
});
await write("index.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(`${assets.size} distinct figures`);
