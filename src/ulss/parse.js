import { defaults, headingLevels, paperSizes, restoreSettings, settingValue } from "../settings.js";

const units = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: 25.4 / 96 };

function numeric(raw, target, size) {
  const match = /^(-?(?:\d+(?:\.\d*)?|\.\d+))\s*(mm|cm|in|pt|px|em|%)?$/iu.exec(raw ?? "");
  if (!match) return undefined;
  const value = Number(match[1]);
  const unit = match[2]?.toLowerCase() ?? target;
  if (unit === target) return value;
  const mm = unit === "em" ? value * size * units.pt :
    unit === "%" ? value / 100 * size * units.pt : value * units[unit];
  const converted = target === "em" ? mm / (size * units.pt) :
    target === "%" ? 100 * mm / (size * units.pt) : mm / units[target];
  return Number.isFinite(converted) ? Number(converted.toFixed(6)) : undefined;
}

export const propertyMap = {
  "document-settings": { mt: ["page-inset-top", "mm"], mb: ["page-inset-bottom", "mm"], mi: ["page-inset-inner", "mm"], mo: ["page-inset-outer", "mm"], ts: ["two-sided"] },
  defaults: { font: ["font-family"], size: ["font-size", "pt"], lh: ["line-height", "%"], align: ["text-alignment"], hyph: ["hyphenation"], tc: ["font-color"] },
  paragraph: { indent: ["first-line-indent", "em"] },
  "paragraph + paragraph": { pgap: ["margin-top", "pt"] },
  "heading-1": { h1b: ["margin-bottom", "pt"], h1a: ["text-alignment"] },
  "block-quote": { quote: ["font-slant"], qa: ["text-alignment"], qc: ["font-color"] },
  "inline-strong": { sc: ["font-color"] },
  "inline-emphasis": { ec: ["font-color"] },
  "inline-link": { blue: ["font-color"] },
  "inline-code": { cc: ["font-color"] },
  "area-footnotes": { fn: ["font-size", "pt"], fnlh: ["line-height", "pt"], fna: ["text-alignment"], fnt: ["top-spacing", "pt"], dl: ["divider-length", "mm"], dw: ["divider-width", "pt"], dp: ["divider-position"], ds: ["divider-spacing", "pt"] },
  "area-header": { hda: ["text-alignment"] },
  "area-footer": { pna: ["text-alignment"], pnb: ["bottom-spacing", "mm"] },
};

