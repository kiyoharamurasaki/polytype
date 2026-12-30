import { interfaceLanguages, translate } from "./strings.js";

// The light colours wait for a later version. Set this to true to bring the button back.
const lightTheme = false;
const names = { ja: "日本語", en: "English", de: "Deutsch" };

export function mountHeaderPreferences(host, { changeTheme, changeLanguage }) {
  host.innerHTML = `
    <button class="btn icon-button" id="theme-button" type="button">
      <svg class="theme-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>
      <svg class="theme-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
    </button>
    <button class="btn language-menu" id="language" type="button" popovertarget="language-menu" aria-haspopup="menu" aria-controls="language-menu" aria-expanded="false">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"/></svg>
      <span id="language-name"></span><span class="chevron" aria-hidden="true"></span>
    </button>
    <div id="language-menu" class="menu document-popover" popover role="menu" aria-labelledby="language"></div>
  `;
  const opener = host.querySelector("#language");
  const menu = host.querySelector(".menu");
  const themeButton = host.querySelector("#theme-button");
  const name = host.querySelector("#language-name");
  const buttons = interfaceLanguages.map(lang => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn menu-item";
    button.lang = lang;
    button.textContent = names[lang];
    button.setAttribute("role", "menuitemradio");
    button.tabIndex = -1;
    button.addEventListener("click", () => {
      menu.hidePopover();
      opener.focus();
      changeLanguage(lang);
    });
    return button;
  });
  menu.append(...buttons);
  menu.addEventListener("toggle", event => {
    const open = event.newState === "open";
    opener.setAttribute("aria-expanded", String(open));
    if (open) buttons.find(button => button.getAttribute("aria-checked") === "true")?.focus();
  });
  menu.addEventListener("keydown", event => {
    const active = buttons.indexOf(document.activeElement);
    let next;
    switch (event.key) {
      case "ArrowDown": next = (active + 1) % buttons.length; break;
      case "ArrowUp": next = (active + buttons.length - 1) % buttons.length; break;
      case "Home": next = 0; break;
      case "End": next = buttons.length - 1; break;
      case "Tab":
        menu.hidePopover();
        opener.focus();
        return;
      default: return;
    }
    event.preventDefault();
    buttons[next].focus();
  });
  opener.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    menu.showPopover();
  });
  themeButton.hidden = !lightTheme;
  themeButton.addEventListener("click", changeTheme);

  return function update(language, theme) {
    document.documentElement.lang = language;
    if (!lightTheme) theme = "dark";
    document.documentElement.dataset.theme = theme;
    const themeLabel = translate(language, "theme");
    themeButton.setAttribute("aria-label", themeLabel);
    themeButton.setAttribute("aria-pressed", String(theme === "dark"));
    themeButton.title = themeLabel;
    name.textContent = names[language];
    opener.setAttribute("aria-label", translate(language, "language") + " · " + names[language]);
    for (const button of buttons) button.setAttribute("aria-checked", String(button.lang === language));
  };
}
