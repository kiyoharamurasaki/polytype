const base = new URL("../", import.meta.url);
const books = new Map();
async function fetchBookFile(path) {
  const response = await fetch(new URL(path, base));
  if (!response.ok) throw new Error("Plurality file unavailable: " + path);
  return response;
}

async function readEdition(lang) {
  if (["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)) {
    const folder = "library/plurality/";
    const local = await fetchBookFile(folder + "print-index.json").then(response => response.json()).catch(() => null);
    if (local?.[lang]) return { edition: local[lang], folder };
  }
  const manifest = await (await fetchBookFile("samples/plurality-index.json")).json();
  return { edition: manifest[lang], folder: "" };
}

async function readBook(lang) {
  const { edition, folder } = await readEdition(lang);
  const chapters = await Promise.all(edition.chapters.map(async ({ file }) => (await fetchBookFile(folder + file)).text()));
  return {
    source: chapters.join("\n\n"),
    reference: `https://github.com/${edition.repo}/tree/${edition.commit}`,
    provenance: `${edition.repo}@${edition.commit.slice(0, 8)}`,
    bundledImages: new Map(Object.entries(edition.figures).map(([reference, file]) =>
      [reference, new URL(folder + file, base).href])),
  };
}

export function loadPlurality(lang) {
  if (!books.has(lang)) {
    books.set(lang, readBook(lang).catch(error => {
      books.delete(lang);
      throw error;
    }));
  }
  return books.get(lang);
}
