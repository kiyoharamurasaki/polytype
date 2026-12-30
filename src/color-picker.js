import { flexoki, hues, steps } from "./flexoki.js";

/** One small window with the whole Flexoki palette, shared by every colour setting. */
export function createColorPicker(popover, t) {
  const grid = popover.querySelector(".color-grid");
  const code = popover.querySelector("input");
  let opener;
  let current;
  let choose;

  const buttons = steps.flatMap(step => hues.map(hue => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn color-swatch";
    button.dataset.hue = hue;
    button.dataset.step = step;
    button.value = flexoki(hue, step);
    button.style.setProperty("--swatch", button.value);
    button.addEventListener("click", () => pick(button.value));
    return button;
  }));
  grid.append(...buttons);

  function show(value) {
    current = value;
    code.value = value;
    const chosen = buttons.find(button => button.value === value);
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button === chosen));
      button.tabIndex = button === (chosen ?? buttons[steps.indexOf(600) * hues.length]) ? 0 : -1;
    }
  }

  function pick(value) {
    show(value);
    choose(value);
  }

  grid.addEventListener("keydown", event => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -hues.length, ArrowDown: hues.length }[event.key];
    const next = move && buttons[buttons.indexOf(document.activeElement) + move];
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  code.addEventListener("change", () => {
    const digits = /^#?([\da-f]{6}|[\da-f]{3})$/iu.exec(code.value.trim())?.[1].toLowerCase();
    if (digits) pick("#" + (digits.length === 3 ? digits.replace(/./gu, "$&$&") : digits));
    else code.value = current;
  });
  popover.addEventListener("toggle", event => {
    opener?.setAttribute("aria-expanded", String(event.newState === "open"));
  });

  return function open(button, name, value, onChoose) {
    if (popover.matches(":popover-open")) popover.hidePopover();
    opener?.setAttribute("aria-expanded", "false");
    opener = button;
    choose = onChoose;
    popover.setAttribute("aria-label", name);
    for (const swatch of buttons) {
      swatch.title = t(swatch.dataset.hue === "base" ? "gray" : swatch.dataset.hue) + " " + swatch.dataset.step;
      swatch.setAttribute("aria-label", swatch.title);
    }
    show(value);
    popover.showPopover();
    button.setAttribute("aria-expanded", "true");
    const place = button.getBoundingClientRect();
    const { width, height } = popover.getBoundingClientRect();
    popover.style.left = Math.max(12, Math.min(place.right - width, innerWidth - width - 12)) + "px";
    popover.style.top = Math.max(12, place.bottom + 6 + height > innerHeight - 12 ? place.top - 6 - height : place.bottom + 6) + "px";
  };
}
