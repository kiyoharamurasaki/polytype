import { migrateStoredSettings, presets, restoreSettings } from "./settings.js";
import { interfaceLanguage, languages } from "./strings.js";

const storageKey = "polytype.styles.v1";
const binderFile = "./styles/wabun-binder.ulss";
function loadStyles() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    const styles = Array.isArray(data?.styles) ? data.styles
      .filter(item => typeof item?.id === "string" && typeof item.name === "string" && Object.hasOwn(languages, item.language))
      .map(item => {
        const migrate = settings => migrateStoredSettings(settings, data.noteGapUnit);
        // Only the original built-in keeps its file when pinned. Renaming or overwriting clears it.
        const original = item.id === "binder" && item.file === binderFile ? presets.binder : undefined;
        const settings = original?.settings ?? restoreSettings(migrate(item.settings));
        const { cover, toc } = item.layout ?? {};
        const layout = original ? original.layout : typeof cover === "boolean" && typeof toc === "boolean" ? { cover, toc } : undefined;
        const imported = item.imported && { ...item.imported, baseline: restoreSettings(migrate(item.imported.baseline)) };
        return { ...item, paper: settings.paper, settings, layout, imported, pinned: item.pinned === true };
      }) : [];
    const hidden = Array.isArray(data?.hidden) ? data.hidden.filter(id => Object.hasOwn(presets, id)) : [];
    return { styles, hidden };
  } catch {
    return { styles: [], hidden: [] };
  }
}

