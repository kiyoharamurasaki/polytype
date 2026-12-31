export const paperSizes = {
  A3: [297, 420], A4: [210, 297], A5: [148, 210], "B5 (ISO)": [176, 250],
  "B4 (JIS)": [257, 364], "B5 (JIS)": [182, 257],
  Letter: [215.9, 279.4], Legal: [215.9, 355.6], "Half Letter": [139.7, 215.9], Tabloid: [279.4, 431.8],
  Kindle: [107, 142],
};

export const kindleLayout = { mt: 6, mb: 6, mi: 6, mo: 6, ts: "no", binding: "none" };

export const fonts = {
  "Hiragino Mincho ProN": [400, 600], "Hiragino Sans": [400, 600],
  YuMincho: [400, 500, 600], YuGothic: [400, 500, 700], "Noto Serif JP": [400, 600, 700], "Noto Sans JP": [400, 500, 700],
  Baskerville: [400, 600, 700], Palatino: [400, 700], Georgia: [400, 700],
  "Times New Roman": [400, 700], "Helvetica Neue": [400, 500, 700], "Avenir Next": [400, 500, 600, 700],
};

const num = (key, label, value, min, max, step, unit) => ({ key, label, value, min, max, step, unit, type: "number" });
const choice = (key, label, value, options) => ({ key, label, value, options, type: "select" });
const color = (key, label, value = "#000000") => ({ key, label, value, type: "color" });
const yesNo = { yes: "yes", no: "no" };
const alignments = { left: "left", center: "center", right: "right" };
export const headingLevels = [1, 2, 3, 4, 5, 6];
export const headingColors = headingLevels.map(level => "hc" + level);

const headingSizes = [[20, 12, 40, 1], [13, 10, 30, 1], [11, 9, 24, 1],
  [10.5, 7, 24, .5], [10.5, 7, 24, .5], [10.5, 7, 24, .5]];
const headingSpacing = [36, 18, 12, 24, 24, 24];
const headingFields = levels => levels.flatMap(level => [
  num("h" + level, "headingLevel", ...headingSizes[level - 1], "pt"),
  num("h" + level + "t", "beforeHeading", headingSpacing[level - 1], 0, level === 1 ? 120 : 60, 2, "pt"),
  // The title alone has its own space below and alignment.
  ...(level === 1 ? [num("h1b", "afterHeading", 8, 0, 40, 1, "pt"),
    choice("h1a", "alignment", "center", { left: "left", center: "center" })] : []),
  color("hc" + level, "colors"),
].map(field => ({ ...field, heading: level })));

export const groups = [
  ["paperGroup", [
    choice("paper", "paper", "A4", Object.fromEntries(Object.keys(paperSizes).map(name => [name, name]))),
    choice("ts", "sides", "yes", { yes: "sidesTwo", no: "sidesOne" }),
    choice("unit", "unit", "mm", { mm: "mm", in: "in" }),
  ]],
  ["bookbinding", [
    choice("binding", "binding", "none", { file: "includeOnPaper", none: "omitFromPaper" }),
  ]],
  ["margins", [
    num("mi", "inside", 37, 5, 60, 1, "mm"), num("mo", "outside", 26, 5, 60, 1, "mm"),
    num("mt", "top", 27, 5, 60, 1, "mm"), num("mb", "bottom", 25, 5, 60, 1, "mm"),
  ]],
  ["body", [
    choice("font", "font", "Hiragino Mincho ProN", null),
    choice("latinFont", "latinFont", "inherit", { inherit: "sameAsBody", "Times New Roman": "Times New Roman",
      "Helvetica Neue": "Helvetica Neue", Palatino: "Palatino" }),
    choice("weight", "weight", "400", null),
    num("size", "size", 10.5, 7, 16, .5, "pt"), num("lh", "lineHeight", 175, 100, 250, 5, "%"),
    num("indent", "indent", 1, 0, 3, .5, "em"),
    choice("align", "alignment", "justified", { justified: "justify", left: "left" }),
  ], [
    num("pgap", "paragraphGap", 0, 0, 24, 1, "pt"),
    choice("hyph", "hyphens", "yes", yesNo),
    color("tc", "colors"),
  ]],
  ["headings", headingFields(headingLevels.slice(0, 2)), [
    ...headingFields(headingLevels.slice(2)),
  ]],
  ["emphasis", [
    // One colour for ** and *. A Ulysses style can still set "ec" apart, until the colour is changed here.
    color("sc", "colors"),
    { ...choice("em", "emphasisShape", "bold", { normal: "plainShape", bold: "bold", italic: "italic" }), mark: "*" },
    { ...color("ec", "colors"), mark: "*" },
  ]],
  ["quoteGroup", [
    choice("quote", "quote", "normal", { normal: "plainShape", italic: "italic" }),
    choice("qa", "alignment", "inherit", { inherit: "sameAsBody", justified: "justify", left: "left" }),
    color("qc", "colors"),
  ]],
  ["links", [color("blue", "colors")]],
  ["code", [color("cc", "colors")]],
  ["maths", [num("mathGap", "aroundMaths", 10, 0, 40, 1, "pt")]],
  ["notes", [
    num("fn", "size", 8, 6, 12, .5, "pt"), num("dl", "ruleLength", 50, 0, 170, 5, "mm"),
    choice("fna", "alignment", "inherit", { inherit: "sameAsBody", justified: "justify", left: "left" }),
  ], [
    num("dw", "ruleWidth", .5, 0, 2, .25, "pt"), num("fnlh", "lineHeight", 12, 8, 18, .5, "pt"),
    num("fnt", "aboveRule", 12, 0, 57, 1, "pt"), num("ds", "belowRule", 4, 0, 20, 1, "pt"),
    choice("dp", "ruleAlign", "left", { left: "left", right: "right" }),
  ]],
  ["header", [
    choice("hd", "showHeader", "chapter", { chapter: "includeOnPaper", none: "omitFromPaper" }),
    choice("hda", "alignment", "center", alignments),
  ]],
  ["footer", [
    choice("pna", "alignment", "center", alignments), num("pnb", "fromBottom", 12, 0, 40, 1, "mm"),
  ]],
];

