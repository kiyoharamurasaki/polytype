import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { defaults, headingColors, migrateStoredSettings, presets, restoreSettings } from "../src/settings.js";
import { generateULSS } from "../src/ulss/generate.js";
import { parseULSS } from "../src/ulss/parse.js";

test("階層別の見出し色を往復し、従来の共通色を引き継ぐ", () => {
  const legacy = restoreSettings({ hc: "#963123", hc3: "#000077" });
  assert.deepEqual(headingColors.map(key => legacy[key]), ["#963123", "#963123", "#000077", "#963123", "#963123", "#963123"]);
  assert.equal(restoreSettings({ size: 12 }).h6, 12);
  const { settings } = parseULSS([
    "heading-all { font-color: #344152 }",
    "heading-3 { font-color: #944331 }",
    "heading-6 { font-color: #2b4477; font-size: 12.5pt; margin-top: 14pt }",
  ].join("\n"));
  const exported = generateULSS(settings);
  assert.deepEqual(headingColors.map(key => settings[key]), ["#344152", "#344152", "#944331", "#344152", "#344152", "#2b4477"]);
  assert.deepEqual(parseULSS(exported).settings, settings);
  assert.match(exported, /heading-6 \{\s+font-color: #2b4477\s+font-size: 12.5pt\s+margin-top: 14pt\s+font-weight: bold\s+\}/u);
  for (const preset of Object.values(presets)) assert.deepEqual(parseULSS(generateULSS(preset.settings)).settings, preset.settings);
});

test("リンクとコードの既定色を黒で出力し、引用内にも選んだ色を使う", () => {
  const source = generateULSS();
  assert.match(source, /\$cool-blue = #000000/u);
  assert.match(source, /block-quote inline-link \{\s+font-color: \$cool-blue/u);
  assert.equal(parseULSS(generateULSS({ blue: "#5e409d" })).settings.blue, "#5e409d");
});

test("リンクとコードの色を別々に .ulss で往復し、分ける前の設定は同じ色のまま引き継ぐ", () => {
  const colors = source => (({ blue, cc }) => [blue, cc])(parseULSS(source).settings);
  assert.deepEqual(colors(generateULSS({ blue: "#205ea6", cc: "#5e409d" })), ["#205ea6", "#5e409d"]);
  const before = restoreSettings({ blue: "#205ea6" });
  assert.equal(before.cc, "#205ea6");
  assert.deepEqual(colors("$cool-blue = #205ea6\ninline-link { font-color: $cool-blue }\nblock-code { font-color: $cool-blue }"), ["#205ea6", "#205ea6"]);
  assert.deepEqual(colors("defaults { font-color: #403e3c }\ninline-link { font-color: #205ea6 }"), ["#205ea6", "#403e3c"]);
  const source = "inline-link { font-color: #205ea6 }\ninline-code { font-color: #205ea6 }\n";
  const baseline = parseULSS(source).settings;
  assert.deepEqual(colors(generateULSS({ ...baseline, cc: "#5e409d" }, { imported: { source, baseline } })), ["#205ea6", "#5e409d"]);
  const changedLink = generateULSS({ ...baseline, blue: "#5e409d" }, { imported: { source, baseline } });
  assert.deepEqual(colors(changedLink), ["#5e409d", "#205ea6"]);
  assert.match(changedLink, /inline-link \{\s+font-color: #5e409d\s+underline-color: #5e409d/u);

  const { cc, ...oldBaseline } = baseline;
  const original = source.replace("inline-code { font-color: #205ea6 }", "inline-code { font-color: #403e3c }");
  assert.deepEqual(colors(generateULSS(oldBaseline, { imported: { source: original, baseline: oldBaseline } })), ["#205ea6", "#403e3c"]);
});

test("脚注の揃えを .ulss で往復する", () => {
  for (const fna of ["inherit", "left", "justified"]) {
    assert.equal(parseULSS(generateULSS({ fna })).settings.fna, fna);
  }
  const source = "area-footnotes { text-alignment: left }";
  const baseline = parseULSS(source).settings;
  const edited = generateULSS({ ...baseline, fna: "inherit" }, { imported: { source, baseline } });
  assert.equal(parseULSS(edited).settings.fna, "inherit");
});

test("引用の揃えと数式の空きを .ulss で往復する", () => {
  assert.equal(restoreSettings().mathGap, 10);
  for (const qa of ["inherit", "left", "justified"]) {
    const exported = generateULSS({ qa, mathGap: 17.5 });
    assert.match(exported, /^\/\/ @polytype-math-gap 17\.5$/mu);
    assert.equal(parseULSS(exported).settings.mathGap, 17.5);
    assert.equal(parseULSS(exported).settings.qa, qa);
  }
  const source = "// @polytype-math-gap 17\nblock-quote { text-alignment: auto }\n";
  const baseline = parseULSS(source).settings;
  assert.equal(baseline.qa, "inherit");
  const edited = generateULSS({ ...baseline, qa: "justified", mathGap: 0 }, { imported: { source, baseline } });
  assert.match(edited, /^\/\/ @polytype-math-gap 0$/mu);
  assert.equal(parseULSS(edited).settings.mathGap, 0);
  assert.equal(parseULSS(edited).settings.qa, "justified");
});

test("章名の表示とヘッダー・ページ番号それぞれの揃えを .ulss で往復する", () => {
  const enabled = generateULSS({ hd: "chapter", hda: "right", pna: "left" });
  assert.match(enabled, /area-header \{\s+content: "%heading-1"\s+font-size: 8pt\s+vertical-alignment: bottom\s+bottom-spacing: 7mm\s+text-alignment: right/u);
  assert.equal(parseULSS(enabled).settings.hd, "chapter");
  assert.equal(parseULSS(enabled).settings.hda, "right");
  assert.equal(parseULSS(enabled).settings.pna, "left");
  assert.equal(parseULSS(generateULSS({ hd: "none", hda: "right" })).settings.hda, "right");
  assert.equal(parseULSS(generateULSS({ hd: "none" })).settings.hd, "none");
  const source = 'area-header :right-page { content: "%heading-1"; text-alignment: right }\narea-footer { text-alignment: left }';
  const baseline = parseULSS(source).settings;
  assert.equal(baseline.hd, "chapter");
  assert.equal(baseline.hda, "right");
  const footerOnly = generateULSS({ ...baseline, pna: "center" }, { imported: { source, baseline } });
  assert.match(footerOnly, /area-header :right-page \{ content: "%heading-1"; text-alignment: right \}/u);
  assert.equal(parseULSS(footerOnly).settings.hda, "right");
  assert.equal(parseULSS(footerOnly).settings.pna, "center");
  const edited = generateULSS({ ...baseline, hd: "none" }, { imported: { source, baseline } });
  assert.equal(parseULSS(edited).settings.hd, "none");
});

test("読み込んだスタイルは原文を保ち、変更した設定だけを上書きする", () => {
  const original = [
    "// @name 二段組",
    "// @author 書き手",
    "$size = 11pt",
    "document-settings { column-count: 2; column-spacing-width: 16pt }",
    "defaults { font-size: $size; ligatures: all }",
    'area-header:right-page { content: "%heading-1" }',
    "block-quote { text-alignment: left }",
    "area-footer { text-alignment: right; content: page-number }",
  ].join("\r\n") + "\r\n";
  const { settings: baseline, author } = parseULSS(original);
  const imported = { source: original, baseline };
  const unchanged = generateULSS(baseline, { imported, name: "二段組", author });
  const body = original.slice(original.indexOf("$size"));
  assert.ok(unchanged.endsWith(body));
  const edited = generateULSS({ ...baseline, size: 13, qa: "inherit" }, { imported, name: "二段組", author });
  assert.ok(edited.includes(body));
  assert.equal(parseULSS(edited).settings.size, 13);
  assert.equal(parseULSS(edited).settings.qa, "inherit");
  assert.equal(parseULSS(edited).author, "書き手");
  assert.equal(edited.match(/^document-settings/gmu).length, 1);
  assert.equal(edited.match(/^defaults/gmu).length, 2);
  assert.equal(parseULSS("document-settings { column-count: 2 }").valid, true);
  assert.equal(parseULSS("この文章には設定がありません。").valid, false);
});

test("欧文書体と区切り線の上の空きが往復し、従来の mm を pt に換算する", () => {
  const legacy = "area-footnotes { top-spacing: 4mm }";
  const baseline = parseULSS(legacy).settings;
  assert.ok(Math.abs(baseline.fnt - 4 * 72 / 25.4) < .000001);
  assert.equal(migrateStoredSettings({ fnt: 4 }).fnt, baseline.fnt);
  assert.equal(migrateStoredSettings({ fnt: 4 }, "pt").fnt, 4);
  assert.equal(restoreSettings().fnt, 12);
  const updated = { ...baseline, fnt: 16, latinFont: "Times New Roman" };
  const exported = generateULSS(updated, { imported: { source: legacy, baseline } });
  assert.match(exported, /@polytype-latin-font Times New Roman/u);
  assert.match(exported, /top-spacing: 16pt/u);
  assert.deepEqual(parseULSS(exported).settings, updated);
  assert.equal(parseULSS(generateULSS({ latinFont: "Hiragino Sans" })).settings.latinFont, "inherit");
});

test("Ulysses にない設定の説明は、書き出し直しても一度だけ書く", () => {
  let source = generateULSS({}).replaceAll("\n", "\r\n");
  for (const size of [13, 14, 15]) {
    const { settings: baseline } = parseULSS(source);
    source = generateULSS({ ...baseline, size, unit: "in" }, { imported: { source, baseline } });
    assert.equal(source.match(/Ulysses にない設定です/gu).length, 1);
    assert.equal(source.match(/@polytype-paper/gu).length, 1);
    assert.match(source, /Ulysses にない設定です。[^\r\n]*\r\n\/\/ @polytype-paper /u);
    assert.deepEqual(parseULSS(source).settings, restoreSettings({ ...baseline, size, unit: "in" }));
  }
  const plain = "// @polytype-paper-notes A4\ndefaults { font-size: 11pt }";
  const { settings: baseline } = parseULSS(plain);
  const unchanged = generateULSS(baseline, { imported: { source: plain, baseline } });
  assert.doesNotMatch(unchanged, /Ulysses にない設定/u);
  assert.ok(unchanged.endsWith(plain));
});

test("** の色は * と別に .ulss で往復し、黒は周りの文字と同じ色にする", () => {
  const source = generateULSS({ ...defaults, tc: "#403e3c", sc: "#af3029" });
  assert.match(source, /inline-strong \{\s+font-color: #af3029/u);
  assert.match(source, /inline-emphasis \{\s+font-color: #403e3c/u);
  assert.equal(parseULSS(source).settings.sc, "#af3029");
  const plain = generateULSS({ ...defaults, tc: "#403e3c" });
  assert.doesNotMatch(plain, /inline-strong \{\s+font-color/u);
  assert.equal(parseULSS(plain, { ...defaults, sc: "#af3029" }).settings.sc, "#000000");
  assert.equal(restoreSettings({ ec: "#af3029" }).sc, "#af3029");
});

test("和文 Binder の設定は、配る .ulss と同じ", async () => {
  const source = await readFile(new URL("../styles/wabun-binder.ulss", import.meta.url), "utf8");
  assert.deepEqual(parseULSS(source).settings, presets.binder.settings);
});
