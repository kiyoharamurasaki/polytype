import { presets, restoreSettings } from "./settings.js";
import { languages } from "./strings.js";

const storageKey = "polytype.styles.v1";
function loadStyles() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    const styles = Array.isArray(data?.styles) ? data.styles
      .filter(item => typeof item?.id === "string" && !Object.hasOwn(presets, item.id) && typeof item.name === "string" &&
        Object.hasOwn(languages, item.language))
      .map(item => {
        const settings = restoreSettings(item.settings);
        return { ...item, paper: settings.paper, settings };
      }) : [];
    return { styles, recent: Array.isArray(data?.recent) ? data.recent : [] };
  } catch {
    return { styles: [], recent: [] };
  }
}

export function createStyleLibrary({ t, language, current, select, renamed, deleted, download, report }) {
  const $ = id => document.getElementById(id);
  const catalog = $("library-dialog");
  const editor = $("saved-style-dialog");
  const results = $("style-results");
  const empty = $("style-empty");
  const data = loadStyles();
  const builtIns = () => Object.entries(presets).map(([id, { name, settings }]) => ({
    id, name: t(name), author: "Kiyohara Murasaki", language: "ja", paper: settings.paper, settings,
    ...(id === "binder" && { file: "./styles/wabun-binder.ulss" }),
  }));
  let personal = false;
  let editing;

  function store() {
    try { localStorage.setItem(storageKey, JSON.stringify(data)); }
    catch { report("saveError", true); }
  }

  function get(id) {
    return builtIns().find(style => style.id === id) ?? data.styles.find(style => style.id === id);
  }

  function recent() {
    return [...builtIns(), ...data.recent.filter(id => !Object.hasOwn(presets, id)).map(get).filter(Boolean).slice(0, 3)];
  }

  function use(item) {
    if (!Object.hasOwn(presets, item.id)) {
      data.recent = [item.id, ...data.recent.filter(id => id !== item.id && !Object.hasOwn(presets, id))].slice(0, 3);
      store();
    }
    select(item);
  }

  function action(label, callback) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = t(label);
    button.addEventListener("click", callback);
    return button;
  }

  function draw() {
    const locale = $("style-language").value;
    const text = $("style-search").value.trim().normalize("NFKC").toLowerCase().split(/\s+/u);
    const entries = (personal ? data.styles : [...builtIns(), ...data.styles]).filter(style => !locale || style.language === locale);
    const matches = entries.filter(style => {
      const label = (style.name + " " + (style.author ?? "")).normalize("NFKC").toLowerCase();
      return text.every(word => label.includes(word));
    });
    const recruiting = !personal && !entries.length && (locale === "en" || locale === "de");
    empty.hidden = matches.length > 0;
    empty.querySelector("span").textContent = t(recruiting ? (locale === "en" ? "needsEnglishStyles" : "needsGermanStyles") : "noStyles");
    const contribute = $("style-contribute");
    contribute.hidden = !recruiting || !contribute.hasAttribute("href");
    results.replaceChildren(...matches.map(style => {
      const row = document.createElement("li");
      const name = action("useStyle", () => { catalog.close(); use(style); });
      name.textContent = style.name;
      const metadata = document.createElement("span");
      metadata.textContent = [style.author, $("style-language").querySelector(`[value="${style.language}"]`)?.textContent, style.paper].filter(Boolean).join(" · ");
      row.append(name, metadata, action("download", () => download(style)));
      if (!Object.hasOwn(presets, style.id)) {
        row.append(action("renameStyle", () => edit(style)), action("deleteStyle", () => remove(style)));
      }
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

  function edit(item) {
    editing = item;
    $("saved-style-title").textContent = t(item ? "renameStyle" : "saveStyle");
    $("saved-style-name").value = item?.name ?? "";
    $("saved-style-author").value = item?.author ?? current().imported?.author ?? "";
    $("saved-style-language").value = item?.language ?? current().language;
    editor.showModal();
  }

  function remove(item) {
    if (!window.confirm(t("deleteStylePrompt") + " " + item.name)) return;
    data.styles = data.styles.filter(style => style.id !== item.id);
    data.recent = data.recent.filter(id => id !== item.id);
    store();
    deleted(item.id);
    draw();
  }

  $("save-current-style").addEventListener("click", () => edit());
  $("style-language").addEventListener("change", draw);
  $("style-search").addEventListener("input", draw);
  $("saved-style-form").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("saved-style-name").value.trim();
    if (!name) {
      $("saved-style-name").value = "";
      $("saved-style-name").reportValidity();
      return;
    }
    const { settings, imported } = current();
    const style = {
      id: editing?.id ?? crypto.randomUUID(),
      name, author: $("saved-style-author").value.trim(),
      language: $("saved-style-language").value,
      paper: editing?.paper ?? settings.paper,
      settings: editing?.settings ?? { ...settings },
      imported: editing ? editing.imported : imported,
    };
    data.styles = editing ? data.styles.map(item => item.id === editing.id ? style : item) : [...data.styles, style];
    editor.close();
    if (editing) {
      store();
      renamed(style);
      draw();
    } else {
      catalog.close();
      use(style);
    }
  });

  return { show, get, recent, use };
}
