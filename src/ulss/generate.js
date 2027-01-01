import { defaults, headingLevels, paperSizes, restoreSettings } from "../settings.js";
import { propertyMap } from "./parse.js";

const metadataText = value => String(value ?? "").replace(/[\r\n\u2028\u2029]/gu, " ").trim();
const block = (selector, properties) => selector + " {\n" +
  Object.entries(properties).map(([name, value]) => "  " + name + ": " + value).join("\n") + "\n}";
const linkStyle = { "font-color": "$cool-blue", underline: "single", "underline-color": "$cool-blue" };
export const generator = "Polytype 0.1.0 Preview";
const metadataSettings = { paper: "paper", unit: "unit", binding: "binding", weight: "weight", latinFont: "latin-font", mathGap: "math-gap" };
// People who open the file can see which settings belong to Polytype alone.
const polytypeNote = "// Ulysses にない設定です。Polytype で開くと使われます。 / Not in Ulysses. Polytype reads these settings.";
const chapterHeader = s => s.hd === "chapter" ? {
  content: '"%heading-1"', "font-size": "8pt", "vertical-alignment": "bottom", "bottom-spacing": "7mm", "text-alignment": s.hda,
} : { content: "none", "text-alignment": s.hda };

function importedULSS(s, { source, baseline: saved }, name, author) {
  const baseline = restoreSettings(saved);
  const changed = key => s[key] !== baseline[key];
  const rules = new Map();
  function set(selector, property, value) {
    if (!rules.has(selector)) rules.set(selector, {});
    rules.get(selector)[property] = value;
  }
  for (const [selector, properties] of Object.entries(propertyMap)) {
    for (const [key, [property, unit = ""]] of Object.entries(properties)) {
      if (!changed(key) || ["blue", "cc"].includes(key)) continue;
      const value = key === "font" ? JSON.stringify(s.font) : ["qa", "fna"].includes(key) && s[key] === "inherit" ? "auto" : s[key] + unit;
      set(selector, property, value);
    }
  }
  for (const level of headingLevels) {
    const selector = "heading-" + level;
    if (changed("h" + level)) set(selector, "font-size", s["h" + level] + "pt");
    if (changed("h" + level + "t")) set(selector, "margin-top", s["h" + level + "t"] + "pt");
    if (changed("hc" + level)) set(selector, "font-color", s["hc" + level]);
  }
  if (changed("weight")) set("defaults", "font-weight", Number(s.weight) >= 600 ? "bold" : "normal");
  if (changed("paper")) {
    const [width, height] = paperSizes[s.paper];
    set("document-settings", "page-width", width + "mm");
    set("document-settings", "page-height", height + "mm");
  }
  if (changed("hd") || changed("hda")) {
    const header = changed("hd") ? chapterHeader(s) : { "text-alignment": s.hda };
    const pageRules = new Set([...source.matchAll(/^[ \t]*area-header[ \t]*:[ \t]*((?:first|left|right)-page)\s*\{/gmu)]
      .map(([, side]) => "area-header :" + side));
    for (const selector of ["area-header", ...pageRules]) {
      for (const [property, value] of Object.entries(header)) set(selector, property, value);
    }
  }
  if (changed("em") || changed("ec")) {
    const emphasis = rules.get("inline-emphasis") ?? {};
    if (changed("em")) {
      emphasis["font-weight"] = s.em === "bold" ? "bold" : "normal";
      emphasis["font-slant"] = s.em === "italic" ? "italic" : "normal";
    }
    for (const [property, value] of Object.entries(emphasis)) {
      set("inline-emphasis", property, value);
      set("inline-citation", property, value);
    }
  }
  if (changed("blue")) {
    for (const selector of ["inline-link", "block-quote inline-link"]) {
      set(selector, "font-color", s.blue);
      set(selector, "underline-color", s.blue);
    }
  }
  if (changed("cc")) {
    for (const selector of ["block-code", "inline-code"]) set(selector, "font-color", s.cc);
  }
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const stylesheet = source.replace(/^\uFEFF/u, "");
  const metadataLine = /^\/\/[ \t]*@([\w-]+)(?:[ \t][^\r\n]*)?(?:\r?\n|$)/gmu;
  const existing = new Set([...stylesheet.matchAll(metadataLine)].map(([, key]) => key));
  const metadata = new Map([["name", name], ["author", author], ["generator", generator],
    // Gather these at the top, so the note above them appears once however often the file is exported.
    ...Object.entries(metadataSettings).filter(([key, tag]) => changed(key) || existing.has("polytype-" + tag))
      .map(([key, tag]) => ["polytype-" + tag, s[key]])]);
  const header = [...metadata].filter(([, value]) => value != null && value !== "")
    .map(([key, value]) => "// @" + key + " " + value);
  const firstSetting = header.findIndex(line => line.startsWith("// @polytype-"));
  if (firstSetting >= 0) header.splice(firstSetting, 0, polytypeNote);
  const original = stylesheet.replace(metadataLine, (line, key) => metadata.has(key) ? "" : line)
    .replace(/^\/\/[^\r\n]*(?:\r?\n|$)/gmu, line => line.trimEnd() === polytypeNote ? "" : line);
  // Ulysses applies later declarations last. Keep original rules, including variables and mixins,
  // and append overrides for the settings the author actually edited.
  const overrides = [...rules].map(([selector, properties]) => block(selector, properties).replaceAll("\n", newline));
  return header.join(newline) + newline + newline + original +
    (overrides.length ? newline + newline + overrides.join(newline + newline) + newline : "");
}

export function generateULSS(input, { name = "", author = "", imported } = {}) {
  const s = restoreSettings(input);
  if (imported) return importedULSS(s, imported, metadataText(name) || "Polytype", metadataText(author));
  const lines = [
    "// @name " + (metadataText(name) || "Polytype"),
    ...(metadataText(author) ? ["// @author " + metadataText(author)] : []),
    "// @generator " + generator,
    polytypeNote,
    ...Object.entries(metadataSettings).map(([key, tag]) => "// @polytype-" + tag + " " + s[key]),
    block("document-settings", {
      ...(s.paper === "Kindle" && {
        "page-width": paperSizes.Kindle[0] + "mm", "page-height": paperSizes.Kindle[1] + "mm",
      }),
      "two-sided": s.ts, "page-binding": "left", "section-break": "heading-1",
      "footnote-enumeration": "per-section", "footnote-placement": "end-of-page", "footnote-style": "decimal",
      "page-inset-top": s.mt + "mm", "page-inset-bottom": s.mb + "mm",
      "page-inset-inner": s.mi + "mm", "page-inset-outer": s.mo + "mm",
    }),
    block("defaults", {
      "font-family": JSON.stringify(s.font), "font-size": s.size + "pt",
      ...(s.weight !== "400" && { "font-weight": Number(s.weight) >= 600 ? "bold" : "normal" }),
      "text-alignment": s.align, "font-color": s.tc, "line-height": s.lh + "%", hyphenation: s.hyph,
    }),
    block("paragraph", { "first-line-indent": s.indent + "em" }),
    block("paragraph + paragraph", { "margin-top": s.pgap + "pt" }),
    block("heading-all + paragraph", { "first-line-indent": "0em" }),
    block("heading-all", { "line-height": "150%", "keep-with-following": "true", "text-alignment": "left" }),
    ...headingLevels.map(level => block("heading-" + level, {
      "font-color": s["hc" + level], "font-size": s["h" + level] + "pt", "margin-top": s["h" + level + "t"] + "pt",
      ...(level <= 3 && { "margin-bottom": (level === 1 ? s.h1b : s["h" + level]) + "pt" }),
      "font-weight": "bold", ...(level === 1 && { "text-alignment": s.h1a }),
    })),
    block("area-header", chapterHeader(s)),
    block("area-footer", { content: "page-number", "bottom-spacing": s.pnb + "mm", "text-alignment": s.pna }),
    block("area-footnotes", {
      "font-size": s.fn + "pt", "line-height": s.fnlh + "pt", "top-spacing": s.fnt + "pt",
      "text-alignment": s.fna === "inherit" ? "auto" : s.fna,
      "divider-length": s.dl + "mm", "divider-width": s.dw + "pt", "divider-position": s.dp, "divider-spacing": s.ds + "pt",
    }),
    block("block-all", { "margin-top": "12pt", "margin-bottom": "12pt", "margin-left": "3em", "margin-right": "3em" }),
    block("block-quote", {
      "font-slant": s.quote, "font-color": s.qc, ...(s.qa !== "inherit" && { "text-alignment": s.qa }),
    }),
    block("block-quote paragraph", { "first-line-indent": "0em" }),
    block("list-all paragraph", { "first-line-indent": "0em" }),
    block("list-all", { "margin-left": "3em", "margin-top": "12pt" }),
    block("list-ordered", { "enumeration-format": '"%d."', "text-inset": "2.5em" }),
    block("list-unordered", { "enumeration-format": '"-"', "text-inset": "2em" }),
    block("paragraph-figure", { "text-alignment": "center" }),
    block("paragraph-divider", { visibility: "hidden", "page-break": "none" }),
    "$cool-blue = " + s.blue,
    block("block-code", { "font-family": '"Menlo"', "font-color": s.cc, "font-size": Math.max(8, s.size - 1) + "pt" }),
    block("block-code paragraph", { "first-line-indent": "0em", "text-alignment": "left", hyphenation: "no" }),
    block("inline-code", { "font-family": '"Menlo"', "font-color": s.cc, "font-weight": "normal", "font-slant": "normal" }),
    block("inline-strong", { ...(s.sc !== defaults.tc && { "font-color": s.sc }), "font-weight": "bold" }),
    ...["inline-emphasis", "inline-citation"].map(selector => block(selector, {
      "font-color": s.ec === defaults.tc ? s.tc : s.ec, ...(s.em === "bold" ? { "font-weight": "bold" } : { "font-slant": s.em }),
    })),
    block("inline-link", linkStyle),
    block("block-quote inline-link", linkStyle),
    ...["block-comment", "block-raw", "inline-comment", "inline-delete", "inline-raw", "ulysses-tag", "inline-link ulysses-tag", "list-all ulysses-tag"]
      .map(selector => block(selector, { visibility: "hidden" })),
  ];
  return lines.join("\n\n") + "\n";
}
