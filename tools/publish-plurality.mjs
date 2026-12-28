import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { correctChapter, prepareEdition } from "./plurality-edits.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const original = join(root, "library/plurality");
const publicDirectory = "library/plurality-public/";
const editions = JSON.parse(await readFile(join(original, "index.json"), "utf8"));

const figureNumbers = {
  "communitynotes.png": "5-4-A",
  "worldcongress.png": "5-6-A",
  "gitcoin_projectpage.png": "5-7-B",
  "chatgpt_adoption.png": "6-0-A",
  "6-0-A.jpg": "6-0-A",
};
const figureNotice = {
  ja: "この図は他社のアプリの画面（またはロゴ）を含むため、Polytype 版では外しています。[原本]({source})を参照してください。",
  en: "This figure contains a screenshot (or logos) from a third-party product, so it is omitted from the Polytype edition. Please see the [original book]({source}).",
  de: "Diese Abbildung enthält ein Bildschirmfoto (bzw. Logos) eines fremden Produkts und fehlt deshalb in der Polytype-Ausgabe. Bitte sehen Sie im [Originalbuch]({source}) nach.",
};
const quoteNotice = {
  ja: "ここにあった引用は、転載の条件を確かめられなかったため、Polytype 版では外しています。[日本語訳の原本]({source})を参照してください。",
  en: "The quotation that appeared here is omitted from the Polytype edition because its reuse terms could not be verified. Please see the [original book]({source}).",
  de: "Das Zitat an dieser Stelle fehlt in der Polytype-Ausgabe, da die Bedingungen für die Weiterverwendung nicht überprüft werden konnten. Bitte sehen Sie im [Originalbuch]({source}) nach.",
};
const preface = {
  ja: { file: "ja/03.md", quote: /^>[^\r\n]+\r?\n─ダライ・ラマ14世(?=\r?$)/mu },
  en: { file: "en/05.md", quote: /^>[^\r\n]+Dalai Lama XIV[ \t]*(?=\r?$)/mu },
  de: { file: "de/05.md", quote: /^>[^\r\n]+Dalai Lama XIV[ \t]*(?=\r?$)/mu },
};

// These two figures and captions are already absent at the pinned Japanese revision.
const japaneseCaptions = {
  "ja/21.md": {
    number: "5-4-A",
    before: "[コミュニティノート](https://en.wikipedia.org/wiki/Community_Notes)",
    originalChapter: "en/23.md",
    caption: "**図 5-4-A X のコミュニティノートが誤解を招く投稿を訂正している例。** [英語原本]({source})の出典はアプリからの画面キャプチャ（fair use）。",
  },
  "ja/23.md": {
    number: "5-6-A",
    before: "投票の際、各国は、",
    originalChapter: "en/25.md",
    caption: "**図 5-6-A 『Civilization VI』の「世界会議」でプレイヤーが外交的支持の使い方を選ぶ場面。** [英語原本]({source})の出典はゲームからの画面キャプチャ（fair use）。",
  },
};
const captionNotes = {
  ja: {
    "5-7-B": "英語原本は、アプリの画面キャプチャを fair use と注記しています。",
    "6-0-A": "英語原本の出典は Netscribes のデータと [Icons8](https://icons8.com/) のロゴ（fair use）です。",
  },
  en: {},
  de: {
    "5-6-A": "Die englische Originalausgabe kennzeichnet das Bildschirmfoto als Fair Use.",
    "5-7-B": "Die englische Originalausgabe kennzeichnet das Bildschirmfoto als Fair Use.",
  },
};
const omittedAssets = new Set();
const publicAssets = new Set();
const publicChapters = [];
const manifest = {};
const localManifest = {};

