// 紙面の計測（ブラウザのコンソールで使う）。全部の見開きを #pages .spread{display:flex !important} で出してから measureBook() を呼ぶ。
// midLine：行の途中で次のページへ送った所／blank：章の途中で3行以上空いたページ／loose：字間が0.3字以上開いた和文の行
window.measureBook = () => {
  const pages = [...document.querySelectorAll(".markdown-page")].filter(p => p.querySelector(".tb") && !p.closest(".markdown-measuring"));
  const out = { pages: pages.length, midLine: [], blank: [], loose: [], leak: [], breaks: 0, overflow: 0, prohibitedStart: [], oneLineStart: 0, heads: "" };
  pages.forEach((page, i) => {
    const n = i + 1, tb = page.querySelector(".tb"), box = tb.getBoundingClientRect(), scale = box.width / tb.offsetWidth;
    const em = parseFloat(getComputedStyle(tb).fontSize) * scale, lh = parseFloat(getComputedStyle(tb).lineHeight) * scale;
    if (page.classList.contains("markdown-page-overflow") || tb.scrollHeight > tb.clientHeight + 1) out.overflow++;
    if (/\]\(+https?:/.test(tb.textContent)) out.leak.push(n);
    const last = tb.lastElementChild; if (!last) return;
    const lines = el => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), ls = []; let cur = null, r = document.createRange();
      while (w.nextNode()) { const t = w.currentNode; if (t.parentElement.closest("rt,sup,.katex")) continue;
        for (let k = 0; k < t.length; k++) { if (/[\s\u2060]/.test(t.data[k])) continue; r.setStart(t, k); r.setEnd(t, k + 1); const b = r.getBoundingClientRect(); if (!b.width) continue;
          if (!cur || b.left < cur.right - em * .8) { cur = { text: "", left: b.left, right: b.right, bottom: b.bottom, gaps: [] }; ls.push(cur); }
          else cur.gaps.push([(b.left - cur.last) / em - 1, /[\u3040-\u30ff\u4e00-\u9fff]/.test(t.data[k]) && /[\u3040-\u30ff\u4e00-\u9fff]/.test(cur.text.at(-1))]);
          cur.last = b.left; cur.text += t.data[k]; cur.right = Math.max(cur.right, b.right); cur.bottom = Math.max(cur.bottom, b.bottom); } }
      return ls; };
    if (last.matches(".paragraph-split:not([data-hard-break-end])")) {
      const ls = lines(last), l = ls.at(-1); if (!l) { out.midLine.push([n, -1, last.textContent.slice(0, 10)]); return; }
      let right = l.right; for (const s of last.querySelectorAll("sup")) { const b = s.getBoundingClientRect(); if (b.bottom > l.bottom - lh * .9) right = Math.max(right, b.right); }
      const gap = (box.right - right) / em;
      if (gap > 1.05) out.midLine.push([n, +gap.toFixed(1), l.text.slice(-10)]);
    }
    const next = pages[i + 1]?.querySelector(".tb > :first-child");
    const blank = (box.bottom - last.getBoundingClientRect().bottom) / lh;
    if (blank > 3 && next && !next.matches("h1")) out.blank.push([n, +blank.toFixed(1), next.tagName, next.className]);
    for (const p of tb.querySelectorAll("p")) for (const l of lines(p)) {
      const g = l.gaps.filter(x => x[1]).map(x => x[0]); if (g.length < 6) continue; const s = g.sort((a, b) => a - b)[g.length >> 1];
      if (s > .3) out.loose.push([n, +s.toFixed(2), l.text.slice(0, 14), l.text.length]);
    }
    const first = tb.firstElementChild?.textContent.trim()[0]; if (/[、。，．）」』ー]/.test(first)) out.prohibitedStart.push(n);
    for (const p of tb.querySelectorAll("p")) if (!p.textContent.trim() && p.querySelector("br")) out.breaks++;
  });
  return out;
};
