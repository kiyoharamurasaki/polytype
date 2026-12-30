import { translate } from "./strings.js";
import { playSetting, stopSetting } from "./welcome-setting.js";

export function createWelcome(root, { firstVisit, markVisited }) {
  const picture = root.querySelector(".welcome-picture");
  const paper = picture.querySelector(".welcome-paper");
  // The full page is for the first visit. After that, only the way in.
  root.toggleAttribute("data-quiet", !firstVisit);
  let visible = false;
  let language;

  function localize(chosen) {
    if (language === chosen) return;
    stopSetting();
    language = chosen;
    const text = key => translate(language, key);
    paper.src = new URL("./images/page-" + language + ".png", import.meta.url);
    paper.alt = text("welcomePageAlt");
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
