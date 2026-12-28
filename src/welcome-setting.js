// 原稿（.md）が、同じ紙の上で組版されていく動き。1回だけ動いて、最後は絵（page-*.png）だけになる。
// 絵の1行ごとに切り抜きを作り、原稿の同じ行と重ねたまま、原稿の場所から紙面の場所へ動かす。
import { pages } from "./welcome-setting-data.js";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const HOLD = 1100, GLIDE = 650, MOVE = 760, STEP = 38;  // 原稿のまま見せる・紙が右へ寄る・1行が動く・次の行までの間（ミリ秒）
const ease = "cubic-bezier(.45, .05, .2, 1)";
let stop = () => {};

export function stopSetting() { stop(); }
reduced.addEventListener("change", event => { if (event.matches) stopSetting(); });

export async function playSetting(figure, language) {
  stop();
  if (reduced.matches) return;
  const sheet = figure.querySelector(".welcome-sheet"), picture = sheet.querySelector("img");
  const { rows, ink, still } = pages[language];
  const layer = document.createElement("div");
  layer.className = "setting";
  layer.setAttribute("aria-hidden", "true");
  let animations = [], over = false;
  stop = () => {
    if (over) return;
    over = true;
    figure.classList.remove("is-setting");
    layer.remove();
    for (const animation of animations) animation.cancel();
  };
  const end = stop;

  const label = document.createElement("b");
  label.textContent = ".md";
  const source = document.createElement("div");
  source.className = "setting-source";
  source.lang = language;
  const lines = rows.map(text => {
    const row = document.createElement("p");
    const words = document.createElement("span");
    // 記号だけ黄色にする
    words.append(...text.split(/(^#+ |^> |\[\^\w+\]:?|\]\([^)]*\)|^\[(?!\^)|<\/?sup>)/).filter(Boolean).map(part => {
      if (!/^(#+ |> |\[|\]\(|<)/.test(part)) return part;
      const mark = document.createElement("i");
      mark.textContent = part;
      return mark;
    }));
    row.append(words);
    source.append(row);
    return text ? words : null;
  }).filter(Boolean);
  layer.append(label, source);
  sheet.append(layer);
  figure.classList.add("is-setting");

  try { await picture.decode(); } catch { return end(); }
  if (over) return;

  const scale = sheet.clientWidth / 1060;
  const origin = layer.getBoundingClientRect();
  const strip = ([left, top, right, bottom]) => {
    const el = document.createElement("div");
    el.className = "setting-strip";
    // 字の端が欠けないように、まわりを少し足して切る
    const x = (left - 3) * scale, y = (top - 3) * scale;
    Object.assign(el.style, {
      left: x + "px", top: y + "px", width: (right - left + 6) * scale + "px", height: (bottom - top + 6) * scale + "px",
      backgroundImage: `url("${picture.src}")`, backgroundSize: `${1060 * scale}px ${1499 * scale}px`, backgroundPosition: `${-x}px ${-y}px`,
    });
    layer.append(el);
    return el;
  };
  // 先にまとめて測る。行の頭の記号（# や >）は紙面では消えるので、記号のあとの字を基準にする
  const boxes = lines.map(line => {
    const { left, width, top, height } = line.getBoundingClientRect(), first = line.firstChild;
    const lead = first.nodeType === 1 ? first.getBoundingClientRect().width : 0;
    return { left: left + lead, width: width - lead, top, height, lead };
  });
  const size = parseFloat(getComputedStyle(source).fontSize);
  const run = (el, frames, delay, duration, easing = ease) => animations.push(el.animate(frames, { delay, duration, easing, fill: "both" }));
  const begin = HOLD + GLIDE + 150;  // スタイル（.ulss）が手前に置かれてから、字が組まれ始める

  lines.forEach((line, i) => {
    const [edge, top, right, bottom] = ink[i];
    const left = edge + (/^\[\^/.test(line.textContent) ? 17 : 0);  // 註は「1 」のあと
    const el = strip(ink[i]);
    const from = boxes[i], width = (right - left) * scale;
    const target = (/^# /.test(line.textContent) ? 36 : /^###/.test(line.textContent) ? 20 : /^\[\^/.test(line.textContent) || top > 1195 ? 14 : 18.5) * scale;
    const sx = width / from.width, sy = target / size;
    // 字の下端どうしを合わせる
    const base = from.top - origin.top + from.height / 2 + size * .42;
    const dx = left * scale - (from.left - origin.left), dy = bottom * scale - base;
    const delay = begin + i * STEP;
    line.style.transformOrigin = `${from.lead}px ${from.height / 2 + size * .42}px`;
    el.style.transformOrigin = `${(left - edge + 3) * scale}px ${(bottom - top + 3) * scale}px`;
    run(line, [{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }], delay, MOVE);
    run(el, [{ transform: `translate(${-dx}px, ${-dy}px) scale(${1 / sx}, ${1 / sy})` }, { transform: "none" }], delay, MOVE);
    run(line, [{ opacity: 1 }, { opacity: 0 }], delay + MOVE * .3, MOVE * .35, "linear");
    run(el, [{ opacity: 0 }, { opacity: 1 }], delay + MOVE * .22, MOVE * .35, "linear");
    for (const mark of line.querySelectorAll("i")) run(mark, [{ opacity: 1 }, { opacity: 0 }], delay, MOVE * .3, "linear");
  });
  const last = begin + (lines.length - 1) * STEP + MOVE;
  for (const rect of still) run(strip(rect), [{ opacity: 0 }, { opacity: 1 }], last - 400, 400, "linear");

  run(label, [{ opacity: 1 }, { opacity: 0 }], HOLD, 300, "linear");
  run(sheet, [{ transform: "translateX(-23.5%)" }, { transform: "none" }], HOLD, GLIDE);  // 図の真ん中 → 右
  const [md, ulss] = [".md", ".ulss"].map(name => figure.querySelector(".welcome-file" + name));
  run(ulss, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], HOLD, GLIDE);
  run(md, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: .7, transform: "none" }], HOLD, GLIDE);
  Promise.all(animations.map(animation => animation.finished)).then(end, () => {});
}