export function createStyleLibrary({ t, language, current, select, renamed, deleted, download, report }) {
  const $ = id => document.getElementById(id);
  const catalog = $("library-dialog");
  const editor = $("saved-style-dialog");
  const results = $("style-results");
  const empty = $("style-empty");
  let { styles, hidden } = loadStyles();
  const builtIns = () => Object.entries(presets).filter(([id]) => !hidden.includes(id)).map(([id, { name, settings, layout, language = "ja" }]) => styles.find(style => style.id === id) ?? ({
    id, name: t(name), author: "Kiyohara Murasaki", language, paper: settings.paper, settings, layout,
    ...(id === "binder" && { file: binderFile }),
  }));
  const saved = () => styles.filter(style => !Object.hasOwn(presets, style.id));
  const templates = () => [...builtIns(), ...saved()].toSorted((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  // A pin stores the built-in as-is. Overwriting may change only the book layout.
  const hasOwnStyles = () => styles.some(style => !Object.hasOwn(presets, style.id) || style.imported ||
    (style.layout && ["cover", "toc"].some(key => style.layout[key] !== (presets[style.id].layout?.[key] ?? false))) ||
    Object.entries(presets[style.id].settings).some(([key, value]) => style.settings[key] !== value));
  let personal = false;
  let editing;
  let returnToCatalog = false;

  function store(next, nextHidden = hidden) {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ noteGapUnit: "pt", styles: next, hidden: nextHidden }));
      styles = next;
      hidden = nextHidden;
      return true;
    } catch {
      const alert = document.querySelector("dialog[open] [data-style-error]");
      if (alert) {
        alert.textContent = t("saveStyleError");
        alert.hidden = false;
      } else report("saveStyleError", true);
      return false;
    }
  }

  function get(id) {
    return Object.hasOwn(presets, id) ? builtIns().find(style => style.id === id) : styles.find(style => style.id === id);
  }

  function capture() {
    const { settings, imported, layout } = current();
    return { paper: settings.paper, settings: { ...settings }, imported, layout };
  }

  function replace(style) {
    return store(styles.some(item => item.id === style.id) ? styles.map(item => item.id === style.id ? style : item) : [...styles, style]);
  }

  function overwrite(item) {
    const style = { ...item, ...capture(), file: undefined };
    if (replace(style)) select(style);
  }

  function togglePin(id) {
    const item = get(id);
    return item ? replace({ ...item, pinned: !item.pinned }) : false;
  }

  function action(label, callback, name) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = t(label);
    if (name) button.setAttribute("aria-label", t(name));
    button.addEventListener("click", callback);
    return button;
  }

  /** Asks in a Polytype window. Resolves to true only when the named button is pressed. */
  function confirm(kind, name = "", text = kind + "Prompt", accept = kind + "Confirm") {
    const dialog = $("confirm-dialog");
    const button = $("confirm-accept");
    $("confirm-title").textContent = t(kind + "Title").replace("{name}", () => name);
    $("confirm-text").textContent = t(text);
    button.textContent = t(accept);
    button.className = kind === "deleteStyle" ? "btn destructive" : "btn primary";
    dialog.showModal();
    return new Promise(resolve => {
      button.onclick = () => { resolve(true); dialog.close(); };
      dialog.addEventListener("close", () => resolve(false), { once: true });
    });
  }

  function draw() {
    const locale = $("style-language").value;
    const text = $("style-search").value.trim().normalize("NFKC").toLowerCase().split(/\s+/u);
    const entries = (personal ? saved() : templates()).filter(style => !locale || style.language === locale);
    const matches = entries.filter(style => {
      const label = (style.name + " " + (style.author ?? "")).normalize("NFKC").toLowerCase();
      return text.every(word => label.includes(word));
    });
    const recruiting = !personal && !entries.length && locale === "en";
    empty.hidden = matches.length > 0;
    empty.querySelector("span").textContent = t(recruiting ? "needsEnglishStyles" : "noStyles");
    const contribute = $("style-contribute");
    contribute.hidden = !recruiting || !contribute.hasAttribute("href");
    results.replaceChildren(...matches.map(style => {
      const row = document.createElement("li");
      const name = action("useStyle", () => { catalog.close(); select(style); });
      name.textContent = style.name;
      const metadata = document.createElement("span");
      metadata.textContent = [style.author, $("style-language").querySelector(`[value="${style.language}"]`)?.textContent, style.paper].filter(Boolean).join(" · ");
      row.append(name, metadata, action("download", () => download(style)));
      row.append(action("renameShort", () => edit(style), "renameStyle"), action("deleteConfirm", () => remove(style), "deleteStyle"));
      return row;
    }));
  }

  function show(onlyPersonal) {
    personal = onlyPersonal;
    $("library-title").textContent = t(personal ? "myStyles" : "libraryTitle");
    $("style-search").value = "";
    $("style-language").value = personal ? "" : language();
    draw();
    catalog.showModal();
  }

  function edit(item, rename = true) {
    editing = rename ? item : undefined;
    returnToCatalog = catalog.open;
    if (returnToCatalog) catalog.close();
    $("saved-style-title").textContent = t(editing ? "renameStyle" : "saveStyle");
    $("saved-style-name").value = item?.name ?? "";
    $("saved-style-author").value = item?.author ?? current().imported?.author ?? "";
    $("saved-style-language").value = interfaceLanguage(item?.language ?? current().language);
    $("saved-style-details").open = false;
    editor.showModal();
    $("saved-style-name").select();
  }

  async function remove(item) {
    const text = Object.hasOwn(presets, item.id) ? "deletePresetPrompt" : "deleteStylePrompt";
    if (!await confirm("deleteStyle", item.name, text, "deleteConfirm")) return;
    const nextHidden = Object.hasOwn(presets, item.id) ? [...hidden, item.id] : hidden;
    if (!store(styles.filter(style => style.id !== item.id), nextHidden)) return;
    deleted(item.id);
    draw();
  }

  for (const alert of document.querySelectorAll("[data-style-error]")) {
    alert.closest("dialog").addEventListener("close", () => { alert.hidden = true; });
  }
  editor.addEventListener("close", () => {
    if (returnToCatalog) {
      returnToCatalog = false;
      draw();
      catalog.showModal();
    }
  });
  $("style-language").addEventListener("change", draw);
  $("style-search").addEventListener("input", draw);
  $("saved-style-form").addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("saved-style-name").value.trim();
    if (!name) {
      $("saved-style-name").value = "";
      $("saved-style-name").reportValidity();
      return;
    }
    const existing = !editing && templates().find(item => item.name.normalize("NFC") === name.normalize("NFC"));
    if (existing && !await confirm("replaceStyle", name)) return;
    const style = {
      ...(editing ?? capture()),
      id: editing?.id ?? existing?.id ?? crypto.randomUUID(),
      file: undefined,
      name, author: $("saved-style-author").value.trim(),
      language: $("saved-style-language").value,
      pinned: (editing ?? existing)?.pinned === true,
    };
    if (!(editing || existing ? replace(style) : store([...styles, style]))) return;
    editor.close();
    if (editing) renamed(style);
    else select(style);
  });

  async function restoreDefaults() {
    if (!await confirm("restorePresets", "", "restorePresetsPrompt", "restoreConfirm")) return false;
    return store(saved(), []);
  }

  return { show, get, templates, hasOwnStyles, use: select, rename: edit, saveAs: item => edit(item, false), overwrite, remove, togglePin, restoreDefaults };
}
