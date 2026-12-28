const front = {
  ja: "E・グレン・ワイル、オードリー・タンと ⿻ コミュニティ",
  en: "E. Glen Weyl, Audrey Tang and the ⿻ community",
  de: "E. Glen Weyl, Audrey Tang und die ⿻-Community",
};
const credit = { ja: "収録版の出典", en: "Source edition", de: "Quellausgabe" };
const urlPart = String.raw`[^\s()<>"\\]|\([^\s()<>"\\]*\)|\\[()_&#~.]`;
const malformedLink = new RegExp(String.raw`(?<![!\\])(\[(?:[^\[\]\\\r\n]|\\[^\r\n])+\])\(\((https?:\/\/(?:${urlPart})+)\)\)?`, "giu");
const escapedURL = new RegExp(String.raw`<img\b[^>]*>|https?:\/\/(?:${urlPart})+`, "giu");

function fixCaption(figure) {
  const tags = [...figure.matchAll(/<\/?figcaption>/giu)];
  if (tags.length === 2 && tags.every(tag => tag[0].toLowerCase() === "<figcaption>")) {
    const last = tags[1].index;
    return figure.slice(0, last) + "</figcaption>" + figure.slice(last + tags[1][0].length);
  }
  if (tags.length > 1) return figure;
  const image = /<img\b(?:"[^"]*"|'[^']*'|[^"'<>])*?>/iu.exec(figure);
  if (!image) return figure;
  const start = image.index + image[0].length;
  const tag = tags[0];
  const end = figure.lastIndexOf("</figure>");
  const caption = (tag ? figure.slice(start, tag.index) + figure.slice(tag.index + tag[0].length, end) : figure.slice(start, end)).trim();
  if (!caption) return figure;
  return figure.slice(0, start) + "\n\n<figcaption>" + caption + "</figcaption>\n" + figure.slice(end);
}

export function correctChapter(text, file) {
  text = text.replace(/<figcaptionby>/giu, "<figcaption>")
    .replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/giu, fixCaption)
    .replace(/(<\/figure>[ \t]*)\r?\n[ \t]*<br[ \t]*><\/br>[ \t]*(?=\r?$)/gmu, "$1")
    .replace(/\*\*(\[\^[^\]\r\n]+\]|⿻)\*\*/gu, "$1")
    .replace(malformedLink, "$1($2)")
    .replace(escapedURL, match => match.startsWith("<") ? match : match.replace(/\\([_&#~().])/gu, "$1"));
  switch (file) {
    case "en/02.md":
    case "de/02.md":
      return text.replaceAll('<span aria-label="Plurality">⿻</span>', "⿻");
    case "ja/26.md":
    case "en/28.md":
    case "de/28.md":
      return text.replace(/(?:\\_\\_|__)(Stanford Institute for Economic Policy Research \(SIEPR\) Working Paper)\\?_/u, "_$1_");
    case "ja/04.md":
      return text.replace(/(そしてそれが過去半)[ \t]*\r?\n\r?\n(世紀の大半[^\r\n]*?\S)[ \t]*(?=\r?$)/mu, "$1$2")
        .replace("民間主導<sup>しゅどう</sup>", "民間<ruby>主導<rt>しゅどう</rt></ruby>");
    case "ja/06.md":
      if (/^\[\^116\]:/mu.test(text)) return text;
      return text.trimEnd() + '\n\n[^116]: “Taiwan Country Report Report,” BTI Transformation Index, n.d., https://bti-project.org/en/reports/country-report/TWN.\n';
    case "ja/11.md":
      return text.replace(/\[金盾\]\((https?:\/\/[^\s()]+)\)<sup>きん[ \u3000]+じゅん<\/sup>/u,
        "[<ruby>金<rt>きん</rt></ruby><ruby>盾<rt>じゅん</rt></ruby>]($1)");
    case "ja/12.md":
      return text.replace(/(?<!\d)100([2-5])\\=(?=\d)/gu, "100^$1^=\u200B");
    case "en/14.md":
      return text.replace(/(?<!\d)100\^([2-5])=(?=\d)/gu, "100^$1^=\u200B");
    case "en/06.md":
    case "de/06.md":
      return text.replaceAll("[^Ngrams]", "[^ngrams]");
    case "en/20.md":
      return text.replace(/^\[\^Lowry\] /mu, "[^Lowry]: ");
    case "en/23.md":
    case "de/23.md":
      return text.replaceAll("[^AnnoManifest]", "[^AnnoManifestSlide]");
    case "en/12.md":
    case "de/12.md":
      return splitRepeatedNote(text, "Deming");
    case "en/30.md":
      return splitRepeatedNote(text, "Note");
    case "de/01.md":
      return text.replace(/von\[\*(The Journey of Humanity)\]\(([^)]+)\)\*/u, "von [*$1*]($2)");
    case "de/15.md":
      return text.replace("geschützt sind**.", "geschützt sind.");
    case "de/29.md":
      return text.replace("_Simians, Cyborgs and Women: Die Neuerfindung der Natur (", "_Simians, Cyborgs and Women: Die Neuerfindung der Natur_ (");
    default:
      return text;
  }
}

function splitRepeatedNote(text, label) {
  const note = "[^" + label + "]";
  const start = text.indexOf(note + ":");
  const next = text.indexOf(note, start + note.length + 1);
  return next < 0 ? text : text.slice(0, next) + text.slice(next).replaceAll(note, "[^" + label + "-2]");
}

// A downloadable concatenation and its separate chapters use the same note definitions.
export function prepareEdition(chapters, lang, source, provenance) {
  const occurrences = new Map();
  for (const [, text] of chapters) {
    for (const [, label] of text.matchAll(/^ {0,3}\[\^([^\]\r\n]+)\]:/gmu)) {
      occurrences.set(label, (occurrences.get(label) ?? 0) + 1);
    }
  }
  return chapters.map(([file, text], index) => {
    const labels = new Set([...text.matchAll(/^ {0,3}\[\^([^\]\r\n]+)\]:/gmu)].map(match => match[1]));
    text = text.replace(/(?<!\\)\[\^([^\]\r\n]+)\]/gu, (ref, label) =>
      labels.has(label) && occurrences.get(label) > 1 ? "[^" + String(index + 1) + "-" + label + "]" : ref);
    if (!index) text = "---\ntitle: Plurality\nauthor: " + front[lang] + "\nlang: " + lang + "\n---\n\n" + text;
    if (index === chapters.length - 1) text = text.trimEnd() + "\n\n[" + credit[lang] + " · " + provenance + "](" + source + ")\n";
    return [file, text];
  });
}
