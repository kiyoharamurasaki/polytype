import { countBreaksInParagraphs, detectManuscriptMode, normalizeManuscript, parseMarkdown } from "./markdown.js";
import { manuscriptMetadata } from "./markdown/rules.js";
import { defaults, fonts, groups, headingColors, headingLevels, kindleLayout, languageFonts, localPreset, paperSizes, paperUnit, presets, restoreSettings, settingValue } from "./settings.js";
import { interfaceLanguage, quantities, translate } from "./strings.js";
import { clearImages, deleteImages, loadSession, readImages, readManuscriptHandle, saveSession, writeImages, writeManuscriptHandle } from "./storage.js";
import { generateULSS } from "./ulss/generate.js";
import { parseULSS } from "./ulss/parse.js";
import { readStylePackage, readTextPack } from "./ulss/package.js";
import { createWorkbench } from "./preview/workbench.js";
import { coverInformation } from "./preview/cover.js";
import { printPages, printSelection } from "./print/index.js";
import { loadPlurality } from "./plurality.js";
import { createColorPicker } from "./color-picker.js";
import { flexoki } from "./flexoki.js";
import { mountHeaderPreferences } from "./header-preferences.js";
import { createStyleLibrary } from "./style-library.js";
import { imagesFor, manuscriptsIn, readEntry, writtenByUlysses } from "./manuscript-folder.js";
import { showPublicLinks } from "./public-links.js";
import { createWelcome } from "./welcome.js";
import { createProblemReport } from "./problem-report.js";

const $ = id => document.getElementById(id);
const mobile = matchMedia("(max-width: 767px)");
const japanesePreface = "plurality-preface-ja.md";
// The same three colours everywhere, except for the text itself. The + button opens the rest.
const inks = { black: defaults.tc, blue: flexoki("blue", 600), purple: flexoki("purple", 600) };
const swatches = Object.fromEntries(["tc", "sc", "qc", "blue", "cc", ...headingColors].map(key => [key, key === "tc" ? ["black"] : Object.keys(inks)]));
const groupSymbols = { headings: ["#"], emphasis: ["**"], quoteGroup: [">"], maths: ["$$"] };
const alignmentChoices = new Set(["align", "h1a", "qa", "fna", "dp", "hda", "pna"]);
// Bold and italic are buttons that switch on and off. With neither, the text is plain.
const letterFields = new Set(["em", "quote"]);
// Quotes and notes start with the alignment of the text. The panel shows which one that is.
const followsBody = new Set(["qa", "fna"]);
const paperChoices = { binding: "holes", cover: "cover", toc: "contents" };
const bookOptionField = key => ({ key, label: key, type: "bookOption", options: { yes: "includeOnPaper", no: "omitFromPaper" } });
// How the manuscript is read. It belongs to the manuscript, not to the style.
const lineBreakField = { key: "lineBreaks", label: "lineBreaks", type: "choice", options: { ulysses: "breakParagraph", markdown: "breakJoin" } };
const segmentedChoices = new Set([...alignmentChoices, "lineBreaks", "unit", "ts", "binding", "hyph", "em", "quote", "cover", "toc"]);
const previous = loadSession();
const savedManuscript = previous.manuscript;
const state = {
  language: interfaceLanguage(previous.language),
  theme: previous.theme === "light" ? "light" : "dark",
  settings: previous.settings ? restoreSettings(previous.settings) : { ...presets.binder.settings },
  kindlePrevious: previous.settings?.paper === "Kindle" && previous.kindlePrevious
    ? paperLayout(restoreSettings(previous.kindlePrevious)) : null,
  template: Object.hasOwn(presets, previous.template) ? previous.template : "binder",
  styleName: typeof previous.styleName === "string" ? previous.styleName : "",
  styleId: typeof previous.styleId === "string" ? previous.styleId : "",
  styleBaseline: previous.styleName ? restoreSettings(previous.styleBaseline ?? previous.settings) : null,
  importedStyle: typeof previous.importedStyle?.source === "string" && previous.importedStyle.baseline
    ? previous.importedStyle : null,
  manuscript: typeof savedManuscript?.source === "string" && !savedManuscript.book && savedManuscript.sample !== "check"
    ? { ...savedManuscript, cover: savedManuscript.cover === true, toc: savedManuscript.toc === true } : null,
  guides: previous.guides !== false,
  side: previous.side !== false,
  welcomePlayed: previous.welcomePlayed === true,
  expandedDetails: Object.fromEntries(groups.filter(([, , extra]) => extra)
    .map(([key]) => [key, previous.expandedDetails?.[key] === true])),
};

let manuscriptHandle;
let automaticReload = false;
let refreshingFile = false;
let manuscriptBook;
let images = new Map();
let parsed;
let active = false;
let frame = 0;
let busyTimer;
let loadRevision = 0;
let showRevision = 0;
let filePurpose = "any";
let reopenInProgress = false;
let openPromise;
let statusTimer;
let sendingToKindle = false;
let pendingOpen;
let mobileNoticeDismissed = false;
const undoStyles = [];
const redoStyles = [];

const t = key => translate(state.language, key);
const q = () => quantities[state.language];
const bookOptions = ["cover", "toc"];
const openColorPicker = createColorPicker($("color-popover"), t);
const showHeader = mountHeaderPreferences($("header-preferences"), { changeTheme, changeLanguage });
const welcome = createWelcome($("welcome"), {
  firstVisit: !state.welcomePlayed,
  markVisited() {
    state.welcomePlayed = true;
    remember();
  },
});
const workbench = createWorkbench({
  root: $("pages"), view: $("view"), wrap: $("preview-wrap"), toc: $("toc"),
  pageButtons: $("page-buttons"), previous: $("previous-page"), next: $("next-page"),
  count: $("page-count"), zoomValue: $("zoom-value"),
  zoomModes: { width: $("zoom-fit"), full: $("zoom-real") },
}, mobile, t, (count, frontCount) => withCover(q().totalPages(count), frontCount));
const library = createStyleLibrary({
  t, language: () => state.language,
  current: () => ({ settings: state.settings, imported: state.importedStyle, layout: bookLayout(),
    language: state.manuscript?.lang ?? state.language }),
  select: applyStyle,
  renamed(style) {
    if (selectedTemplate()?.id === style.id && state.styleId) state.styleName = style.name;
    remember();
    drawTemplates();
  },
  deleted(id) {
    if (state.styleId === id || (!state.styleName && state.template === id)) {
      state.styleId = "";
      state.styleName = t("createdStyle");
      state.styleBaseline = null;
      state.importedStyle = null;
    }
    remember();
    drawTemplates();
  },
  download(style) {
    if (style.file) {
      const link = document.createElement("a");
      link.href = style.file;
      link.download = "";
      link.click();
    } else {
      downloadStyle(styleFilename(style.name), generateULSS(style.settings, style));
    }
  },
  report: message,
});

const reportProblem = createProblemReport({ t });

function message(key, error = false) {
  const box = $("status");
  clearTimeout(statusTimer);
  box.textContent = t(key);
  box.hidden = false;
  box.toggleAttribute("data-error", error);
  if (!error) statusTimer = setTimeout(() => { box.hidden = true; }, 2500);
}

function remember() {
  const saved = state.manuscript?.book ? { ...state, manuscript: { ...state.manuscript, source: "", original: "" } } : state;
  if (!saveSession(saved)) message("saveError", true);
}

function withCover(label, frontCount) {
  return frontCount ? label + " + " + t(frontCount === 2 ? "coverWithBlank" : "cover") : label;
}

/** An untouched built-in template follows the language. A changed one, or one people chose for another language, stays. */
function followLanguage() {
  const id = state.styleId || (!state.styleName ? state.template : "");
  const local = localPreset(id, state.language);
  if (id === local || !Object.hasOwn(presets, id) || !library.get(local)) return;
  const { font, weight, ...rest } = presets[id].settings;
  const previous = library.get(id);
  if (state.settings.font !== languageFonts[state.language] || previous?.settings.font !== font) return;
  if (Object.entries(rest).some(([key, value]) => state.settings[key] !== value)) return;
  if (state.manuscript && bookOptions.some(key => Boolean(state.manuscript[key]) !== (previous.layout?.[key] ?? false))) return;
  const style = library.get(local);
  if (state.manuscript) for (const key of bookOptions) state.manuscript[key] = style.layout?.[key] ?? false;
  adoptSettings({ ...style.settings });
  state.template = local;
  state.styleId = local;
  state.styleName = style.name;
  state.styleBaseline = { ...style.settings };
}

