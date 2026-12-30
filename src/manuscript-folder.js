const imageFile = /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|tiff?|heic)$/iu;
const markdownFile = /\.(?:md|markdown)$/iu;
const textFile = /\.txt$/iu;
const wanted = name => imageFile.test(name) || markdownFile.test(name) || textFile.test(name) || name === "info.json";
const skipped = name => name.startsWith(".") || name === "node_modules";
const fileLimit = 5000;

const folderOf = path => path.split("/").slice(0, -1);
const nameOf = path => path.split("/").at(-1);

function add(files, path, topLevel, readFile) {
  if (files.length >= fileLimit) throw new Error("Too many files");
  files.push({ path, topLevel, readFile });
}

/** List dropped files without opening them. Directories return entries in batches. */
export async function readEntry(entry, files = [], parent = "", root = entry.isDirectory ? entry.name + "/" : "") {
  const path = parent + entry.name;
  if (entry.isFile) {
    if (wanted(entry.name)) add(files, path, parent === root, () => new Promise((resolve, reject) => entry.file(resolve, reject)));
    return files;
  }
  const reader = entry.createReader();
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return files;
    for (const child of batch) if (!skipped(child.name)) await readEntry(child, files, path + "/", root);
  }
}

/** Whether Ulysses wrote this TextBundle. It says so in info.json, and there each line is a paragraph. */
export async function writtenByUlysses(files, folder = "") {
  const info = files.find(({ path }) => path === folder + "info.json");
  if (!info) return false;
  try {
    return /^com\.(?:ulyssesapp|soulmen)\./u.test(JSON.parse(await (await info.readFile()).text()).creatorIdentifier);
  } catch { return false; }
}

/** Choose among files at the top level, using .txt only when no Markdown is present. */
export function manuscriptsIn(files) {
  const top = files.filter(file => file.topLevel);
  const markdown = top.filter(({ path }) => markdownFile.test(path));
  return markdown.length ? markdown : top.filter(({ path }) => textFile.test(path));
}

/** The path as the manuscript would write it, so that images with the same name in other folders stay apart. */
function relativePath(path, manuscriptPath) {
  const from = folderOf(manuscriptPath);
  const to = path.split("/");
  while (from.length && to.length > 1 && from[0] === to[0]) { from.shift(); to.shift(); }
  return [...from.map(() => ".."), ...to].join("/");
}

const decoded = text => text.replace(/(?:%[0-9a-f]{2})+/giu, code => {
  try { return decodeURIComponent(code); } catch { return code; }
});

/** Only the images the manuscript mentions, so that a big folder isn't copied into the browser. */
export function imagesFor(files, source, manuscriptPath = "") {
  const text = decoded(source).normalize("NFC").toLowerCase();
  return files.filter(({ path }) => imageFile.test(path) && text.includes(nameOf(path).normalize("NFC").toLowerCase()))
    .map(entry => ({ ...entry, path: relativePath(entry.path, manuscriptPath) }));
}

/** Find an image by its path. When the folders differ, the one that shares the most of the path wins. */
export function matchImage(reference, images) {
  const parts = [];
  for (const part of reference.normalize("NFC").split("/")) {
    if (part === "..") {
      if (parts.length && parts.at(-1) !== "..") parts.pop(); else parts.push(part);
    } else if (part && part !== ".") parts.push(part);
  }
  const exact = images.get(parts.join("/"));
  if (exact) return exact;
  const target = parts.map(part => part.toLowerCase()).reverse();
  let best = null;
  let length = 0;
  let depth = Infinity;
  for (const [path, file] of images) {
    const candidate = path.normalize("NFC").toLowerCase().split("/").reverse();
    let shared = 0;
    while (shared < target.length && candidate[shared] === target[shared]) shared++;
    if (shared && (shared > length || (shared === length && candidate.length < depth))) {
      [best, length, depth] = [file, shared, candidate.length];
    }
  }
  return best;
}