export function parseULSS(source, current) {
  const settings = restoreSettings(current);
  const found = new Set();
  const cleaned = source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\r\n]*/gu, match => match.startsWith("//") ? "" : match);
  const variables = new Map(Array.from(cleaned.matchAll(/^\s*\$([\w-]+)\s*=\s*([^\r\n;{}]+)/gmu), ([, key, value]) => [key, value.trim()]));
  function resolve(value) {
    const seen = new Set();
    while (value?.startsWith("$") && !seen.has(value)) {
      seen.add(value);
      value = variables.get(value.slice(1));
    }
    return value?.startsWith("$") ? undefined : value;
  }
  const blocks = new Map();
  for (const [, selector, body] of cleaned.matchAll(/^[ \t]*([\w-]+(?:[ \t]+(?:\+[ \t]*)?[\w-]+)*(?:[ \t]*:[ \t]*(?:first|left|right)-page)?)(?:[ \t]*:[ \t]*@[\w-]+)?[ \t]*\{([^{}]*)\}/gmu)) {
    const key = selector.replace(/\s+/gu, " ").replace(/ *: */u, ":");
    const properties = blocks.get(key) ?? new Map();
    for (const [, name, value] of body.matchAll(/(?:^|[;\r\n])\s*([\w-]+)\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^;\r\n]+)/gu)) {
      properties.set(name, value.trim());
    }
    blocks.set(key, properties);
  }
  const raw = (selector, property) => resolve(blocks.get(selector)?.get(property));
  function set(key, value) {
    if (value === undefined) return;
    const normalized = settingValue(key, value, null);
    if (normalized === null) return;
    settings[key] = normalized;
    found.add(key);
  }
  // Bold words have the colour of the text unless the stylesheet says otherwise.
  settings.sc = defaults.sc;
  for (const [selector, keys] of Object.entries(propertyMap)) {
    for (const [key, [property, unit]] of Object.entries(keys)) {
      let value = raw(selector, property);
      if (key === "h1a") value ??= raw("heading-all", property);
      if (key === "blue") value ??= resolve(variables.get("cool-blue"));
      if (key === "cc") value ??= raw("block-code", property);
      if (key === "qa" && value === "auto") value = "inherit";
      if (key === "font" && value) {
        if (value.startsWith('"')) {
          try { value = JSON.parse(value); } catch { value = undefined; }
        } else value = value.replace(/^'|'$/gu, "");
      }
      if (["fna", "qa"].includes(key) && value === "auto") value = "inherit";
      set(key, unit ? numeric(value, unit, key === "fnlh" ? settings.fn : settings.size) : value);
    }
  }
  // Code has the colour of the text unless the stylesheet says otherwise.
  if (!found.has("cc")) settings.cc = settings.tc;
  for (const level of headingLevels) {
    const selector = "heading-" + level;
    set("h" + level, numeric(raw(selector, "font-size"), "pt", settings.size));
    set("h" + level + "t", numeric(raw(selector, "margin-top"), "pt", settings.size));
    set("hc" + level, raw(selector, "font-color") ?? raw("heading-all", "font-color"));
  }
  const headerVariants = ["area-header:first-page", "area-header:left-page", "area-header:right-page"];
  if (!found.has("hda")) {
    const values = new Set(headerVariants.map(selector => raw(selector, "text-alignment")).filter(Boolean));
    if (values.size === 1) set("hda", values.values().next().value);
  }
  const headerContent = ["area-header", ...headerVariants].map(selector => raw(selector, "content")).filter(Boolean);
  if (headerContent.length) {
    const chapter = headerContent.some(value => /%heading-1\b/u.test(value) ||
      (value === "heading" && raw("document-settings", "section-break") === "heading-1"));
    set("hd", chapter ? "chapter" : "none");
  }
  const emphasis = raw("inline-emphasis", "font-weight") === "bold" ? "bold" : raw("inline-emphasis", "font-slant");
  set("em", emphasis);
  if (blocks.has("block-quote") && !raw("block-quote", "text-alignment")) set("qa", "inherit");
  if (blocks.has("area-footnotes") && !raw("area-footnotes", "text-alignment")) set("fna", "inherit");
  const weight = raw("defaults", "font-weight");
  if (weight) set("weight", weight === "bold" ? "700" : weight === "normal" ? "400" : undefined);
  const width = numeric(raw("document-settings", "page-width"), "mm", settings.size);
  const height = numeric(raw("document-settings", "page-height"), "mm", settings.size);
  if (width === paperSizes.Kindle[0] && height === paperSizes.Kindle[1]) set("paper", "Kindle");
  for (const [, key, value] of source.matchAll(/^\/\/\s*@polytype-(paper|unit|binding|weight)[ \t]+([^\r\n]+)$/gmu)) {
    set(key, value.trim());
  }
  const latinFont = /^\/\/[ \t]*@polytype-latin-font[ \t]+([^\r\n]+)/mu.exec(source)?.[1]?.trim();
  set("latinFont", latinFont);
  set("mathGap", /^\/\/[ \t]*@polytype-math-gap[ \t]+([^\r\n]+)/mu.exec(source)?.[1].trim());
  const name = /^\/\/[ \t]*@name[ \t]+([^\r\n]+)/mu.exec(source)?.[1]?.trim();
  const author = /^\/\/[ \t]*@author[ \t]+([^\r\n]+)/mu.exec(source)?.[1]?.trim();
  const valid = found.size > 0 || /^[ \t]*[@\w][^{}\r\n]*\{[^{}]*\b[\w-]+[ \t]*:[ \t]*\S[^{}]*\}/mu.test(cleaned);
  return { settings, count: found.size, name, author, valid };
}
