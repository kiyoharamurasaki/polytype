import { headingLevels, paperSizes, restoreSettings } from "../settings.js";

const metadataText = value => String(value ?? "").replace(/[\r\n\u2028\u2029]/gu, " ").trim();
const block = (selector, properties) => selector + " {\n" +
  Object.entries(properties).map(([name, value]) => "  " + name + ": " + value).join("\n") + "\n}";
const linkStyle = { "font-color": "$cool-blue", underline: "single", "underline-color": "$cool-blue" };

export function generateULSS(input, { name = "", author = "" } = {}) {
  const s = restoreSettings(input);
  const lines = [
    "// @name " + (metadataText(name) || "Polytype"),
    ...(metadataText(author) ? ["// @author " + metadataText(author)] : []),
    "// @generator Polytype 0.1",
    ...["paper", "unit", "binding", "weight"].map(key => "// @polytype-" + key + " " + s[key]),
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
    block("area-header", { content: "none" }),
    block("area-footer", { content: "page-number", "bottom-spacing": s.pnb + "mm", "text-alignment": s.pna }),
    block("area-footnotes", {
      "font-size": s.fn + "pt", "line-height": s.fnlh + "pt", "top-spacing": s.fnt + "mm",
      "divider-length": s.dl + "mm", "divider-width": s.dw + "pt", "divider-position": s.dp, "divider-spacing": s.ds + "pt",
    }),
    block("block-all", { "margin-top": "12pt", "margin-bottom": "12pt", "margin-left": "3em", "margin-right": "3em" }),
    block("block-quote", {
      "font-slant": s.quote, "font-color": s.qc, ...(s.qa === "left" && { "text-alignment": "left" }),
    }),
    block("block-quote paragraph", { "first-line-indent": "0em" }),
    block("list-all paragraph", { "first-line-indent": "0em" }),
    block("list-all", { "margin-left": "3em", "margin-top": "12pt" }),
    block("list-ordered", { "enumeration-format": '"%d."', "text-inset": "2.5em" }),
    block("list-unordered", { "enumeration-format": '"-"', "text-inset": "2em" }),
    block("paragraph-figure", { "text-alignment": "center" }),
    block("paragraph-divider", { visibility: "hidden", "page-break": "none" }),
    "$cool-blue = " + s.blue,
    block("block-code", { "font-family": '"Menlo"', "font-color": "$cool-blue", "font-size": Math.max(8, s.size - 1) + "pt" }),
    block("block-code paragraph", { "first-line-indent": "0em", "text-alignment": "left", hyphenation: "no" }),
    block("inline-code", { "font-family": '"Menlo"', "font-color": "$cool-blue", "font-weight": "normal", "font-slant": "normal" }),
    block("inline-strong", { "font-weight": "bold" }),
    ...["inline-emphasis", "inline-citation"].map(selector => block(selector, {
      "font-color": s.ec, ...(s.em === "bold" ? { "font-weight": "bold" } : { "font-slant": s.em }),
    })),
    block("inline-link", linkStyle),
    block("block-quote inline-link", linkStyle),
    ...["block-comment", "block-raw", "inline-comment", "inline-delete", "inline-raw", "ulysses-tag", "inline-link ulysses-tag", "list-all ulysses-tag"]
      .map(selector => block(selector, { visibility: "hidden" })),
  ];
  return lines.join("\n\n") + "\n";
}
