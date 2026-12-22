import assert from "node:assert/strict";
import test from "node:test";
import { headingColors, presets, restoreSettings } from "../src/settings.js";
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