function translateUI() {
  showHeader(state.language, state.theme);
  showPublicLinks();
  welcome.localize(state.language);
  document.querySelectorAll("[data-text]").forEach(e => { e.textContent = t(e.dataset.text); });
  drawImageNotice();
  document.querySelectorAll("[data-placeholder]").forEach(e => { e.placeholder = t(e.dataset.placeholder); });
  document.querySelectorAll("[data-label]").forEach(e => {
    const label = t(e.dataset.label);
    e.setAttribute("aria-label", label);
    if (e.tagName === "BUTTON") e.title = label;
  });
  drawControls();
  drawTemplates();
  describeDocument();
  if (active) {
    workbench.navigation();
    workbench.updateContents();
  }
}

function visibleScreen() {
  const opening = pendingOpen !== undefined;
  $("workbench").hidden = !(active || opening);
  $("welcome").hidden = active || opening || !$("finished").hidden;
  welcome.setVisible(!$("welcome").hidden && !state.manuscript);
  document.querySelectorAll("[data-workspace]").forEach(e => { e.hidden = !active; });
  $("mobile-notice").hidden = mobileNoticeDismissed || !$("finished").hidden;
  $("side").hidden = !mobile.matches && !state.side;
  $("view-source").hidden = !mobile.matches;
  $("panel-toggle").setAttribute("aria-expanded", String(state.side));
  $("panel-toggle").dataset.label = state.side ? "hideSettings" : "showSettings";
  $("panel-toggle").title = t($("panel-toggle").dataset.label);
  $("panel-toggle").setAttribute("aria-label", $("panel-toggle").title);
  workbench.guides(state.guides);
  $("guides-toggle").setAttribute("aria-pressed", String(state.guides));
}

function describeDocument() {
  const source = state.manuscript;
  if (!source) return;
  $("document-filename").textContent = source.name;
  const text = manuscriptBook?.source ?? source.source;
  const facts = [q().characters([...text].length)];
  const credit = $("book-source");
  credit.hidden = !manuscriptBook;
  if (manuscriptBook) {
    credit.href = manuscriptBook.reference;
    credit.textContent = t("bookSource") + " · " + manuscriptBook.provenance;
  }
  $("reload-hint").textContent = t(automaticReload ? "automaticReload" : "manualReload");
  $("normalize-info").hidden = !source.breaks;
  $("normalize-message").textContent = q().breaks(source.breaks || 0);
  if (parsed) {
    const counts = {
      noteWord: parsed.notes.size,
      imageWord: parsed.blocks.filter(b => b.type === "figure").length,
      tableWord: parsed.blocks.filter(b => b.type === "table").length,
      mathWord: parsed.blocks.reduce((n, b) => n + (b.html.match(/class="katex"/gu)?.length ?? 0), 0),
    };
    showRelevantSettings();
    for (const [key, count] of Object.entries(counts)) if (count) facts.push(t(key) + " " + count);
  }
  $("document-info").textContent = facts.join(" · ");
}

function updatePreview(reset = false) {
  if (!state.manuscript || !active) return;
  cancelAnimationFrame(frame);
  workbench.cancel();
  const version = ++showRevision;
  for (const id of ["print-button", "kindle-button", "print-submit", "page-source", "view-source"]) $(id).disabled = true;
  if (!workbench.pages.length) $("page-ghost").hidden = false;
  busyTimer ??= setTimeout(() => {
    $("pages").setAttribute("aria-busy", "true");
    $("layout-busy").hidden = false;
  }, 120);
  if (reset) parsed = null;
  frame = requestAnimationFrame(async () => {
    try {
      const source = state.manuscript;
      if (!parsed) {
        let sourceExcerpt;
        if (source.mode === "ulysses" && source.source !== source.original && typeof source.original === "string") {
          const lines = [];
          if (normalizeManuscript(source.original, { sourceLines: lines }).text === source.source) {
            sourceExcerpt = ([start, end]) => lines.slice(start, end).join("\n");
          }
        }
        parsed = parseMarkdown(source.source, { mode: source.mode, sourceExcerpt });
        if (manuscriptBook) parsed.bundledImages = manuscriptBook.bundledImages;
        describeDocument();
      }
      const cover = source.cover && coverInformation(parsed, source.name, document);
      await workbench.render(parsed, state.settings, images, source.lang, cover, source.toc ? translate(source.lang, "toc") : "");
      if (version === showRevision && active) {
        for (const id of ["print-button", "kindle-button", "print-submit", "page-source", "view-source"]) $(id).disabled = false;
        if ($("print-dialog").open) syncPrintDialog();
        showImageAttention(workbench.missingImages);
        if ($("source-dialog").open) showPageSource();
      }
    } catch (error) {
      if (version === showRevision && active) {
        workbench.cancel();
        reportProblem(error, "renderError");
      }
    } finally {
      if (version === showRevision) finishPreview();
    }
  });
}

function finishPreview() {
  clearTimeout(busyTimer);
  busyTimer = undefined;
  $("pages").removeAttribute("aria-busy");
  $("layout-busy").hidden = true;
  $("page-ghost").hidden = true;
}

function showImageAttention(missing) {
  $("image-button").firstElementChild.hidden = missing > 0;
  $("image-button").lastElementChild.hidden = !missing;
  $("image-notice").hidden = !missing || state.manuscript?.imageNoticeDismissed === true;
  $("image-notice-text").dataset.count = missing;
  drawImageNotice();
}

