import { parseMarkdown } from "./markdown.js";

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
    const local = await fetchBookFile(folder + "index.json").then(response => response.json()).catch(() => null);
    if (local?.[lang]) return { edition: local[lang], folder };
  }
  const manifest = await (await fetchBookFile("samples/plurality-index.json")).json();
  return { edition: manifest[lang], folder: "" };
}

async function readBook(lang) {
  const { edition, folder } = await readEdition(lang);
  const chapters = await Promise.all(edition.chapters.map(async ({ file }) => (await fetchBookFile(folder + file)).text()));
  return {
    chapters,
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

function figureMarkdown(body) {
  const image = /<img\b(?:"[^"]*"|'[^']*'|[^"'<])*?>/iu.exec(body)?.[0];
  if (!image) return body;
  const attribute = name => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "iu").exec(image)?.slice(1).find(value => value !== undefined);
  const source = attribute("src");
  if (!source) return body;
  const alt = (attribute("alt") ?? "").replace(/[\\[\]_*~`<>]/gu, "\\$&");
  const caption = body.replace(image, "").replace(/<\/?figcaption\b[^>]*>/giu, "").trim().replace(/\s*\r?\n\s*/gu, " ");
  return "\n\n![" + alt + "](<" + source + ">)" + (caption ? "\n" + caption : "") + "\n\n";
}

function prepareChapter(source) {
  const edits = [];
  let shift = 0;
  const text = source.replace(/<figure\b[^>]*>([\s\S]*?)<\/figure>|<br\s*><\/br>|<sup>([^<>\n]+)<\/sup>/giu,
    (match, figure, reading, start) => {
      const replacement = figure !== undefined ? figureMarkdown(figure)
        .replace(/<br\s*><\/br>/giu, "<br>").replace(/<sup>([^<>\n]+)<\/sup>/giu, "($1)")
        : reading !== undefined ? "(" + reading + ")" : "<br>";
      const offset = start + shift;
      const end = start + match.length;
      edits.push({ offset, limit: offset + replacement.length, start, end });
      shift += replacement.length - match.length;
      return replacement;
    });
  const offsets = [0, ...Array.from(text.matchAll(/\r\n?|\n|\u2029/gu), match => match.index + match[0].length)];
  function originalOffset(line, trailing) {
    const offset = offsets[line] ?? text.length;
    const edit = edits.findLast(edit => edit.offset <= offset);
    if (!edit) return offset;
    if (offset >= edit.limit) return edit.end + offset - edit.limit;
    return trailing && offset > edit.offset ? edit.end : edit.start;
  }
  return {
    text,
    sourceExcerpt: ([start, end]) => source.slice(originalOffset(start), originalOffset(end, true)).replace(/(?:\r\n?|\n|\u2029)$/u, ""),
  };
}

export function parsePlurality(book, sourceLabel) {
  const notes = new Map();
  const blocks = book.chapters.flatMap((chapter, index) => {
    const { text, sourceExcerpt } = prepareChapter(chapter);
    const parsed = parseMarkdown(text, { mode: "markdown", bookChapter: index + 1, sourceExcerpt });
    for (const [key, note] of parsed.notes) notes.set(key, note);
    return parsed.blocks;
  });
  blocks.push(...parseMarkdown(`[${sourceLabel} · ${book.provenance}](${book.reference})`, { mode: "markdown", sourceExcerpt: () => "" }).blocks);
  return { blocks, notes, bundledImages: book.bundledImages };
}
