import { translate } from "./strings.js";
import { playSetting, stopSetting } from "./welcome-setting.js";

export function createWelcome(root, { firstVisit, markVisited }) {
  const picture = root.querySelector(".welcome-picture");
  const paper = picture.querySelector(".welcome-paper");
  const lead = root.querySelector(".welcome-lead");
  const manuscript = picture.querySelector("[data-welcome-manuscript]");
  // The full page is for the first visit. After that, only the way in.
  root.toggleAttribute("data-quiet", !firstVisit);
  let visible = false;
  let language;

  function localize(chosen) {
    if (language === chosen) return;
    stopSetting();
    language = chosen;
    const text = key => translate(language, key);
    lead.replaceChildren(...text("welcomeLead").split("\n").map(line => {
      const row = document.createElement("span");
      const parts = line.split("|");
      if (parts.length === 1) row.textContent = line;
      else for (const part of parts) {
        const group = document.createElement("span");
        group.textContent = part;
        row.append(group);
      }
      return row;
    }));

    paper.src = new URL("./images/page-" + language + ".png", import.meta.url);
    paper.alt = text("welcomePageAlt");
    manuscript.replaceChildren(...text("welcomeManuscript").split(/(^[#>]|\[\^\w+\])/mu).map(part => {
      if (!/^(?:[#>]|\[\^\w+\])$/u.test(part)) return part;
      const mark = document.createElement("i");
      mark.textContent = part;
      return mark;
    }));
    if (visible && firstVisit) void playSetting(picture, language);
  }

  function setVisible(next) {
    if (next === visible) return;
    visible = next;
    if (!visible) {
      firstVisit = false;
      root.toggleAttribute("data-quiet", true);
      stopSetting();
      return;
    }
    if (firstVisit) {
      markVisited();
      void playSetting(picture, language);
    }
    root.removeAttribute("data-preparing");
  }

  return { localize, setVisible };
}