function drawImageNotice() {
  const names = [...new Set([...document.querySelectorAll("#pages figure[data-missing-local-image]")].map(figure => {
    const name = figure.dataset.imagePath.split(/[?#]/u)[0].split("/").at(-1);
    try { return decodeURIComponent(name); } catch { return name; }
  }))];
  const values = { n: $("image-notice-text").dataset.count, names: names.slice(0, 3).join(t("listComma")) + (names.length > 3 ? " …" : "") };
  $("image-notice-text").textContent = t("missingImages").replace(/\{(n|names)\}/gu, (_, key) => values[key]);
}

function styleSnapshot() {
  const { settings, template, styleId, styleName, styleBaseline, importedStyle, kindlePrevious } = state;
  return { settings, template, styleId, styleName, styleBaseline, importedStyle, kindlePrevious,
    manuscriptId: state.manuscript?.id, layout: bookLayout() };
}

function bookLayout() {
  return { cover: state.manuscript?.cover === true, toc: state.manuscript?.toc === true };
}

function saveBookOption(key, value) {
  if (!state.manuscript) return;
  const before = styleSnapshot();
  state.manuscript[key] = value;
  reflectBookOptions();
  showRelevantSettings();
  recordStyleChange(before);
  drawTemplateName();
  remember();
  updatePreview();
}

function reflectBookOptions() {
  for (const [key, enabled] of Object.entries(bookLayout())) {
    $("setting-" + key).firstElementChild.setAttribute("aria-pressed", String(enabled));
  }
}

function paperLayout(settings) {
  return Object.fromEntries(Object.keys(kindleLayout).map(key => [key, settings[key]]));
}

function adoptSettings(settings) {
  if (state.settings.paper !== settings.paper) {
    state.kindlePrevious = settings.paper === "Kindle" ? paperLayout(state.settings) : null;
  }
  state.settings = settings;
}

function recordStyleChange(before) {
  const sameValues = (left, right) => left === right || (left && right &&
    Object.keys(defaults).every(key => left[key] === right[key]));
  if (before.template === state.template && before.styleId === state.styleId && before.styleName === state.styleName &&
      before.importedStyle === state.importedStyle &&
      sameValues(before.styleBaseline, state.styleBaseline) && sameValues(before.settings, state.settings) &&
      bookOptions.every(key => before.layout[key] === Boolean(state.manuscript?.[key]))) return;
  undoStyles.push(before);
  redoStyles.length = 0;
}

function saveSetting(key, value, restoreOnly = false) {
  const before = styleSnapshot();
  const settings = { ...state.settings };
  settings[key] = settingValue(key, value, settings[key]);
  if (key === "sc") settings.ec = settings.sc;
  // The three header buttons also say whether there is a header at all.
  if (key === "hda" && !restoreOnly) settings.hd = value === "none" ? "none" : "chapter";
  if (key === "paper" && settings.paper !== before.settings.paper) {
    if (settings.paper === "Kindle") Object.assign(settings, kindleLayout);
    else if (before.settings.paper === "Kindle") Object.assign(settings, state.kindlePrevious ?? paperLayout(defaults));
  }
  if (!restoreOnly && key === "paper") settings.unit = paperUnit(settings.paper);
  if (!restoreOnly && key === "font" && !fonts[settings.font]?.includes(Number(settings.weight))) {
    settings.weight = String(fonts[settings.font]?.[0] ?? 400);
  }
  adoptSettings(settings);
  recordStyleChange(before);
  if (restoreOnly || ["paper", "unit", "ts", "font"].includes(key)) drawControls();
  else showRelevantSettings(true);
  drawTemplateName();
  remember();
  updatePreview();
}

function settingLabel(field) {
  if (state.settings.ts === "no" && field.key === "mi") return t("left");
  if (state.settings.ts === "no" && field.key === "mo") return t("right");
  if (field.heading) return "#".repeat(field.heading) + " " + t(field.label);
  if (field.mark) return field.mark + " " + t(field.label);
  return t(field.label);
}

function weightOptions(font) {
  const weights = fonts[font] ?? [400, 700];
  const labels = /^Hiragino/u.test(font)
    ? { 300: "W3", 400: font === "Hiragino Sans" ? "W4" : "W3", 600: "W6" }
    : { 400: "Regular", 500: "Medium", 600: font === "YuMincho" ? "Demibold" : "SemiBold", 700: "Bold" };
  return Object.fromEntries([...new Set([...weights, Number(state.settings.weight)])].sort().map(weight => [weight, labels[weight] ?? weight]));
}

function selectOptions(field) {
  if (field.key === "font") {
    const first = languageFonts[state.language];
    const names = Object.keys(fonts).sort((a, b) => {
      const japanese = font => /Hiragino|Yu| JP$/u.test(font);
      return state.language === "ja" ? Number(japanese(b)) - Number(japanese(a)) : Number(japanese(a)) - Number(japanese(b));
    });
    const japaneseNames = { "Hiragino Mincho ProN": "ヒラギノ明朝 ProN", "Hiragino Sans": "ヒラギノ角ゴシック", YuMincho: "游明朝", YuGothic: "游ゴシック" };
    return Object.fromEntries([...new Set([first, ...names, state.settings.font])].map(name =>
      [name, state.language === "ja" ? japaneseNames[name] ?? name : name]));
  }
  return field.key === "weight" ? weightOptions(state.settings.font) : field.options;
}

function panelIcon(field, value) {
  let name;
  if (Object.hasOwn(paperChoices, field)) {
    name = "paper-" + paperChoices[field];
  } else if (alignmentChoices.has(field)) {
    const kind = field === "dp" ? "rule-" : field === "hda" ? "header-" : field === "pna" ? "footer-" : "align-";
    name = kind + (value === "justified" ? "justify" : value);
  } else if (letterFields.has(field)) name = "letter-" + value;
  if (!name) return null;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "#" + name);
  svg.append(use);
  return svg;
}

function adjustmentRow(field, value = state.settings[field.key], onChange = value => saveSetting(field.key, value)) {
  const row = document.createElement("div");
  row.className = "row";
  row.dataset.setting = field.key;
  const label = document.createElement("label");
  const id = "setting-" + field.key;
  label.htmlFor = id;
  const name = settingLabel(field);
  label.textContent = name;
  const line = document.createElement("span");
  line.className = "in";
  if (swatches[field.key]) {
    line.classList.add("swatches");
    line.setAttribute("aria-label", name);
    line.setAttribute("role", "group");
    const more = document.createElement("button");
    const show = value => {
      more.value = value;
      more.style.setProperty("--swatch", value);
      for (const chip of line.querySelectorAll(".color-swatch")) chip.setAttribute("aria-pressed", String(chip.value === value));
    };
    const pick = value => { onChange(value); show(value); };
    for (const color of swatches[field.key]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn color-swatch";
      button.dataset.color = color;
      button.value = inks[color];
      button.style.setProperty("--swatch", inks[color]);
      button.setAttribute("aria-label", t(color));
      button.title = t(color);
      button.addEventListener("click", () => pick(inks[color]));
      line.append(button);
    }
    more.id = id;
    more.type = "button";
    more.className = "btn more-colors";
    more.title = t("customColor");
    more.setAttribute("aria-label", t("customColor") + " · " + name);
    more.setAttribute("aria-haspopup", "dialog");
    more.setAttribute("aria-expanded", "false");
    more.addEventListener("click", () => openColorPicker(more, name, more.value, pick));
    line.append(more);
    show(value);
    row.append(label, line);
    return row;
  }
  if (segmentedChoices.has(field.key)) {
    line.id = id;
    line.classList.add("segmented");
    line.setAttribute("role", "group");
    line.setAttribute("aria-label", label.textContent);
    label.removeAttribute("for");
    if (Object.hasOwn(paperChoices, field.key)) {
      // One picture that is on or off. The first option is "on", the second "off".
      const [on, off] = Object.keys(field.options);
      const button = document.createElement("button");
      button.className = "btn";
      button.type = "button";
      button.dataset.value = on;
      button.title = name;
      button.setAttribute("aria-label", name);
      button.setAttribute("aria-pressed", String(value === on));
      button.append(panelIcon(field.key));
      button.addEventListener("click", () => {
        const next = button.getAttribute("aria-pressed") !== "true";
        onChange(next ? on : off);
        const current = $(id).firstElementChild;
        current.setAttribute("aria-pressed", String(next));
        if (current !== button) current.focus();
      });
      line.classList.add("single");
      line.append(button);
      row.append(label, line);
      return row;
    }
    const shown = followsBody.has(field.key) && value === "inherit" ? state.settings.align :
      field.key === "hda" && state.settings.hd === "none" ? "none" : value;
    // Pressing the chosen button again switches these off.
    const off = letterFields.has(field.key) ? "normal" : field.key === "hda" ? "none" : null;
    for (const [key, text] of Object.entries(field.options)) {
      if ((followsBody.has(field.key) && key === "inherit") || (letterFields.has(field.key) && key === "normal")) continue;
      const button = document.createElement("button");
      button.className = "btn";
      button.type = "button";
      button.dataset.value = key;
      button.title = t(text);
      button.setAttribute("aria-label", t(text));
      button.setAttribute("aria-pressed", String(shown === key));
      const icon = panelIcon(field.key, key);
      if (icon) button.append(icon);
      else button.textContent = t(text);
      button.addEventListener("click", () => {
        const chosen = off && button.getAttribute("aria-pressed") === "true" ? off : key;
        onChange(chosen);
        if (field.key === "align") for (const name of followsBody) {
          if (state.settings[name] !== "inherit") continue;
          for (const member of $("setting-" + name).children) member.setAttribute("aria-pressed", String(member.dataset.value === key));
        }
        const group = $(id);
        for (const member of group.children) member.setAttribute("aria-pressed", String(member.dataset.value === chosen));
        if (group !== line) group.querySelector('[aria-pressed="true"]').focus();
      });
      line.append(button);
    }
    row.append(label, line);
    return row;
  }
  const control = document.createElement(field.type === "select" ? "select" : "input");
  control.id = id;
  if (field.type === "select") {
    for (const [key, text] of Object.entries(selectOptions(field))) control.add(new Option(t(text), key));
  } else control.type = field.type;

  if (field.type === "number") {
    const inches = field.unit === "mm" && state.settings.unit === "in";
    const toDisplay = n => inches ? Number((n / 25.4).toFixed(2)) : Number(n.toFixed(field.step < .5 ? 2 : 1));
    control.min = toDisplay(field.min);
    control.max = toDisplay(field.max);
    control.step = inches ? .05 : field.step;
    control.value = toDisplay(value);
    control.addEventListener("change", () => {
      const number = control.valueAsNumber;
      onChange(inches ? number * 25.4 : number);
      control.value = toDisplay(state.settings[field.key]);
    });
    const unit = document.createElement("span");
    unit.className = "u";
    unit.textContent = inches ? "in" : field.key === "indent" && state.language === "ja" ? "字" : field.unit;
    const buttons = document.createElement("span");
    buttons.className = "step-buttons";
    for (const direction of mobile.matches ? [-1, 1] : [1, -1]) {
      const step = document.createElement("button");
      step.className = "btn";
      step.type = "button";
      step.dataset.stepFor = field.key;
      step.textContent = mobile.matches ? (direction > 0 ? "+" : "−") : (direction > 0 ? "⌃" : "⌄");
      step.setAttribute("aria-label", label.textContent + " · " + t(direction > 0 ? "increase" : "decrease"));
      step.addEventListener("click", () => {
        const delta = inches ? Number(control.step) * 25.4 : field.step;
        const now = state.settings[field.key];
        // A value converted from millimetres steps to the next whole number first.
        let next = now + direction * delta;
        if (!inches && field.step >= 1 && !Number.isInteger(now)) {
          next = direction > 0 ? Math.ceil(now) : Math.floor(now);
        }
        onChange(Number(next.toFixed(3)));
        control.value = toDisplay(state.settings[field.key]);
      });
      buttons.append(step);
    }
    line.append(control, unit, buttons);
  } else {
    control.value = value;
    if (field.key === "font") {
      control.classList.add("typeface-select");
      control.style.setProperty("--selected-font", JSON.stringify(value));
    }
    control.addEventListener("change", () => onChange(control.value));
    line.append(control);
  }
  row.append(label, line);
  return row;
}

function drawControls() {
  const controls = $("controls");
  for (const details of controls.querySelectorAll("details[data-group]")) {
    state.expandedDetails[details.dataset.group] = details.open;
  }
  function fieldset([key, fields, extra]) {
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    const rows = document.createElement("div");
    rows.id = "settings-group-" + key;
    rows.append(...fields.filter(field => !["ec", "hd"].includes(field.key)).map(field => adjustmentRow(field)));
    if (key === "body") rows.append(adjustmentRow(lineBreakField, state.manuscript?.mode, changeLineBreaks));
    if (extra) {
      const details = document.createElement("details");
      details.id = (key === "headings" ? "heading" : key) + "-details";
      details.className = "more-settings";
      details.dataset.group = key;
      details.open = state.expandedDetails[key];
      details.addEventListener("toggle", () => {
        if (!details.isConnected || state.expandedDetails[key] === details.open) return;
        state.expandedDetails[key] = details.open;
        remember();
      });
      const summary = document.createElement("summary");
      summary.textContent = t("headingDetails");
      details.append(summary, ...extra.map(field => adjustmentRow(field)));
      rows.append(details);
    }
    if (key === "bookbinding") {
      for (const setting of bookOptions) {
        rows.append(adjustmentRow(bookOptionField(setting), state.manuscript?.[setting] ? "yes" : "no",
          value => saveBookOption(setting, value === "yes")));
      }
    }
    for (const symbol of groupSymbols[key] ?? []) {
      const mark = document.createElement("code");
      mark.textContent = symbol;
      legend.append(mark, " ");
    }
    legend.append(t(key));
    group.append(legend, rows);
    return group;
  }
  controls.replaceChildren(...groups.map(fieldset));
  showRelevantSettings();
}

function changeLineBreaks(mode) {
  const manuscript = state.manuscript;
  if (!manuscript || manuscript.mode === mode) return;
  manuscript.modeOverride = mode;
  const revised = revisedManuscript(manuscript.original, manuscript.name, manuscript);
  Object.assign(manuscript, { mode: revised.mode, source: revised.source, breaks: revised.breaks });
  remember();
  updatePreview(true);
}

/** Ulysses files are always read the same way. For others, only ask when the answer changes the paragraphs. */
let checkedBreaks = {};
function changeableBreaks() {
  const source = state.manuscript;
  if (!source || manuscriptBook || source.fromUlysses) return 0;
  const text = source.original ?? source.source;
  if (checkedBreaks.text !== text) checkedBreaks = { text, count: countBreaksInParagraphs(text) };
  return checkedBreaks.count;
}

/** Whether the manuscript has letters or digits the Latin typeface would set. Formulas and code have typefaces of their own. */
let checkedLatin = {};
function hasLatin(html) {
  if (checkedLatin.html !== html) {
    const content = document.createElement("template");
    content.innerHTML = html;
    content.content.querySelectorAll(".katex, code, [data-footnote]").forEach(element => element.remove());
    checkedLatin = { html, latin: /[\p{Script=Latin}\p{Decimal_Number}]/u.test(content.content.textContent) };
  }
  return checkedLatin.latin;
}

/** Only offer settings for things the manuscript has, and children only while their parent is on. */
function showRelevantSettings(animate = false) {
  const { settings } = state;
  const show = (element, visible) => {
    if (animate && visible && element.hidden) {
      element.classList.add("appearing");
      element.addEventListener("animationend", () => element.classList.remove("appearing"), { once: true });
    }
    element.hidden = !visible;
  };
  const showRow = (key, visible) => show($("controls").querySelector(`[data-setting="${key}"]`), visible);
  const breaks = changeableBreaks();
  showRow("lineBreaks", breaks > 0 || state.manuscript?.modeOverride === "ulysses");
  // In a long manuscript, only a few places may change. Say how many.
  $("controls").querySelector('[data-setting="lineBreaks"] > label').textContent = t("lineBreaks") + (breaks ? t("lineBreakCount").replace("{count}", breaks) : "");
  for (const button of $("setting-lineBreaks").children) {
    button.setAttribute("aria-pressed", String(button.dataset.value === state.manuscript?.mode));
  }
  for (const key of ["dw", "dp"]) showRow(key, Number(settings.dl) > 0);
  if (state.manuscript && !parsed) return;
  const html = parsed && [...parsed.blocks, ...parsed.notes.values()].map(part => part.html).join("\n");
  const has = pattern => !parsed || pattern.test(html);
  show($("settings-group-emphasis").parentElement, has(/<(?:strong|em)[ >]/u));
  showRow("em", has(/<em[ >]/u));
  show($("settings-group-quoteGroup").parentElement, has(/<blockquote[ >]/u));
  // With only * in the manuscript, the name of the group shows that mark.
  $("settings-group-emphasis").parentElement.querySelector("legend code").textContent = has(/<strong[ >]/u) ? "**" : "*";
  show($("settings-group-links").parentElement, has(/<a[ >]/u));
  show($("settings-group-code").parentElement, has(/<code[ >]/u));
  show($("settings-group-maths").parentElement, has(/class="katex/u));
  show($("settings-group-notes").parentElement, !parsed || parsed.notes.size > 0);
  const levels = headingLevels.filter(level => has(new RegExp(`<h${level}[ >]`, "u")));
  for (const [, fields, extra = []] of groups) {
    for (const field of [...fields, ...extra]) if (field.heading) showRow(field.key, levels.includes(field.heading));
  }
  // A setting that is already on stays, so that it can be switched off.
  const latin = !parsed || hasLatin(html);
  showRow("latinFont", latin || settings.latinFont !== "inherit");
  showRow("hyph", latin);
  showRow("toc", levels.includes(1) || levels.includes(2) || state.manuscript?.toc === true);
  show($("settings-group-header").parentElement, levels.includes(1));
  show($("heading-details"), levels.some(level => level > 2));
  show($("settings-group-headings").parentElement, levels.length > 0);
}

function selectedTemplate() {
  return library.get(state.styleId || (!state.styleName ? state.template : ""));
}

function drawTemplateName() {
  const saved = selectedTemplate();
  const baseline = state.styleBaseline ?? saved?.settings;
  const changes = baseline ? groups.flatMap(([group, fields, extra = []]) => [...fields, ...extra]
    .filter(({ key }) => baseline[key] !== state.settings[key])
    .filter(({ key }) => key !== "ec" || baseline.ec !== baseline.sc || state.settings.ec !== state.settings.sc)
    .map(field => ({ group, field, previous: baseline[field.key] }))) : [];
  if (saved && state.manuscript) {
    const layout = bookLayout();
    for (const key of bookOptions) {
      const previous = saved.layout?.[key] ?? false;
      if (layout[key] !== previous) changes.push({ field: bookOptionField(key), previous });
    }
  }
  const update = Boolean(saved && changes.length);
  for (const button of document.querySelectorAll("[data-save-style]")) {
    button.hidden = button.dataset.saveStyle === "new" ? update : !update;
  }
  $("template-name").textContent = saved?.name || state.styleName || t("createdStyle");
  $("template-changes").hidden = changes.length === 0;
  if (changes.length || $("style-changes-dialog").open) drawStyleDifferences(changes);
  drawTemplatePaper($("templates").querySelector("summary .template-paper"), baseline ?? state.settings);
}

function displaySetting(field, value) {
  if (field.type === "bookOption") return t(value ? "includeOnPaper" : "omitFromPaper");
  if (field.type === "select") return t(selectOptions(field)[value] ?? value);
  if (field.type !== "number") return value;
  const inches = field.unit === "mm" && state.settings.unit === "in";
  const unit = inches ? "in" : field.key === "indent" && state.language === "ja" ? "字" : field.unit;
  const number = new Intl.NumberFormat(state.language, { maximumFractionDigits: inches ? 2 : 3 });
  return number.format(inches ? value / 25.4 : value) + (unit === "%" || unit === "字" ? "" : " ") + unit;
}

function drawStyleDifferences(changes) {
  const list = $("style-differences");
  const dialog = $("style-changes-dialog");
  const focused = [...list.querySelectorAll("button")].indexOf(document.activeElement);
  list.replaceChildren(...changes.map(({ group, field, previous }) => {
    const item = document.createElement("li");
    const label = !field.heading
      ? t(group) + " · " + settingLabel(field) : settingLabel(field);
    const bookOption = field.type === "bookOption";
    const values = displaySetting(field, previous) + " → " +
      displaySetting(field, bookOption ? state.manuscript[field.key] : state.settings[field.key]);
    const reset = document.createElement("button");
    reset.className = "btn";
    reset.type = "button";
    reset.textContent = t("undo");
    reset.setAttribute("aria-label", label + " · " + t("undo"));
    reset.addEventListener("click", () => bookOption ? saveBookOption(field.key, previous) : saveSetting(field.key, previous, true));
    item.append(label + " " + values + " ", reset);
    return item;
  }));
  if (dialog.open && !changes.length) {
    dialog.close();
    $("templates").querySelector("summary").focus();
  } else if (focused >= 0) list.querySelectorAll("button")[Math.min(focused, changes.length - 1)]?.focus();
}

function drawTemplatePaper(paper, settings) {
  paper.toggleAttribute("data-binder", settings.binding === "file" || (settings.ts === "yes" && settings.mi > settings.mo));
  const [width, height] = paperSizes[settings.paper];
  for (const [key, value] of Object.entries({
    "paper-ratio": width / height,
    "margin-top": 100 * settings.mt / height + "%",
    "margin-bottom": 100 * settings.mb / height + "%",
    "margin-inner": 100 * settings.mi / width + "%",
    "margin-outer": 100 * settings.mo / width + "%",
  })) paper.style.setProperty("--" + key, value);
}

function drawTemplates() {
  drawTemplateName();
  const toButton = style => {
    const button = document.createElement("button");
    button.className = "btn preset";
    button.type = "button";
    const paper = document.createElement("span");
    paper.className = "template-paper";
    paper.setAttribute("aria-hidden", "true");
    drawTemplatePaper(paper, style.settings);
    const selected = selectedTemplate()?.id;
    button.dataset.styleId = style.id;
    button.toggleAttribute("data-built-in", Object.hasOwn(presets, style.id));
    button.setAttribute("aria-pressed", String(style.id === selected));
    const description = document.createElement("small");
    description.textContent = style.paper;
    button.append(paper, style.name, description);
    button.addEventListener("click", () => library.use(style));
    return button;
  };
  const selectedId = selectedTemplate()?.id;
  const shown = library.templates().filter(style => !Object.hasOwn(presets, style.id) || style.id === selectedId ||
    style.id === localPreset(style.id, state.language));
  $("presets").replaceChildren(...shown.map(style => {
    const item = document.createElement("div");
    item.className = "personal-preset";
    item.dataset.styleId = style.id;
    const pin = document.createElement("button");
    pin.className = "btn style-pin";
    pin.type = "button";
    pin.dataset.styleId = style.id;
    pin.setAttribute("aria-pressed", String(style.pinned === true));
    pin.setAttribute("aria-label", t("pinStyle") + " · " + style.name);
    pin.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/></svg>';
    pin.addEventListener("click", () => {
      const tops = new Map([...$("presets").children].map(row => [row.dataset.styleId, row.getBoundingClientRect().top]));
      if (!library.togglePin(style.id)) return;
      drawTemplates();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) for (const row of $("presets").children) {
        const distance = tops.get(row.dataset.styleId) - row.getBoundingClientRect().top;
        if (distance) row.animate([{ transform: `translateY(${distance}px)` }, { transform: "none" }],
          { duration: 260, easing: "cubic-bezier(.2, .7, .2, 1)" });
      }
      $("presets").querySelector('.style-pin[data-style-id="' + CSS.escape(style.id) + '"]')?.focus();
    });
    const remove = document.createElement("button");
    remove.className = "btn style-delete";
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", t("deleteStyle") + " · " + style.name);
    remove.addEventListener("click", () => library.remove(style));
    const rename = document.createElement("button");
    rename.className = "btn style-rename";
    rename.type = "button";
    rename.textContent = "✎";
    rename.title = t("renameStyle") + " · " + style.name;
    rename.setAttribute("aria-label", rename.title);
    rename.addEventListener("click", () => library.rename(style));
    item.append(toButton(style), rename, pin, remove);
    return item;
  }));
}

function applyStyle(style) {
  const before = styleSnapshot();
  adoptSettings({ ...style.settings });
  const builtIn = Object.hasOwn(presets, style.id);
  state.template = builtIn ? style.id : "binder";
  state.styleId = style.id;
  state.styleName = style.name;
  state.styleBaseline = { ...style.settings };
  state.importedStyle = style.imported ?? null;
  if (style.layout && state.manuscript) Object.assign(state.manuscript, style.layout);
  recordStyleChange(before);
  $("templates").open = false;
  drawControls();
  drawTemplates();
  remember();
  updatePreview();
}

function manuscriptFrom(text, name, { mode, lang, sample, fromUlysses = false, id = crypto.randomUUID() } = {}) {
  const original = text.replace(/^\uFEFF/u, "");
  if (fromUlysses) mode = "ulysses";
  mode ??= detectManuscriptMode(original);
  const fixed = mode === "ulysses" ? normalizeManuscript(original) : { text: original, softBreaks: 0 };
  return {
    id, source: fixed.text, original, mode, fromUlysses,
    lang: lang ?? manuscriptMetadata(original)?.metadata.lang ?? (/[ぁ-んァ-ン]/u.test(text) ? "ja" : state.language),
    name, sample, opened: Date.now(), breaks: fixed.softBreaks,
  };
}

function revisedManuscript(text, name, prior, fromUlysses = prior.fromUlysses) {
  const source = manuscriptFrom(text, name, { id: prior.id, mode: prior.modeOverride, lang: prior.lang, fromUlysses });
  return { ...source, modeOverride: prior.modeOverride, cover: prior.cover, toc: prior.toc, imageNoticeDismissed: prior.imageNoticeDismissed };
}

function setManuscript(source, handle, keepImages = false, book, initialImages = new Map()) {
  const old = state.manuscript?.id;
  if (!keepImages) {
    images = initialImages;
    if (old && old !== source.id) void deleteImages(old);
  }
  manuscriptHandle = handle;
  automaticReload = Boolean(handle);
  if (handle) void writeManuscriptHandle(source.id, handle);
  manuscriptBook = book;
  state.manuscript = source;
  const layout = selectedTemplate()?.layout;
  if (layout) for (const key of bookOptions) source[key] ??= layout[key];
  showImageAttention(0);
  reflectBookOptions();
  drawTemplateName();
  parsed = null;
  active = true;
  $("finished").hidden = true;
  $("srcpane").hidePopover();
  visibleScreen();
  remember();
  updatePreview(true);
}

async function sampleText(file) {
  const response = await fetch(new URL("../samples/" + file, import.meta.url));
  if (!response.ok) throw new Error("Sample unavailable");
  return response.text();
}

async function restorePreface(manuscript) {
  if (manuscript.name !== japanesePreface || manuscript.source !== manuscript.original) return manuscript;
  const opening = /^(#[^\n]*\n)(> [^\n]*\n)/u.exec(manuscript.source);
  if (!opening) return manuscript;

  const original = await sampleText(japanesePreface);
  // The previous bundled copy stripped blank lines and moved the footnote to the end.
  const lines = original.split("\n").map(line => line.trimEnd()).filter(Boolean);
  const footnote = lines.findIndex(line => line.startsWith("[^VDem]: "));
  if (footnote < 0) return manuscript;
  const [definition] = lines.splice(footnote, 1);
  const legacy = lines.join("\n") + "\n\n" + definition + "\n";
  if (opening[1] + manuscript.original.slice(opening[0].length) !== legacy) return manuscript;
  // An earlier draft included an opening quotation. Keep any copy already in the user's browser.
  const restored = opening[1] + "\n" + opening[2] + original.slice(opening[1].length);
  return { ...manuscript, original: restored, source: restored };
}

async function checkSample(language, fixedLanguage = false) {
  const name = language === "ja" ? "check.md" : "check." + language + ".md";
  return { ...manuscriptFrom(await sampleText(name), name, { mode: "ulysses", lang: language, sample: "check" }), fixedLanguage };
}

/** Samples can be left without asking; the user's own manuscript can't. */
function confirmReplace(name) {
  const old = state.manuscript;
  if (!active || !old || manuscriptBook || old.sample || old.name === name) return true;
  const values = { old: old.name, new: name };
  $("replace-names").textContent = t("replaceNames").replace(/\{(old|new)\}/gu, (_, key) => values[key]);
  openDialog("replace-dialog");
  return new Promise(resolve => {
    const dialog = $("replace-dialog");
    const confirm = () => dialog.close("replace");
    dialog.returnValue = "";
    $("replace-confirm").addEventListener("click", confirm);
    dialog.addEventListener("close", () => {
      $("replace-confirm").removeEventListener("click", confirm);
      resolve(dialog.returnValue === "replace");
    }, { once: true });
  });
}

async function acceptText(text, name, { purpose = "any", handle, reload = false, version, files = [], fromUlysses = false } = {}) {
  if (version !== loadRevision) return;
  if (!text.trim()) { message("noText", true); return; }
  const looksLikeStyle = !/^\s*[#>`~]/u.test(text) &&
    /^\s*(?:(?:\/\/[^\r\n]*|\$[^=\r\n]+=[^\r\n]*)\s*)*(?:document-settings|defaults|heading-all|heading-[1-6]|paragraph|area-footnotes)[ \t]*\{/u.test(text);
  if (purpose === "style" || /\.ulss$/iu.test(name) || (purpose === "any" && looksLikeStyle)) {
    const imported = parseULSS(text, state.settings);
    if (!imported.valid) { message("styleError", true); return; }
    let documentToOpen = null;
    if (!state.manuscript) {
      const language = state.language;
      documentToOpen = await checkSample(language);
      if (language !== state.language && version === loadRevision) documentToOpen = await checkSample(state.language);
    }
    if (version !== loadRevision) return;
    const before = styleSnapshot();
    adoptSettings(imported.settings);
    state.styleId = "";
    state.styleBaseline = { ...imported.settings };
    state.importedStyle = { source: text, baseline: imported.settings, author: imported.author };
    state.styleName = imported.name || name?.replace(/\.ulss$/iu, "") || t("createdStyle");
    recordStyleChange(before);
    drawControls();
    drawTemplateName();
    if (documentToOpen) setManuscript(documentToOpen);
    else if (state.manuscript && !active) setManuscript(state.manuscript, manuscriptHandle, true, manuscriptBook);
    else { remember(); updatePreview(); }
    return;
  }
  if (reload && !await confirmReplace(name)) return;
  if (version !== loadRevision) return;
  const prior = reload && state.manuscript?.name === name ? state.manuscript : null;
  const documentValue = prior ? revisedManuscript(text, name, prior, fromUlysses) : manuscriptFrom(text, name, { fromUlysses });
  const found = files.length ? await readFolderImages(files, documentValue) : [];
  if (version !== loadRevision) return;
  setManuscript(documentValue, handle, !!prior);
  addImages(found);
}

function beginOpen() {
  const version = ++loadRevision;
  if (!active) {
    pendingOpen = version;
    $("page-ghost").hidden = false;
    visibleScreen();
  }
  return version;
}

function finishOpen(version) {
  if (pendingOpen !== version) return;
  pendingOpen = undefined;
  if (!active) $("page-ghost").hidden = true;
  visibleScreen();
}

async function acceptFile(file, purpose, handle, reload = false) {
  if (/\.ulyz$/iu.test(file.name)) { message("ulyzError", true); return; }
  const version = beginOpen();
  if (/\.textpack$/iu.test(file.name)) {
    try {
      const { text, files } = await readTextPack(file);
      await acceptText(text, file.name, { purpose: "manuscript", reload, version, files, fromUlysses: await writtenByUlysses(files) });
    } catch {
      if (version === loadRevision) message("documentError", true);
    } finally { finishOpen(version); }
    return;
  }
  const isPackage = /\.ulstyle$/iu.test(file.name);
  try {
    const text = isPackage ? await readStylePackage(file) : await file.text();
    const name = isPackage ? file.name.replace(/\.ulstyle$/iu, ".ulss") : file.name;
    await acceptText(text, name, { purpose, handle, reload, version });
  } catch {
    if (version === loadRevision) message(isPackage ? "badPackage" : "documentError", true);
  } finally { finishOpen(version); }
}

async function pick(purpose, reopen = false) {
  if (openPromise) return;
  const styleExtensions = [".ulss", ".ulstyle"];
  const textExtensions = [".md", ".markdown", ".txt", ".textpack"];
  const extension = purpose === "style" ? styleExtensions : purpose === "manuscript" ? textExtensions : [...textExtensions, ...styleExtensions];
  if (window.showOpenFilePicker) {
    try {
      openPromise = window.showOpenFilePicker({ ...(reopen && manuscriptHandle && { startIn: manuscriptHandle }), types: [{ accept: { "text/plain": extension } }] });
      const [handle] = await openPromise;
      await acceptFile(await handle.getFile(), purpose, handle, reopen);
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    } finally {
      openPromise = undefined;
    }
  }
  filePurpose = purpose;
  reopenInProgress = reopen;
  $("file-input").accept = extension.join(",");
  $("file-input").click();
}

async function persistImages(id, files) {
  const saved = await writeImages(id, files);
  if (!saved && id === state.manuscript?.id && active) message("saveError", true);
}

function addImages(files) {
  const id = state.manuscript?.id;
  if (!active || !id || !files.length) return;
  const updated = new Map(images);
  for (const [path, file] of files) updated.set(path.normalize("NFC"), file);
  images = updated;
  updatePreview();
  void persistImages(id, updated);
}

/** Add chosen image files, or say that none of their names are in the manuscript. */
function addImageFiles(files) {
  if (!active || !files.length) return;
  const found = imagesFor(files.map(file => ({ path: file.name, file })), state.manuscript.original ?? state.manuscript.source);
  if (found.length) addImages(found.map(({ path, file }) => [path, file]));
  else message("noImages", true);
}

function readFolderImages(files, draft, manuscriptPath) {
  return Promise.all(imagesFor(files, draft.original ?? draft.source, manuscriptPath)
    .map(async ({ path, readFile }) => [path.normalize("NFC"), await readFile()]));
}

/** Open a folder as one document, or supply images for the document already open. */
async function acceptFolder(entries) {
  const source = active ? state.manuscript : null;
  const version = source ? loadRevision : beginOpen();
  const current = () => version === loadRevision && (!source || active && source.id === state.manuscript?.id);
  try {
    const files = [];
    for (const entry of entries) await readEntry(entry, files);
    if (!current()) return;
    if (source) {
      const found = await readFolderImages(files, source);
      if (!current()) return;
      if (found.length) { addImages(found); return; }
      // None of the images belong to the open manuscript: this may be the folder of another one.
      if (manuscriptsIn(files).length !== 1) { message("noImages", true); return; }
    }
    const manuscripts = manuscriptsIn(files);
    if (manuscripts.length !== 1) {
      message(manuscripts.length ? "manyManuscripts" : "noManuscript", true);
      return;
    }
    const [manuscript] = manuscripts;
    const file = await manuscript.readFile();
    const text = await file.text();
    if (!current()) return;
    if (!text.trim()) { message("noText", true); return; }
    // A TextBundle always calls its manuscript text.md, so its own name says more.
    const bundle = /([^/]+)\.textbundle\/[^/]+$/iu.exec(manuscript.path);
    const fromUlysses = Boolean(bundle) && await writtenByUlysses(files, manuscript.path.slice(0, manuscript.path.lastIndexOf("/") + 1));
    const draft = manuscriptFrom(text, bundle ? bundle[1] + ".md" : file.name, { fromUlysses });
    const initialImages = new Map(await readFolderImages(files, draft, manuscript.path));
    if (!current()) return;
    setManuscript(draft, undefined, false, undefined, initialImages);
    if (initialImages.size) void persistImages(draft.id, initialImages);
  } catch {
    if (current()) message("folderError", true);
  } finally {
    if (!source) finishOpen(version);
  }
}

async function refreshLocalFile() {
  const handle = manuscriptHandle;
  const source = state.manuscript;
  if (!active || !handle || refreshingFile || openPromise || document.visibilityState !== "visible") return;
  const version = loadRevision;
  const current = () => active && state.manuscript === source && version === loadRevision && !openPromise;
  refreshingFile = true;
  try {
    if (handle.queryPermission && await handle.queryPermission({ mode: "read" }) !== "granted") throw new Error("Read permission unavailable");
    const file = await handle.getFile();
    const text = await file.text();
    if (!current()) return;
    automaticReload = true;
    if (text.replace(/^\uFEFF/u, "") === source.original) {
      describeDocument();
      return;
    }
    state.manuscript = revisedManuscript(text, file.name, source);
    remember();
    updatePreview(true);
    message("documentUpdated");
  } catch {
    if (current()) {
      automaticReload = false;
      describeDocument();
    }
  } finally {
    refreshingFile = false;
  }
}

function closeDocument() {
  ++showRevision;
  ++loadRevision;
  pendingOpen = undefined;
  cancelAnimationFrame(frame);
  finishPreview();
  active = false;
  $("image-notice").hidden = true;
  if ($("source-dialog").open) $("source-dialog").close();
  $("srcpane").hidePopover();
  $("export-menu").hidePopover();
  workbench.clear();
  visibleScreen();
}

function openDialog(id) {
  $("srcpane").hidePopover();
  $("export-menu").hidePopover();
  const dialog = $(id);
  if (!dialog.open) dialog.showModal();
}

function downloadStyle(name, content) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportFilename() {
  return styleFilename($("style-name").value);
}

function styleFilename(value) {
  const name = value.trim().replace(/[<>:"/\\|?*\u0000-\u001F]/gu, "_").replace(/[. ]+$/u, "");
  return (name || "style").replace(/\.ulss$/iu, "") + ".ulss";
}

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    $("srcpane").hidePopover();
    void pick(button.dataset.open);
  });
});
$("file-input").addEventListener("change", event => {
  const [file] = event.target.files;
  if (file) void acceptFile(file, filePurpose, undefined, reopenInProgress);
  reopenInProgress = false;
  event.target.value = "";
});
$("reopen").addEventListener("click", () => {
  $("srcpane").hidePopover();
  void pick("manuscript", true);
});
window.addEventListener("focus", refreshLocalFile);
document.addEventListener("visibilitychange", refreshLocalFile);
for (const id of ["image-button", "image-notice-files"]) $(id).addEventListener("click", () => {
  $("srcpane").hidePopover();
  $("image-input").click();
});
$("image-notice-close").addEventListener("click", () => {
  if (!state.manuscript) return;
  state.manuscript.imageNoticeDismissed = true;
  $("image-notice").hidden = true;
  remember();
});
$("image-input").addEventListener("change", event => {
  addImageFiles([...event.target.files]);
  event.target.value = "";
});
$("controls").addEventListener("submit", event => event.preventDefault());

document.addEventListener("dragover", event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  document.body.dataset.dragging = "";
});
document.addEventListener("dragleave", event => {
  if (!event.relatedTarget) delete document.body.dataset.dragging;
});
document.addEventListener("drop", async event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  delete document.body.dataset.dragging;
  const files = [...event.dataTransfer.files];
  const entries = [...event.dataTransfer.items].map(item => item.webkitGetAsEntry?.()).filter(Boolean);
  if (entries.some(entry => entry.isDirectory)) {
    await acceptFolder(entries);
    return;
  }
  const documentFile = files.find(file => /\.(?:md|markdown|txt|textpack|ulyz|ulss|ulstyle)$/iu.test(file.name));
  if (documentFile) await acceptFile(documentFile, "any");
  const photos = files.filter(file => file.type.startsWith("image/"));
  if (photos.length) addImageFiles(photos);
});
document.querySelectorAll("[data-sample]").forEach(button => {
  button.addEventListener("click", async () => {
    const version = beginOpen();
    const lang = button.dataset.sample;
    message("loading");
    try {
      const book = await loadPlurality(lang);
      if (version === loadRevision) {
        const source = manuscriptFrom(book.source, "Plurality");
        setManuscript({ ...source, book: lang }, undefined, false, book);
      }
    } catch { if (version === loadRevision) message("documentError", true); }
    finally { finishOpen(version); }
  });
});

document.querySelectorAll("[data-check-sample]").forEach(button => {
  button.addEventListener("click", async () => {
    if ($("library-dialog").open) $("library-dialog").close();
    if (!await confirmReplace(button.textContent + " · " + t("checkManuscript"))) return;
    const version = beginOpen();
    try {
      const source = await checkSample(button.dataset.checkSample, true);
      if (version === loadRevision) setManuscript(source);
    } catch { if (version === loadRevision) message("documentError", true); }
    finally { finishOpen(version); }
  });
});

function sourcePageLabel(sheet, total) {
  if (sheet.dataset.front === "cover") return t("cover");
  if (sheet.dataset.front === "blank") return t("coverBack");
  return q().pageOf(sheet.dataset.pageNumber, total);
}

function showPageSource(step = 0, from = workbench.currentSheet()) {
  const sheets = [...workbench.frontSheets, ...workbench.pages];
  const index = sheets.indexOf(from) + step;
  const sheet = sheets[index];
  if (!sheet) return;
  if (step) workbench.showSheet(sheet);
  $("source-page-number").value = sourcePageLabel(sheet, workbench.pages.length);
  $("src").lang = state.manuscript.lang;
  $("src").textContent = workbench.sourceFor(sheet) || t("noPageSource");
  $("src").scrollTop = 0;
  $("source-previous").disabled = index === 0;
  $("source-next").disabled = index === sheets.length - 1;
}
for (const id of ["page-source", "view-source"]) {
  $(id).addEventListener("click", () => {
    showPageSource();
    openDialog("source-dialog");
  });
}
$("source-previous").addEventListener("click", () => showPageSource(-1));
$("source-next").addEventListener("click", () => showPageSource(1));
$("source-dialog").addEventListener("close", () => { $("src").textContent = ""; });
$("undo-normalize").addEventListener("click", () => {
  state.manuscript.source = state.manuscript.original;
  state.manuscript.breaks = 0;
  remember();
  updatePreview(true);
  message("restored");
});

function changeTheme() {
  state.theme = state.theme === "light" ? "dark" : "light";
  showHeader(state.language, state.theme);
  remember();
}
async function changeLanguage(language) {
  if (state.language === language) return;
  const before = styleSnapshot();
  state.language = language;
  state.settings = { ...state.settings, font: languageFonts[state.language], weight: "400" };
  followLanguage();
  recordStyleChange(before);
  translateUI();
  remember();
  if (state.manuscript?.sample === "check" && !state.manuscript.fixedLanguage) {
    const language = state.language;
    const current = state.manuscript;
    try {
      const sample = await checkSample(language);
      if (state.language === language && state.manuscript === current) {
        sample.cover = current.cover;
        sample.toc = current.toc;
        if (active) setManuscript(sample);
        else { state.manuscript = sample; remember(); }
        return;
      }
    } catch {
      if (state.language === language) message("documentError", true);
    }
  }
  updatePreview();
}

$("template-changes").addEventListener("click", event => {
  event.preventDefault();
  drawTemplateName();
  openDialog("style-changes-dialog");
});

document.addEventListener("keydown", event => {
  if (!active || event.defaultPrevented || !event.metaKey || event.ctrlKey || event.altKey || event.isComposing ||
      event.key.toLowerCase() !== "z" || event.target.isContentEditable ||
      event.target.closest?.("textarea, input:not([type]), input:is([type=text], [type=search], [type=number], [type=email], [type=url], [type=password], [type=tel])") ||
      document.querySelector("dialog[open]:not(#style-changes-dialog)")) return;
  const source = event.shiftKey ? redoStyles : undoStyles;
  const destination = event.shiftKey ? undoStyles : redoStyles;
  if (!source.length) return;
  event.preventDefault();
  destination.push(styleSnapshot());
  const { manuscriptId, layout, ...snapshot } = source.pop();
  if (snapshot.styleId) {
    const style = library.get(snapshot.styleId);
    if (style) snapshot.styleName = style.name;
    else Object.assign(snapshot, { styleId: "", styleName: "", styleBaseline: null, importedStyle: null });
  }
  Object.assign(state, snapshot);
  if (state.manuscript?.id === manuscriptId) Object.assign(state.manuscript, layout);
  drawControls();
  drawTemplates();
  remember();
  updatePreview();
});
$("mobile-dismiss").addEventListener("click", () => {
  mobileNoticeDismissed = true;
  $("mobile-notice").hidden = true;
});
$("toc-toggle").addEventListener("click", () => {
  $("toc").hidden = !$("toc").hidden;
  $("toc-toggle").setAttribute("aria-expanded", String(!$("toc").hidden));
  if (!$("toc").hidden) workbench.revealCurrentHeading();
});
$("panel-toggle").addEventListener("click", () => {
  state.side = !state.side;
  visibleScreen();
  remember();
});
function mobileSide(open) {
  $("side").toggleAttribute("data-mobile-open", open);
  $("mobile-adjust").setAttribute("aria-expanded", String(open));
  (open ? $("close-adjust") : $("mobile-adjust")).focus();
}
$("mobile-adjust").addEventListener("click", () => mobileSide(true));
$("close-adjust").addEventListener("click", () => mobileSide(false));
mobile.addEventListener("change", () => {
  visibleScreen();
  drawControls();
});
$("guides-toggle").addEventListener("click", () => {
  state.guides = !state.guides;
  visibleScreen();
  remember();
});
$("zoom-fit").addEventListener("click", workbench.zoom.fit);
$("zoom-real").addEventListener("click", workbench.zoom.full);
$("zoom-in").addEventListener("click", () => workbench.zoom.factor(1.25));
$("zoom-out").addEventListener("click", () => workbench.zoom.factor(.8));

function openExport() {
  $("style-name").value = state.styleName || t(presets[state.template].name);
  $("style-author").value = library.get(state.styleId)?.author ?? state.importedStyle?.author ?? "";
  $("export-filename").value = exportFilename();
  openDialog("outsec");
}
$("export-style").addEventListener("click", openExport);
$("style-name").addEventListener("input", () => { $("export-filename").value = exportFilename(); });
$("export-form").addEventListener("submit", event => {
  event.preventDefault();
  const name = $("style-name").value;
  downloadStyle(exportFilename(), generateULSS(state.settings, { name, author: $("style-author").value, imported: state.importedStyle }));
  $("outsec").close();
});
function syncPrintDialog() {
  const kindlePaper = state.settings.paper === "Kindle";
  $("print-summary").textContent = [state.settings.paper, t(state.settings.ts === "yes" ? "duplex" : "simplex"),
    withCover(q().pages(workbench.pages.length), workbench.frontSheets.length)].join(" · ");
  $("print-sides-hint").textContent = t(state.settings.ts === "yes" ? "printDuplex" : "printSimplex");
  for (const hint of $("print-dialog").querySelectorAll("[data-kindle-hint]")) hint.hidden = !sendingToKindle && !kindlePaper;
  $("print-kindle-paper").hidden = !sendingToKindle || kindlePaper;
  syncPrintRange();
}

function openPrint(kindle = false) {
  sendingToKindle = kindle;
  const title = $("print-title");
  title.dataset.text = kindle ? "sendToKindle" : "print";
  title.textContent = t(title.dataset.text);
  $("print-error").hidden = true;
  $("print-cover").checked = false;
  syncPrintDialog();
  openDialog("print-dialog");
}
$("print-button").addEventListener("click", () => openPrint());
$("kindle-button").addEventListener("click", () => openPrint(true));
$("print-kindle-paper").addEventListener("click", () => {
  $("print-error").hidden = true;
  $("print-kindle-paper").hidden = true;
  saveSetting("paper", "Kindle");
});

function syncPrintRange() {
  const custom = new FormData($("print-form")).get("print-range") === "selected";
  $("print-range").hidden = !custom;
  $("print-range").disabled = !custom;
  $("print-range-hint").hidden = !custom;
  $("print-cover-option").hidden = !custom || !workbench.frontSheets.length;
}
$("print-form").addEventListener("change", syncPrintRange);
$("print-form").addEventListener("submit", event => {
  event.preventDefault();
  if ($("print-submit").disabled) return;
  const selected = !$("print-range").disabled;
  const pages = workbench.pages;
  const frontSheets = workbench.frontSheets;
  let selection = null;
  if (selected) {
    const includeCover = frontSheets.length && $("print-cover").checked;
    const range = $("print-range").value.trim();
    const bodySelection = includeCover && !range ? new Set() : printSelection(range, pages.length);
    if (!bodySelection) {
      $("print-error").hidden = false;
      $("print-error").textContent = t("invalidRange");
      $("print-range").focus();
      return;
    }
    selection = new Set([...bodySelection].map(number => number + frontSheets.length));
    if (includeCover) frontSheets.forEach((_, index) => selection.add(index + 1));
  }
  $("print-dialog").close();
  printPages([...frontSheets, ...pages], paperSizes[state.settings.paper], selection);
});

function openFinish() {
  $("clear-style").checked = false;
  openDialog("finish-dialog");
}
$("mobile-finish").addEventListener("click", openFinish);
$("finish-form").addEventListener("submit", async event => {
  event.preventDefault();
  const clearStyle = $("clear-style").checked;
  closeDocument();
  $("finish-dialog").close();
  state.manuscript = null;
  manuscriptHandle = undefined;
  manuscriptBook = undefined;
  parsed = null;
  images = new Map();
  undoStyles.length = 0;
  redoStyles.length = 0;
  if (clearStyle) {
    adoptSettings({ ...presets.binder.settings });
    state.template = "binder";
    state.styleId = "";
    state.styleName = "";
    state.styleBaseline = null;
    state.importedStyle = null;
    state.settings.font = languageFonts[state.language];
    followLanguage();
    drawControls();
    drawTemplateName();
  }
  const saved = saveSession(state);
  const cleared = await clearImages();
  if (!saved || !cleared) { message("saveError", true); return; }
  const detailKey = clearStyle ? "clearedStyle" : "keptStyle";
  $("finished-details").dataset.text = detailKey;
  $("finished-details").textContent = t(detailKey);
  $("finished-styles").hidden = !clearStyle || !library.hasOwnStyles();
  $("finished").hidden = false;
  visibleScreen();
  $("restart").focus();
});
$("restart").addEventListener("click", () => { $("finished").hidden = true; visibleScreen(); });
$("restore-presets").addEventListener("click", async () => {
  if (!await library.restoreDefaults()) return;
  if (Object.hasOwn(presets, state.styleId)) {
    const style = library.get(state.styleId);
    state.styleName = style.name;
    state.styleBaseline = { ...style.settings };
    state.importedStyle = null;
  }
  drawTemplates();
  remember();
});
$("style-library").addEventListener("click", () => library.show(false));
$("my-styles").addEventListener("click", () => library.show(true));
document.querySelectorAll("[data-save-style]").forEach(button => {
  button.addEventListener("click", () => {
    const selected = selectedTemplate();
    if (button.dataset.saveStyle === "overwrite") {
      if (selected) library.overwrite(selected);
      return;
    }
    if ($("style-changes-dialog").open) $("style-changes-dialog").close();
    library.saveAs(button.dataset.saveStyle === "copy" ? selected || undefined : undefined);
  });
});
document.querySelectorAll("[data-dismiss]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));

followLanguage();
translateUI();
visibleScreen();
if (state.manuscript) {
  const restored = state.manuscript;
  const version = loadRevision;
  void Promise.all([readImages(restored.id), readManuscriptHandle(restored.id)]).then(async ([files, handle]) => {
    if (loadRevision !== version) return;
    const manuscript = await restorePreface(restored).catch(() => restored);
    if (loadRevision !== version) return;
    images = files;
    setManuscript(manuscript, handle, true);
    void refreshLocalFile();
  });
}