function removeFigures(text, figures, excluded, omitted, notice, notes) {
  return text.replace(/<figure\b[^>]*>([\s\S]*?)<\/figure>/giu, (block, body) => {
    const image = /<img\b(?:"[^"]*"|'[^']*'|[^"'<])*?>/iu.exec(body)?.[0];
    const reference = image?.match(/\bsrc\s*=\s*(["'])(.*?)\1/iu)?.[2];
    const number = reference && excluded.get(reference);
    if (!number) return block;
    const caption = body.replace(image, "").replace(/<\/?figcaption\b[^>]*>/giu, "").trim()
      .replace(/^\*\*[ \t]+/u, "**").replace(/[ \t]+\*\*$/u, "**");
    if (!caption.includes(number) || omitted.has(number)) throw new Error("Unexpected caption for figure " + number);
    omitted.add(number);
    omittedAssets.add(figures[reference]);
    return [notice, caption, notes[number]].filter(Boolean).join("\n\n");
  });
}

for (const [lang, { repo, commit, chapters, figures }] of Object.entries(editions)) {
  const source = `https://github.com/${repo}/tree/${commit}`;
  const notice = figureNotice[lang].replace("{source}", source);
  const excluded = new Map(Object.keys(figures).flatMap(reference => {
    const name = basename(new URL(reference).pathname);
    return Object.hasOwn(figureNumbers, name) ? [[reference, figureNumbers[name]]] : [];
  }));
  const omitted = new Set();
  let removedQuote = false;
  const publicEdition = { repo, commit, chapters: [], figures: {} };
  const localEdition = { repo, commit, chapters: [], figures };
  const publicTexts = [];
  const localTexts = [];

  for (const chapter of chapters) {
    const { file } = chapter;
    let text = await readFile(join(original, file), "utf8");
    localTexts.push(["print/" + file, correctChapter(text, file)]);
    localEdition.chapters.push({ ...chapter, file: "print/" + file });
    text = removeFigures(text, figures, excluded, omitted, notice, captionNotes[lang]);
    const addition = japaneseCaptions[file];
    if (addition) {
      if (!text.includes(addition.before) || omitted.has(addition.number)) throw new Error("Unexpected figure location in " + file);
      const english = editions.en;
      const origin = english.chapters.find(chapter => chapter.file === addition.originalChapter);
      const chapterPath = origin.path.split("/").map(encodeURIComponent).join("/");
      const caption = addition.caption.replace("{source}", `https://github.com/${english.repo}/blob/${english.commit}/${chapterPath}`);
      text = text.replace(addition.before, `${notice}\n\n${caption}\n\n${addition.before}`);
      omitted.add(addition.number);
    }
    if (file === preface[lang].file) {
      const { quote } = preface[lang];
      if (!quote.test(text)) throw new Error("Opening quotation not found in " + file);
      text = text.replace(quote, quoteNotice[lang].replace("{source}", source));
      removedQuote = true;
    }
    for (const reference of excluded.keys()) {
      if (text.includes(reference)) throw new Error("Omitted image still referenced in " + file);
    }
    const destination = publicDirectory + file;
    publicTexts.push([destination, correctChapter(text, file)]);
    publicEdition.chapters.push({ ...chapter, file: destination });
  }
  if (omitted.size !== 4 || !removedQuote) throw new Error("Missing an omission in the " + lang + " edition");
  for (const [reference, file] of Object.entries(figures)) {
    if (excluded.has(reference)) continue;
    publicAssets.add(file);
    publicEdition.figures[reference] = publicDirectory + file;
  }
  manifest[lang] = publicEdition;
  localManifest[lang] = localEdition;
  const provenance = repo + "@" + commit.slice(0, 8);
  publicChapters.push(...prepareEdition(publicTexts, lang, source, provenance));
  for (const [file, text] of prepareEdition(localTexts, lang, source, provenance)) {
    const destination = join(original, file);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, text);
  }
  console.log(`${lang}: ${chapters.length} chapters, ${omitted.size} figure notices and 1 quotation notice`);
}

for (const file of omittedAssets) {
  if (publicAssets.has(file)) throw new Error("Omitted image is still in the public manifest: " + file);
}
for (const [file, text] of publicChapters) {
  const destination = join(root, file);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, text);
}
await mkdir(join(root, publicDirectory, "figures"), { recursive: true });
for (const file of publicAssets) await copyFile(join(original, file), join(root, publicDirectory, file));
await writeFile(join(root, "samples/plurality-index.json"), JSON.stringify(manifest, null, 2) + "\n");
await writeFile(join(original, "print-index.json"), JSON.stringify(localManifest, null, 2) + "\n");
console.log(`${publicAssets.size} distinct public figures`);
