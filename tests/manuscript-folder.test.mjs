import assert from "node:assert/strict";
import test from "node:test";
import { imagesFor, manuscriptsIn, matchImage, readDirectory, readEntry } from "../src/manuscript-folder.js";

const list = (...paths) => paths.map(path => ({ path, file: path }));
const map = entries => new Map(entries.map(({ path, file }) => [path.normalize("NFC"), file]));

test("ドロップしたフォルダは、直下の .md を優先し、なければ直下の .txt を選ぶ", async () => {
  const file = name => ({ name, isFile: true, file: () => assert.fail("原稿を選ぶ前にファイルを読まない") });
  const dir = (name, ...children) => ({
    name, isDirectory: true,
    createReader() {
      const batches = children.map(child => [child]);
      return { readEntries: resolve => resolve(batches.shift() ?? []) };
    },
  });
  const root = (...children) => readEntry(dir("本", ...children));
  const candidates = async (...children) => manuscriptsIn(await root(...children)).map(f => f.path);
  const notes = dir("メモ", file("古い.md"));
  assert.deepEqual(await candidates(file("本.md"), file("控え.txt"), notes), ["本/本.md"]);
  assert.deepEqual(await candidates(file("01.md"), file("02.markdown")), ["本/01.md", "本/02.markdown"]);
  assert.deepEqual(await candidates(file("本.txt"), notes), ["本/本.txt"]);
  assert.deepEqual(await candidates(notes, file("a.png")), []);
});

test("フォルダの原稿に書かれた画像だけを読み、原稿から見た場所で渡す", async () => {
  const read = [];
  const file = name => ({ kind: "file", name, async getFile() { read.push(name); return name; } });
  const dir = (name, ...children) => ({ kind: "directory", name, async *values() { yield* children; } });
  const files = await readDirectory(dir("選択したフォルダ",
    dir("本", file("本.md"), dir("図", file("a b.png"), file("使わない.png"))),
    dir("共通", file("c.png")),
  ));
  assert.deepEqual(read, []);
  const wanted = imagesFor(files, "![](図/a%20b.png) ![](../共通/c.png) 100%", "本/本.md");
  assert.deepEqual(wanted.map(f => f.path), ["図/a b.png", "../共通/c.png"]);
  for (const entry of wanted) await entry.readFile();
  assert.deepEqual(read, ["a b.png", "c.png"]);
});

test("同じ名前の画像は、書かれた場所に近いものを選ぶ", () => {
  const images = map(list("1/fig.png", "2/fig.png", "図/が.png".normalize("NFD"), "Photo.JPG"));
  assert.equal(matchImage("./2/fig.png", images), "2/fig.png");
  assert.equal(matchImage("本/1/../2/fig.png", images), "2/fig.png");
  assert.equal(matchImage("図/が.png", images), "図/が.png".normalize("NFD"));
  assert.equal(matchImage("photo.jpg", images), "Photo.JPG");
  assert.equal(matchImage("figs/japanese/Photo.JPG", images), "Photo.JPG");
  assert.equal(matchImage("無い.png", images), null);
  assert.equal(matchImage("fig.png", map(list("本/別/fig.png", "本/fig.png"))), "本/fig.png");
});