export const definitions = new Map(groups.flatMap(([, fields, extra = []]) => [...fields, ...extra].map(field => [field.key, field])));
export const defaults = Object.freeze(Object.fromEntries([...definitions.values()].map(field => [field.key, field.value])));

export function settingValue(key, value, fallback = defaults[key]) {
  const field = definitions.get(key);
  if (!field) return fallback;
  if (field.type === "number") {
    if (value == null || String(value).trim() === "") return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(field.max, Math.max(field.min, number)) : fallback;
  }
  if (key === "font") return typeof value === "string" && value.trim() && !/[\u0000-\u001f]/u.test(value) ? value.trim() : fallback;
  if (key === "weight") return /^(?:[1-9]00)$/u.test(value) ? String(value) : fallback;
  if (field.type === "color") return /^#[\da-f]{6}$/iu.test(value) ? String(value).toLowerCase() : fallback;
  return Object.hasOwn(field.options, value) ? value : fallback;
}

export function migrateStoredSettings(input, unit) {
  if (unit === "pt" || input?.fnt == null || String(input.fnt).trim() === "" || !Number.isFinite(Number(input.fnt))) return input;
  const points = Number((Number(input.fnt) * 72 / 25.4).toFixed(6));
  return { ...input, fnt: points };
}

export function restoreSettings(input) {
  return Object.fromEntries([...definitions.keys()].map(key => {
    // Settings saved before ** and code had colours of their own.
    const fallback = headingColors.includes(key) ? settingValue(key, input?.hc) : key === "sc" ? settingValue(key, input?.ec) :
      key === "cc" ? settingValue(key, input?.blue) :
      ["h4", "h5", "h6"].includes(key) ? settingValue(key, settingValue("size", input?.size)) : defaults[key];
    return [key, settingValue(key, input?.[key], fallback)];
  }));
}

// English lines hold more words, so the text is larger, the column narrower and the lines closer.
const english = { ...defaults, font: "Baskerville", size: 11.5, lh: 150, mo: 36, mb: 28, fn: 9 };

export const presets = {
  // The author's own template, and the one Polytype starts with. Same values as styles/wabun-binder.ulss.
  binder: { name: "binderPreset", description: "binderDescription", layout: { cover: true, toc: true }, settings: {
    ...defaults, binding: "file", h2: 15, h2t: 24, h3: 12, h3t: 14, h4t: 14, h5t: 14, h6t: 14, fna: "left", fnt: 4, hd: "none",
  } },
  binderA5: { name: "binderA5Preset", description: "binderA5Description", settings: {
    ...defaults, paper: "A5", mi: 22, mo: 14, mt: 17, mb: 16, size: 9, lh: 175, fn: 7, h1: 16, h2: 11,
  } },
  basic: { name: "basicPreset", description: "basicDescription", settings: { ...defaults, mi: defaults.mo } },
  binderEn: { name: "englishBinderPreset", description: "binderDescription", language: "en", settings: { ...english } },
  binderA5En: { name: "englishBinderA5Preset", description: "binderA5Description", language: "en", settings: {
    ...english, paper: "A5", mi: 22, mo: 16, mt: 17, mb: 20, pnb: 10, size: 9.5, fn: 7.5, fnlh: 10, h1: 16, h2: 11,
  } },
  basicEn: { name: "englishBasicPreset", description: "basicDescription", language: "en", settings: { ...english, mi: english.mo } },
};

/** The same template for another language: the built-in ones come in pairs. */
export const localPreset = (id, language) => id.replace(/En$/u, "") + (language === "en" ? "En" : "");

export const languageFonts = { ja: "Hiragino Mincho ProN", en: "Baskerville", de: "Palatino" };

export function paperUnit(name) {
  return name in { Letter: true, Legal: true, "Half Letter": true, Tabloid: true } ? "in" : "mm";
}
