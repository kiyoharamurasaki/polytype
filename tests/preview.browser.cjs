// With Playwright on NODE_PATH, run: node --test tests/preview.browser.cjs
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { existsSync } = require("node:fs");
const { readFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const path = require("node:path");
const test = require("node:test");
const { execFileSync } = require("node:child_process");
const { mkdtemp, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const fullLibraryPath = path.join(root, "library/plurality/print-index.json");
const fullLibraryOnly = { skip: !existsSync(fullLibraryPath) && "The full editions are available only in a local working copy" };
const contentTypes = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".md": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".ulss": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};
const fixture = '<!doctype html><html lang="ja"><meta charset="utf-8">' +
  '<link rel="stylesheet" href="/src/styles/markdown-preview.css"><main id="pages"></main>';

/**
 * Most tests check one setting at a time, so "和文 Binder" starts from the plain defaults for them:
 * no cover, contents page or punch hole guides. Pass authorTemplate to serve it as people get it.
 */
function plainBinder(source) {
  const plain = source.replace(/^  binder: \{.*?^  \} \},$/msu,
    '  binder: { name: "binderPreset", description: "binderDescription", settings: { ...defaults } },');
  assert.notEqual(plain, source);
  return plain;
}

function pageServer({ localEditions = false, authorTemplate = false } = {}) {
  return createServer(async (request, response) => {
    const { pathname } = new URL(request.url, "http://localhost/");
    if (pathname === "/") {
      response.setHeader("Content-Type", contentTypes[".html"]);
      response.end(fixture);
      return;
    }
    const contentType = contentTypes[path.extname(pathname)];
    if (!contentType || (!localEditions && pathname.startsWith("/library/plurality/")) ||
        (!["/index.html", "/about.html", "/legal.html", "/changelog.html", "/layout.html", "/contact.html"].includes(pathname) && !/^\/(?:src|vendor|samples|styles|library|docs\/site)\/[a-z0-9_./-]+$/iu.test(pathname))) {
      response.writeHead(404).end();
      return;
    }
    try {
      const bytes = await readFile(path.join(root, pathname));
      response.setHeader("Content-Type", contentType);
      response.end(!authorTemplate && pathname === "/src/settings.js" ? plainBinder(bytes.toString()) : bytes);
    } catch {
      response.writeHead(404).end();
    }
  });
}

async function chooseExport(page, id) {
  await page.locator("#export-button").click();
  await page.locator("#export-menu #" + id).click();
}

const paperToggleOff = { binding: "none", cover: "no", toc: "no" };

async function chooseSetting(page, key, value) {
  const setting = page.locator(`#setting-${key}`);
  if (Object.hasOwn(paperToggleOff, key)) {
    const toggle = setting.getByRole("button");
    const on = await toggle.getAttribute("data-value");
    assert.ok(value === on || value === paperToggleOff[key]);
    if (await segmentedValue(page, key) !== value) await toggle.click();
    return;
  }
  await setting.locator(`[data-value="${value}"]`).click();
}

async function answer(page, title, accept) {
  const dialog = page.locator("#confirm-dialog");
  await dialog.waitFor();
  assert.equal(await dialog.locator("h2").textContent(), title);
  const cancel = dialog.locator("[data-dismiss]");
  assert.ok(await cancel.evaluate(button => button === document.activeElement));
  await (accept ? page.locator("#confirm-accept") : cancel).click();
  await dialog.waitFor({ state: "hidden" });
}

async function segmentedValue(page, key) {
  if (Object.hasOwn(paperToggleOff, key)) {
    const toggle = page.locator(`#setting-${key}`).getByRole("button");
    return await toggle.getAttribute("aria-pressed") === "true" ? toggle.getAttribute("data-value") : paperToggleOff[key];
  }
  return page.locator(`#setting-${key} [aria-pressed="true"]`).getAttribute("data-value");
}

test("紙の線画は項目ごとの一つのボタンで切り替わり、設定を控える案内が出る", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await page.locator("#file-input").setInputFiles({
    name: "線画.md", mimeType: "text/markdown", buffer: Buffer.from("# 線画\n\n## 見出し\n\n少しの本文を組みます。"),
  });
  await page.locator("#pages h1").waitFor();
  assert.equal(await page.locator("#paper-plain").count(), 0);
  const buttonWidth = node => node.getBoundingClientRect().width;
  const halfWidth = await page.locator("#setting-ts button").first().evaluate(buttonWidth);

  for (const [key, label, icon, pressed] of [
    ["binding", "パンチ穴の目印", "holes", false], ["cover", "表紙", "cover", false],
    ["toc", "目次", "contents", false],
  ]) {
    const group = page.locator(`#setting-${key}`);
    assert.equal(await group.getByRole("button").count(), 1);
    const button = group.getByRole("button", { name: label, exact: true });
    assert.equal(await button.getAttribute("title"), label);
    assert.ok(Math.abs(await button.evaluate(buttonWidth) - halfWidth) < 1, label);
    const svg = button.locator("svg");
    const reference = "#paper-" + icon;
    const state = () => button.evaluate(node => [node.getAttribute("aria-pressed"), getComputedStyle(node).boxShadow !== "none"]);
    assert.equal(await svg.evaluate(node => getComputedStyle(node).fill), "none");
    assert.equal(await svg.locator("use").getAttribute("href"), reference);
    assert.deepEqual(await state(), [String(pressed), pressed]);
    await button.press("Space");
    assert.deepEqual(await state(), [String(!pressed), !pressed]);
    assert.equal(await svg.locator("use").getAttribute("href"), reference);
    await button.click();
    assert.deepEqual(await state(), [String(pressed), pressed]);
  }

  await page.locator("#language").click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = element => element.evaluate(node => node.getBoundingClientRect().right <= innerWidth && node.scrollWidth <= node.clientWidth);
  await page.locator("#export-button").click();
  const exportMenu = page.locator("#export-menu");
  assert.ok(await fits(exportMenu));
  assert.equal(await exportMenu.locator("#export-style + .menu-note").textContent(), "Includes settings only Polytype has.");
  await exportMenu.getByRole("button", { name: "Download .ulss", exact: true }).click();
  const download = page.getByRole("dialog", { name: "Download .ulss", exact: true });
  assert.ok(await fits(download));
  assert.match(await download.locator(".hint").textContent(), /A copy of your current settings/u);
  assert.equal(await download.getByRole("button", { name: "Download", exact: true }).isVisible(), true);
  await download.locator("[data-dismiss]").click();
  await page.locator("#mobile-adjust").click();
  await page.locator("#template-name").click();
  await page.locator('#templates :is([data-save-style="new"], [data-save-style="copy"]):visible').click();
  const save = page.locator("#saved-style-dialog");
  assert.ok(await fits(save));
  assert.match(await save.locator('[data-text="storeStyleHint"]').textContent(), /Download the \.ulss file too/u);
});

test("ページ先頭の新しい段落は字下げし、段落の続きは字下げしない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const paragraph = "新しい段落の先頭を確認するために、この文章を何度も繰り返します。";
  const source = paragraph.repeat(110) + "\n\n## 見出し\n\n見出しの直後の段落です。\n";
  await page.locator("#file-input").setInputFiles({
    name: "字下げ.md", mimeType: "text/markdown", buffer: Buffer.from(source),
  });
  const newParagraph = page.locator("#pages .tb > p:first-child:not(.paragraph-continuation)").first();
  const carriedParagraph = page.locator("#pages .tb > p.paragraph-continuation:first-child").first();
  const afterHeading = page.locator("#pages .tb > h2 + p");
  await newParagraph.waitFor();
  await carriedParagraph.waitFor({ state: "attached" });
  assert.equal(await newParagraph.getAttribute("data-source-block"), await carriedParagraph.getAttribute("data-source-block"));
  for (const media of ["screen", "print"]) {
    await page.emulateMedia({ media });
    assert.ok(await newParagraph.evaluate(p => parseFloat(getComputedStyle(p).textIndent) === parseFloat(getComputedStyle(p).fontSize)));
    for (const unindented of [carriedParagraph, afterHeading]) {
      assert.equal(await unindented.evaluate(p => getComputedStyle(p).textIndent), "0px");
    }
  }
});

test("A4 のどのテンプレートでも、『Plurality』の註はほとんど分かれず、上に大きな空きも残らない", fullLibraryOnly, async t => {
  const server = pageServer({ localEditions: true, authorTemplate: true }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  // With Times, two adjustments meet on one page: its last line used to be cut off.
  for (const [preset, language, changes = {}] of [["binder", "ja"], ["binder", "ja", { latinFont: "Times New Roman" }],
    ["basic", "ja"], ["binderEn", "en"], ["basicEn", "en"]]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
    await page.evaluate(async ([preset, changes]) => {
      const { presets } = await import("/src/settings.js");
      const { saveSession } = await import("/src/storage.js");
      saveSession({ settings: { ...presets[preset].settings, ...changes } });
    }, [preset, changes]);
    await page.reload();
    await page.locator(`[data-sample="${language}"]`).click();
    await page.waitForFunction(() => document.querySelectorAll("#pages .markdown-page").length > 200 &&
      !document.getElementById("print-button").disabled, null, { timeout: 90000 });
    await page.addStyleTag({ content: "#pages * { content-visibility: visible !important; }" });
    const { divided, overflow, gaps } = await page.evaluate(() => {
      const sheets = [...document.querySelectorAll("#pages .markdown-page")];
      return {
        divided: sheets.filter(sheet => sheet.querySelector(".fn [data-note-continuation]")).length,
        overflow: document.querySelectorAll("#pages .markdown-page-overflow").length,
        // Rows left empty above the notes, except where a chapter ends or a figure had to move to the next page.
        gaps: sheets.filter((sheet, i) => sheet.querySelector(".footnote") && sheets[i + 1] &&
          !sheets[i + 1].querySelector(".tb > :is(h1, figure):first-child")).map(sheet => {
          const area = sheet.querySelector(".tb");
          const last = area.lastElementChild;
          return last ? (area.offsetTop + area.clientHeight - last.offsetTop - last.offsetHeight) / parseFloat(getComputedStyle(area).lineHeight) : 0;
        }),
      };
    });
    assert.ok(divided <= 1, preset + " で分かれる註は" + divided + "個");
    assert.equal(overflow, 0, preset);
    assert.ok(Math.max(...gaps) < 3.6, preset + " で註の上の空きは最大" + Math.max(...gaps) + "行");
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#pages .tb")]
      .filter(area => area.scrollHeight > area.clientHeight + 1)
      .map(area => area.closest(".markdown-page").dataset.pageNumber)), [], preset + " で本文の下が切れるページ");
    await page.close();
  }
});

test("表示倍率を変えて組み直しても日本語版全文の改ページと印刷が一致する", fullLibraryOnly, async t => {
  const server = pageServer({ localEditions: true }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await page.locator('[data-sample="ja"]').click();
  await page.locator("#page-ghost").waitFor();
  await page.locator('#pages[aria-busy="true"]').waitFor({ state: "attached" });
  assert.equal(await page.locator("#layout-busy").isVisible(), true);
  await page.locator("#pages .spread").first().waitFor({ timeout: 90000 });
  assert.equal(await page.locator("#pages").getAttribute("aria-busy"), null);
  assert.equal(await page.locator("#page-ghost").isVisible(), false);
  assert.equal(await page.locator("#layout-busy").isVisible(), false);
  await page.locator("#pages blockquote").filter({ hasText: "ポジティブな行動" }).first().waitFor();

  const authorStyles = await page.locator("#pages .tb > p > strong").filter({ hasText: /^(オードリー・タン|E・グレン・ワイル)$/u })
    .evaluateAll(authors => authors.map(author => {
      const { fontSize, textAlign } = getComputedStyle(author.parentElement);
      return [fontSize, textAlign];
    }));
  assert.equal(authorStyles.length, 2);
  assert.deepEqual(authorStyles[0], authorStyles[1]);
  assert.equal(await page.locator("#pages figcaption").filter({ hasText: "図 5-7-A Gitcoin" }).count(), 1);
  assert.equal(await page.locator("#pages .tb .figure-source").filter({ hasText: "出典：アプリケーションからの画面キャプチャ" }).count(), 1);

  const breaks = () => page.locator("#pages > .spread > .page").evaluateAll(pages => pages.map(sheet => {
    const body = sheet.querySelector(".tb").textContent;
    return [body.slice(0, 32), body.slice(-32), body.length, sheet.querySelector(".fn").textContent];
  }));
  const baseline = await breaks();
  assert.ok(baseline.length >= 299, `日本語版全文のページ数: ${baseline.length}`);
  assert.equal(await page.locator("#pages .footnote").evaluateAll(notes =>
    notes.filter(note => note.scrollWidth > note.clientWidth + 1).length), 0);
  const originalAnchor = await page.evaluate(async () => {
    const { pageAnchor } = await import("/src/preview/anchor.js");
    const view = document.getElementById("view");
    const sheet = [...document.querySelectorAll("#pages .spread > .page:first-child")].find(page =>
      Number(page.dataset.pageNumber) > 120 &&
      page.querySelector(".tb > :first-child")?.matches("p:not(.paragraph-continuation)"));
    view.scrollTop += sheet.getBoundingClientRect().top - view.getBoundingClientRect().top - 18;
    await new Promise(requestAnimationFrame);
    return pageAnchor(sheet, view);
  });
  const oldCount = await page.locator("#page-count").textContent();
  await page.locator("#setting-mt").fill("28");
  await page.locator("#setting-mt").blur();
  await page.locator("#layout-busy").waitFor();
  assert.deepEqual(await breaks(), baseline);
  assert.equal(await page.locator("#print-button").isDisabled(), true);
  assert.equal(await page.locator("#page-count").textContent(), oldCount);
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.equal(await page.locator("#layout-busy").isVisible(), false);
  const anchoredTop = await page.locator('#pages .tb > [data-source-block="' + originalAnchor.block + '"]').first().evaluate(
    element => element.getBoundingClientRect().top - document.getElementById("view").getBoundingClientRect().top);
  assert.ok(Math.abs(anchoredTop - originalAnchor.y) <= 2, `reading position ${originalAnchor.y} → ${anchoredTop}`);
  for (const factor of [.39, .58]) {
    await page.evaluate(target => {
      const wrap = document.getElementById("preview-wrap");
      const current = Number(wrap.style.getPropertyValue("--zoom-scale"));
      document.getElementById("view").dispatchEvent(new WheelEvent("wheel", {
        ctrlKey: true, deltaY: -Math.log(target / current) * 100, cancelable: true,
      }));
    }, factor);
    const margin = page.locator("#setting-mt");
    for (const top of ["28", "27"]) {
      await margin.fill(top);
      await margin.blur();
      await page.waitForFunction(() => !document.getElementById("print-button").disabled);
    }
    await page.waitForFunction(() => !document.getElementById("print-button").disabled);
    assert.equal(await page.locator("#zoom-value").textContent(), Math.round(factor * 100) + "%");
    assert.deepEqual(await breaks(), baseline);
  }
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator("#pages").evaluate(root => getComputedStyle(root).transform), "none");
  assert.deepEqual(await breaks(), baseline);

  const splitEndLines = () => page.locator("#pages .tb > p.paragraph-split[data-justify-end]:last-child").evaluateAll(paragraphs =>
    paragraphs.map(paragraph => getComputedStyle(paragraph).textAlignLast));
  const a4 = await splitEndLines();
  assert.ok(a4.length > 0 && a4.every(alignment => alignment === "justify"));
  const shortContinuations = await page.locator("#pages .tb > p.paragraph-continuation:not(.paragraph-split)")
    .evaluateAll(lines => lines.filter(line => {
      if (line.offsetHeight >= 1.5 * parseFloat(getComputedStyle(line).lineHeight)) return false;
      const range = document.createRange();
      range.selectNodeContents(line);
      return range.getBoundingClientRect().width + 1 < line.getBoundingClientRect().width / 3;
    }).length);
  assert.equal(shortContinuations, 0);

  await page.emulateMedia({ media: "screen" });
  await page.locator("#setting-paper").selectOption("Kindle");
  await page.waitForFunction(
    () => !document.querySelector("#print-button").disabled &&
      document.querySelector("#pages .page").style.getPropertyValue("--paper-width") === "107mm",
    null, { timeout: 90000 },
  );
  const kindle = await splitEndLines();
  assert.ok(kindle.length > 0 && kindle.every(alignment => alignment === "justify"));
  assert.equal(await page.locator("#pages .pn").count(), 0);
  assert.ok(await page.locator("#pages .footnote").count() > 0);
  await chooseSetting(page, "cover", "yes");
  await page.locator("#pages .cover-title").waitFor({ state: "attached", timeout: 90000 });
  await page.locator("#view").evaluate(view => { view.scrollTop = 0; });
  await page.locator("#pages .cover-title").waitFor();
  assert.equal(await page.locator("#pages .cover-title").textContent(), "Plurality");
  assert.equal(await page.locator("#pages .cover-author").textContent(), "E・グレン・ワイル、オードリー・タンと ⿻ コミュニティ");
  await chooseSetting(page, "toc", "yes");
  const printedContents = page.locator("#pages [data-generated-contents]");
  await printedContents.first().waitFor({ timeout: 90000 });
  assert.ok(await printedContents.count() > 1);
  assert.ok((await printedContents.locator(".printed-toc-page").allTextContents()).every(number => Number(number) > 1));
  const leaders = await printedContents.locator(".printed-toc-entry").evaluateAll(entries => entries.map(entry => {
    const [, leader, number] = entry.children;
    return {
      digits: number.textContent.length,
      width: leader.offsetWidth,
      gap: number.getBoundingClientRect().left - leader.getBoundingClientRect().right,
      dots: getComputedStyle(leader, "::before").content.startsWith('"···'),
      numeric: getComputedStyle(number).fontVariantNumeric,
    };
  }));
  assert.ok([1, 2, 3].every(digits => leaders.some(leader => leader.digits === digits)));
  assert.ok(leaders.every(leader => leader.width > 0 && leader.gap > 0 && leader.dots && leader.numeric === "tabular-nums"));
  assert.ok(leaders.every(leader => Math.abs(leader.gap - leaders[0].gap) < .1));
});

test("日本語と英語の全文を連続操作して同じ組版に戻せる", fullLibraryOnly, async t => {
  const server = pageServer({ localEditions: true }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const names = { ja: "日本語", en: "English" };

  for (const language of Object.keys(names)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
    const changeLanguage = async chosen => {
      await page.locator("#language").click();
      await page.getByRole("menuitemradio", { name: names[chosen], exact: true }).click();
    };
    if (language !== "ja") await changeLanguage(language);
    await page.locator('[data-sample="' + language + '"]').click();
    await page.locator("#pages .spread").first().waitFor({ timeout: 90000 });
    const settled = () => page.waitForFunction(() => !document.getElementById("print-button").disabled, undefined, { timeout: 90000 });
    const starts = () => page.locator("#pages .page .tb").evaluateAll(bodies => bodies.map(body => body.textContent.trimStart().slice(0, 48)));
    const baseline = await starts();
    assert.ok(baseline.length > 100, language);
    const missing = await page.evaluate(async language => {
      const { loadPlurality } = await import("/src/plurality.js");
      const { parseMarkdown } = await import("/src/markdown.js");
      const { blocks } = parseMarkdown((await loadPlurality(language)).source, { mode: "markdown" });
      const normalize = node => {
        const copy = node.cloneNode(true);
        for (const ref of copy.querySelectorAll("[data-footnote]")) ref.textContent = ref.dataset.footnote;
        // Joined readings move behind their word, so compare the text and the readings apart.
        const readings = [...copy.querySelectorAll("rt")].map(reading => { reading.remove(); return reading.textContent; });
        return [copy.textContent, readings.join("")].map(text => text.replace(/[\s\u2060]/gu, ""));
      };
      const placed = new Map();
      const blocksOnPaper = "#pages .spread .tb [data-source-block]";
      for (const node of document.querySelectorAll(blocksOnPaper)) {
        const index = Number(node.dataset.sourceBlock);
        const [text, readings] = placed.get(index) ?? ["", ""];
        const [moreText, moreReadings] = normalize(node);
        placed.set(index, [text + moreText, readings + moreReadings]);
      }
      const template = document.createElement("template");
      return blocks.flatMap((block, index) => {
        if (["figure", "table"].includes(block.type)) return [];
        template.innerHTML = block.html;
        return normalize(template.content).join("\n") === (placed.get(index) ?? ["", ""]).join("\n") ? [] : [index];
      });
    }, language);
    assert.deepEqual(missing, [], language + " manuscript blocks across all pages");

    const zoom = factor => page.evaluate(target => {
      const current = Number(document.getElementById("preview-wrap").style.getPropertyValue("--zoom-scale"));
      document.getElementById("view").dispatchEvent(new WheelEvent("wheel", {
        ctrlKey: true, deltaY: -100 * Math.log(target / current), cancelable: true,
      }));
    }, factor);
    await zoom(.2);
    assert.equal(await page.locator("#zoom-value").textContent(), "20%");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#pages .spread[data-active]").waitFor();
    await zoom(2);
    assert.equal(await page.locator("#zoom-value").textContent(), "200%");
    assert.deepEqual(await starts(), baseline, language);

    await page.setViewportSize({ width: 1100, height: 820 });
    const choosePaper = (paper, top) => page.evaluate(({ paper, top }) => {
      const size = document.getElementById("setting-paper");
      size.value = paper;
      size.dispatchEvent(new Event("change"));
      const margin = document.getElementById("setting-mt");
      margin.value = top;
      margin.dispatchEvent(new Event("change"));
    }, { paper, top });
    await changeLanguage(language === "ja" ? "en" : "ja");
    await choosePaper("A3", 31);
    await settled();
    assert.notEqual((await starts()).length, baseline.length, language);
    // Restore the untouched template before switching back. An edited template follows neither language automatically.
    await choosePaper("A4", 27);
    await settled();
    await changeLanguage(language);
    await settled();
    assert.deepEqual(await starts(), baseline, language);
    await page.close();
  }
});

/** Text whose last line does not stand on the rows of its page. Runs in the browser. */
function textLinesOffRows(areas) {
  const off = [];
  let total = 0;
  for (const area of areas) {
    const row = parseFloat(getComputedStyle(area).lineHeight);
    for (const text of area.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6")) {
      if (text.closest("figure, table, pre, .figure-source") || text.querySelector("figure, table, pre, .katex-display")) continue;
      total++;
      const past = (text.offsetTop + text.offsetHeight - area.offsetTop) % row;
      if (Math.min(past, row - past) > 1.5) off.push(text.textContent.slice(0, 20));
    }
  }
  return { off, total };
}

test("見出し・引用・リスト・図・表・コード・数式・ルビのあとも、本文の行は同じ高さにそろう", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const text = "# 章\n\n" + Array.from({ length: 6 }, (_, i) => ["本文。".repeat(20 + i), "## 二", "本文。", "### 三", "本文。", "#### 四", "本文。",
    "> 引用。\n> 二行目。", "本文。", "- 一つ\n- 二つ", "本文。", "```\ncode\ncode\n```", "本文。", "| あ | い |\n|---|---|\n| 1 | 2 |", "本文。",
    "$$\n\\frac{a}{b}\n$$", "本文。", "<ruby>玉山<rt>ぎょくざん</rt></ruby>の本文。", "本文。", "![図の説明](sample:figure-1)", "本文。"].join("\n\n")).join("\n\n");
  await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await page.waitForFunction(() => document.querySelectorAll("#pages .tb").length > 3 && !document.querySelector("#print-button").disabled);
  const { off, total } = await page.locator("#pages .tb").evaluateAll(textLinesOffRows);
  assert.ok(total > 80, String(total));
  assert.deepEqual(off, []);
});

test("章の最後の1行だけが次のページに出そうなときは、前のページを1行のばして収める", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const pages = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const compose = async (count, bottom) => (await paginateMarkdown(document.getElementById("pages"),
      parseMarkdown(Array.from({ length: count }, (_, i) => (i + 1) + "行目。").join("\n\n"), { mode: "markdown" }),
      { width: 148, height: 210, margins: [20, bottom, 20, 20] })).map(sheet => sheet.querySelectorAll(".tb > p").length);
    const [full] = await compose(60, 30);
    const [narrow] = await compose(60, 15);
    return { full, one: await compose(full + 1, 30), two: await compose(full + 2, 30), narrow, nearNumber: await compose(narrow + 1, 15) };
  });
  assert.deepEqual(pages.one, [pages.full + 1]);
  assert.deepEqual(pages.two, [pages.full, 2]);
  assert.deepEqual(pages.nearNumber, [pages.narrow, 1]);
});

test("公開版の全章でどの行も同じ高さにそろい、大きな空きがなく、サンプルとファイル入力の紙面が一致する", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const manifest = JSON.parse(await readFile(path.join(root, "samples/plurality-index.json")));
  const measureGaps = await readFile(path.join(root, "docs/design/page-break/gaps.js"), "utf8");
  for (const [language, edition] of Object.entries(manifest).filter(([language]) => language !== "de")) {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
    if (language !== "ja") {
      await page.locator("#language").click();
      await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
    }
    const outside = [];
    page.on("request", request => {
      if (/^https?:/u.test(request.url()) && !request.url().startsWith("http://127.0.0.1:")) outside.push(request.url());
    });
    const settled = () => page.waitForFunction(() => !document.getElementById("print-button").disabled, undefined, { timeout: 90000 });
    const paper = () => page.locator("#pages .page").evaluateAll(pages => pages.map(page => {
      const copy = page.cloneNode(true);
      for (const image of copy.querySelectorAll(".tb figure img")) image.removeAttribute("src");
      return copy.innerHTML;
    }));
    await page.locator('[data-sample="' + language + '"]').click();
    await page.locator("#pages .page").first().waitFor({ state: "attached", timeout: 90000 });
    await settled();
    const showSheets = await page.addStyleTag({ content: "#pages .spread { display: flex !important; }" });
    await page.evaluate(measureGaps);
    const gaps = await page.evaluate(() => window.stats().filter(({ gap, why }) =>
      gap >= 8 && why !== "章の終わり" && why !== "本の終わり"));
    assert.deepEqual(gaps, [], language + " pages with at least eight lines of blank space");
    const offRows = await page.locator("#pages .tb").evaluateAll(textLinesOffRows);
    assert.ok(offRows.total > 1000 && offRows.off.length <= 4, JSON.stringify(offRows));
    assert.equal(await page.locator("#pages .markdown-page-overflow").count(), 0);
    const manuscriptSymbols = await page.locator("#pages .tb > *, #pages .fn .footnote > div").evaluateAll((blocks, lang) =>
      blocks.flatMap(block => {
        const copy = block.cloneNode(true);
        // A URL can continue onto another page without its scheme.
        for (const node of copy.querySelectorAll("code, .katex, a.url")) node.remove();
        const printed = copy.textContent.replace(/https?:\/\/[ \t]*[^\s<>"〕]+/gu, "");
        const marker = /<\/?span\b|[_*]|\d\^\d/u.exec(printed);
        return marker ? [{ page: block.closest(".page").dataset.pageNumber, marker: marker[0] }] : [];
      }), language);
    assert.deepEqual(manuscriptSymbols, [], language + " stray manuscript markup in print");
    assert.equal(await page.locator("#pages .fn em").filter({ hasText: "Stanford Institute for Economic Policy Research (SIEPR) Working Paper" }).count(), 1);
    if (language === "en") {
      const powers = await page.locator("#pages .tb p").filter({ hasText: "fifth-degree relationships" }).locator("sup:not([data-footnote])").allTextContents();
      assert.deepEqual(powers, ["2", "3", "4", "5"]);
    }
    if (language !== "ja") {
      const hyphens = page.locator("#pages .page-break-hyphen");
      assert.ok(await hyphens.count() > 0, language + " preserves real hyphenation at page breaks");
      const wrongBreaks = await hyphens.evaluateAll(marks => marks.map(mark => mark.previousSibling?.textContent?.match(/\S+$/u)?.[0] ?? "")
        .filter(start => /^(?:mill|inv|hum|cann|supp|comp|inf)$/u.test(start)));
      assert.deepEqual(wrongBreaks, [], language + " breaks words where the browser breaks them");
      assert.equal(await hyphens.first().evaluate(mark => getComputedStyle(mark, "::after").content), '"‐"');
      const shortLines = await hyphens.evaluateAll(marks => marks.flatMap(mark => {
        const line = mark.closest(".paragraph-split");
        const rect = line.getBoundingClientRect();
        if (getComputedStyle(line).textAlign !== "justify" || mark.getBoundingClientRect().right >= rect.left + rect.width * .9) return [];
        return [mark.closest(".page").dataset.pageNumber];
      }));
      assert.deepEqual(shortLines, [], language + " hyphenated fragments still fill their lines");
    }
    await showSheets.evaluate(style => style.remove());
    await chooseSetting(page, "cover", "yes");
    await chooseSetting(page, "toc", "yes");
    await settled();
    const expected = await paper();
    const figureCount = await page.locator("#pages .tb figure img").count();
    assert.ok(expected.length > 100 && figureCount > 30, language);

    const chapters = await Promise.all(edition.chapters.map(({ file }) => readFile(path.join(root, file), "utf8")));
    await page.locator("#file-input").setInputFiles({
      name: "Plurality.md", mimeType: "text/markdown", buffer: Buffer.from(chapters.join("\n\n")),
    });
    await page.waitForFunction(() => document.getElementById("document-filename").textContent === "Plurality.md");
    await settled();
    await chooseSetting(page, "cover", "yes");
    await chooseSetting(page, "toc", "yes");
    const files = await Promise.all(Object.entries(edition.figures).map(async ([url, file]) => ({
      name: decodeURIComponent(path.posix.basename(new URL(url).pathname)),
      mimeType: contentTypes[path.extname(file)], buffer: await readFile(path.join(root, file)),
    })));
    await page.locator("#image-input").setInputFiles(files);
    await page.waitForFunction(count => document.querySelectorAll('#pages .tb figure img[src^="blob:"]').length === count,
      figureCount, { timeout: 90000 });
    await settled();
    const actual = await paper();
    assert.equal(actual.length, expected.length, language + " page count");
    for (let i = 0; i < expected.length; i++) {
      if (actual[i] === expected[i]) continue;
      const actualCharacters = [...actual[i]];
      const expectedCharacters = [...expected[i]];
      const difference = expectedCharacters.findIndex((character, j) => character !== actualCharacters[j]);
      const offset = difference === -1 ? expectedCharacters.length : difference;
      const excerpt = characters => characters.slice(Math.max(0, offset - 50), offset + 65).join("");
      assert.equal(excerpt(actualCharacters), excerpt(expectedCharacters), language + " page " + (i + 1));
    }
    assert.deepEqual(outside, []);
    await page.close();
  }
});

test("開いた原稿は再開でき、貼り付けでは入れ替わらず、組版チェックの見本は自動で開かない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const origin = "http://127.0.0.1:" + server.address().port;
  await page.goto(origin + "/index.html");
  assert.equal(await page.locator("#welcome [data-check-sample]").count(), 0);
  assert.equal(await page.locator("#welcome [data-sample]").count(), 2);
  assert.equal(await page.locator(".welcome-picture .welcome-file").count(), 1);
  assert.equal(await page.locator(".welcome-about time").count(), 0);
  assert.equal(await page.locator(".welcome-about h2 > span").evaluate(mark =>
    getComputedStyle(mark).color === getComputedStyle(mark.parentElement).color), true);
  for (const [language, code, alt, sampleLabel, stylesheetText] of [
    ["English", "en", "Example of a finished page", "Typeset Plurality", "Polytype uses .ulss, the Ulysses style format"],
    ["日本語", "ja", "組み上がったページの例", "『Plurality』を組む", "スタイルシートは、Ulysses と同じ .ulss です。"],
  ]) {
    await page.locator("#language").click();
    await page.getByRole("menuitemradio", { name: language, exact: true }).click();
    const previewLabel = await page.locator("#welcome .preview-label").isVisible();
    assert.equal(await page.locator(".welcome-intro").innerText(), previewLabel ? "Polytype.Preview" : "Polytype.");
    assert.equal(await page.locator(".welcome-about ol > li").count(), 3);
    assert.equal(await page.locator('[data-text="welcomeTryPlurality"]').textContent(), sampleLabel);
    assert.ok((await page.locator('[data-text="welcomeWhat"]').textContent()).includes(stylesheetText));
    const picture = page.locator(".welcome-picture img");
    assert.match(await picture.getAttribute("src"), new RegExp("/page-" + code + "\\.png$"));
    assert.equal(await picture.getAttribute("alt"), alt);
  }
  assert.equal(await page.locator("#welcome-paste, #paste-button, #paste-dialog").count(), 0);
  await page.locator("#file-input").setInputFiles({
    name: "再開.md", mimeType: "text/markdown", buffer: Buffer.from("# 再開の確認\n\nここに本文を入れます。"),
  });
  await page.locator("#pages").getByRole("heading", { name: "再開の確認", exact: true }).waitFor();
  await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "# 貼り付け");
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  await page.reload();
  await page.locator("#pages").getByRole("heading", { name: "再開の確認", exact: true }).waitFor();
  for (const [language, menuLabel, heading, noteParagraph] of [
    ["ja", "日本語", "組版チェック用サンプル", "これは同じ注の二つ目の段落です。"],
    ["en", "English", "Typesetting check sample", "This is the second paragraph of the same note."],
  ]) {
    await page.locator("#language").click();
    await page.getByRole("menuitemradio", { name: menuLabel, exact: true }).click();
    await page.locator("#document-name").click();
    assert.equal(await page.locator("#srcpane #reopen").isVisible(), true);
    await page.keyboard.press("Escape");
    const openSample = async () => {
      await page.evaluate(() => document.getElementById("library-dialog").showModal());
      await page.locator(`#library-dialog [data-check-sample="${language}"]`).click();
    };
    await openSample();
    if (language === "ja") {
      const replace = page.locator("#replace-dialog");
      await replace.waitFor();
      assert.ok((await replace.locator("#replace-names").textContent()).includes("再開.md"));
      await replace.locator("[data-dismiss]").click();
      assert.equal(await page.locator("#document-filename").textContent(), "再開.md");
      await openSample();
      await replace.locator("#replace-confirm").click();
    }
    await page.locator("#pages").getByRole("heading", { name: heading, exact: true }).waitFor();
    assert.equal(await page.locator("#pages").getAttribute("lang"), language);
    assert.equal(await page.locator("#srcpane").isVisible(), false);
    const suffix = language === "ja" ? "" : "." + language;
    assert.equal(await page.locator(`#pages img[src$="/samples/figure-1${suffix}.svg"]`).count(), language === "ja" ? 2 : 1);
    const notes = (await page.locator("#pages .fn").allTextContents()).join("");
    assert.ok(notes.includes(noteParagraph), notes);
    assert.equal(await page.locator("#pages .tb").getByText(noteParagraph, { exact: true }).count(), 0);
  }
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.locator("#welcome").isVisible(), true);
  assert.equal(await page.locator("#workbench").isVisible(), false);
  assert.equal(await page.locator("#pages .spread").count(), 0);
});

test("Plurality は自動で開かず、自分の原稿とスタイルは再開できる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
    await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
    await page.evaluate(async () => {
      const { saveSession } = await import("/src/storage.js");
      saveSession({ settings: { mt: 32 } });
    });
    await page.reload();
    await page.locator('[data-sample="ja"]').click();
    const ghost = page.locator("#page-ghost");
    await ghost.waitFor();
    const paper = await ghost.boundingBox();
    assert.ok(Math.abs(paper.height / paper.width - 297 / 210) < .01);
    assert.match(await ghost.evaluate(node => getComputedStyle(node, "::before").backgroundImage), /page-ghost\.svg/u);
    await page.waitForFunction(() => document.querySelector("#pages > .spread") && !document.getElementById("print-button").disabled);
    assert.equal(await page.locator("#document-filename").textContent(), "Plurality");
    assert.equal(await ghost.isVisible(), false);

    const bookRequests = [];
    page.on("request", request => {
      if (/\/library\/plurality|\/samples\/plurality-index\.json/u.test(new URL(request.url()).pathname)) bookRequests.push(request.url());
    });
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.locator("#welcome").isVisible(), true);
    assert.equal(await page.locator("#workbench").isVisible(), false);
    assert.deepEqual(bookRequests, []);

    await page.locator("#file-input").setInputFiles({ name: "手元の原稿.md", mimeType: "text/markdown",
      buffer: Buffer.from("# 手元の原稿\n\n自分で用意した本文です。") });
    const heading = page.locator("#pages h1").filter({ hasText: "手元の原稿" });
    await heading.waitFor();
    assert.equal(await page.locator("#setting-mt").inputValue(), "32");
    await page.reload();
    await heading.waitFor();
    assert.equal(await page.locator("#setting-mt").inputValue(), "32");
    await page.close();
  }
});

test("ウェルカムの説明と動きは初回だけで、2回目からは入り口だけにする", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html?test");
  await page.locator(".welcome-picture.is-setting").waitFor();
  assert.equal(await page.locator(".welcome-about").isVisible(), true);
  assert.equal(await page.getByRole("button", { name: "もう一度動かす" }).count(), 0);
  const mobileNotice = page.locator("#mobile-notice");
  assert.equal(await mobileNotice.isVisible(), true);
  assert.ok(await mobileNotice.evaluate(notice => {
    const { left, right, top } = notice.getBoundingClientRect();
    const header = document.querySelector(".site-header");
    return left >= 0 && right <= innerWidth && top >= header.getBoundingClientRect().bottom;
  }));
  await page.locator("#language").click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  await page.locator('.setting-source[lang="en"]').waitFor();
  await page.locator("#file-input").setInputFiles({
    name: "Page.md", mimeType: "text/markdown", buffer: Buffer.from("# Page\n\nA sample paragraph."),
  });
  await page.locator("#pages .tb h1").waitFor();
  assert.equal(await page.locator(".welcome-picture .setting").count(), 0);
  assert.equal(await mobileNotice.isVisible(), true);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("polytype.session.v1"));
    delete state.manuscript;
    state.mobileNotice = false; // A dismissal stored by an earlier version.
    localStorage.setItem("polytype.session.v1", JSON.stringify(state));
  });
  await page.reload();
  await page.locator("#drop-area").waitFor();
  for (const part of [".welcome-picture", ".welcome-about"]) assert.equal(await page.locator(part).isVisible(), false);
  assert.equal(await page.locator("#welcome [data-sample]").first().isVisible(), true);
  assert.equal(await page.locator(".welcome-picture .setting").count(), 0);
  assert.equal(await mobileNotice.isVisible(), true);
  await page.locator("#mobile-dismiss").click();
  assert.equal(await mobileNotice.isVisible(), false);
  await page.reload();
  await page.locator("#drop-area").waitFor();
  assert.equal(await mobileNotice.isVisible(), true);
});

test("JavaScript の読み込みが失敗しても、3秒で最初の画面が表示される", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  let blocked = false;
  await page.route("**/src/app.js", route => {
    blocked = true;
    return route.abort();
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  assert.equal(blocked, true);
  const uninitialized = page.locator("#welcome[data-preparing]");
  assert.equal(await uninitialized.evaluate(element => getComputedStyle(element).animationDelay), "3s");
  await uninitialized.getByRole("heading", { name: /^Polytype\./u }).waitFor({ timeout: 8000 });
  await uninitialized.getByRole("button", { name: "ファイルを選ぶ" }).waitFor();
});

test("章名は章の続きの紙に出て、表示と揃えを改ページせず変えられる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const paragraph = "この段落を何度か続けて配置し、章の途中の紙まで組版します。".repeat(16);
  const source = ["章より前の本文。", "# <ruby>光<rt>ひかり</rt></ruby>の章[^name]",
    ...Array(4).fill(paragraph), "# 次の章", "次の章の本文。", "[^name]: 章題の注。"].join("\n\n");
  await page.locator("#file-input").setInputFiles({ name: "光.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  const sheets = page.locator("#pages .page");
  const heads = page.locator("#pages .running-head");
  await heads.first().waitFor({ state: "attached" });
  assert.ok(await heads.count() > 0);
  assert.ok((await heads.allTextContents()).every(name => name === "光の章"));
  assert.equal(await sheets.first().locator(".running-head").count(), 0);
  assert.equal(await sheets.filter({ has: page.locator(".tb > h1") }).locator(".running-head").count(), 0);
  assert.equal(await heads.first().getAttribute("aria-hidden"), "true");
  await page.evaluate(() => { window.originalHead = document.querySelector(".running-head"); });
  const alignments = () => page.evaluate(() => [".running-head", ".pn"].map(selector =>
    [...new Set([...document.querySelectorAll("#pages " + selector)].map(node => getComputedStyle(node).textAlign))]));
  await chooseSetting(page, "hda", "right");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.deepEqual(await alignments(), [["right"], ["center"]]);
  await chooseSetting(page, "pna", "left");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.deepEqual(await alignments(), [["right"], ["left"]]);
  // Pressing the chosen button again takes the header off the paper.
  const headerChoice = () => page.locator("#setting-hda button").evaluateAll(buttons => buttons.map(button => button.getAttribute("aria-pressed")));
  await chooseSetting(page, "hda", "right");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.deepEqual(await headerChoice(), ["false", "false", "false"]);
  assert.equal(await heads.first().evaluate(head => getComputedStyle(head).display), "none");
  await page.reload();
  await heads.first().waitFor({ state: "attached" });
  assert.deepEqual(await headerChoice(), ["false", "false", "false"]);
  await page.evaluate(() => { window.originalHead = document.querySelector(".running-head"); });
  await chooseSetting(page, "hda", "left");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.deepEqual(await headerChoice(), ["true", "false", "false"]);
  assert.deepEqual(await alignments(), [["left"], ["left"]]);
  await page.emulateMedia({ media: "print" });
  assert.equal(await heads.first().isVisible(), true);
  assert.equal(await heads.first().evaluate(head => head === window.originalHead), true);
  await page.emulateMedia({ media: "screen" });
  await page.locator("#setting-paper").selectOption("Kindle");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.equal(await heads.count(), 0);
});

test("設定パネルは原稿にあるものだけを出し、親を入れると子が出る", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const open = async (name, text) => {
    await page.locator("#file-input").setInputFiles({ name, mimeType: "text/markdown", buffer: Buffer.from(text) });
    await page.locator("#pages .tb").first().filter({ hasText: text.match(/[ぁ-ん一-龠]{2,}/u)[0] }).waitFor();
    await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  };
  const shown = () => page.locator("#controls > fieldset:not([hidden]) > div")
    .evaluateAll(rows => rows.map(node => node.id.replace("settings-group-", "")));
  const always = ["paperGroup", "bookbinding", "margins", "body", "headings"];
  await open("少ない.md", "# 少ない\n\n本文だけです。");
  assert.deepEqual(await shown(), [...always, "header", "footer"]);
  assert.equal(await page.locator("#setting-h1").isVisible(), true);
  assert.equal(await page.locator("#setting-h2").isVisible(), false);
  assert.equal(await page.locator("#heading-details").isVisible(), false);

  const alignment = page.locator("#setting-hda");
  assert.equal(await alignment.isVisible(), true);
  assert.equal(await page.locator("#setting-hd").count(), 0);

  await open("多い.md", "# 多い\n\n### 小見出し\n\n**強調**と[リンク](https://example.com)と$x^2$、註[^a]。\n\n> 引用\n\n[^a]: 註の文。");
  assert.deepEqual(await shown(), [...always, "emphasis", "quoteGroup", "links", "maths", "notes", "header", "footer"]);
  await page.locator("#heading-details summary").click();
  assert.equal(await page.locator("#setting-h3").isVisible(), true);
  assert.equal(await page.locator("#setting-h4").isVisible(), false);
  await page.locator("#notes-details summary").click();
  assert.equal(await page.locator("#setting-dw").isVisible(), true);
  await page.locator("#setting-dl").fill("0");
  await page.locator("#setting-dl").blur();
  assert.equal(await page.locator("#setting-dw").isVisible(), false);
  assert.equal(await page.locator("#setting-dp").isVisible(), false);

  // The body rows under "Details" are read by their own state, as the details stay closed.
  const offered = key => page.locator(`[data-setting="${key}"]`).evaluate(row => !row.closest("[hidden]"));
  const mark = () => page.locator("#controls legend code").filter({ hasText: "*" }).textContent();
  assert.equal(await mark(), "**");
  await open("コード.md", "## コード\n\n本文と`code`と*形*。");
  assert.deepEqual(await shown(), ["paperGroup", "bookbinding", "margins", "body", "headings", "emphasis", "code", "footer"]);
  assert.equal(await mark(), "*");
  assert.deepEqual(await Promise.all(["latinFont", "hyph", "toc", "cover"].map(offered)), [false, false, true, true]);
  await open("段落.md", "本文だけで、見出しも欧文もない。");
  assert.deepEqual(await shown(), ["paperGroup", "bookbinding", "margins", "body", "footer"]);
  assert.deepEqual(await Promise.all(["latinFont", "hyph", "toc", "cover"].map(offered)), [false, false, false, true]);
  await open("欧文.md", "# 欧文\n\n本文の中の word と[リンク](https://example.com)と`code`、[`url`](https://example.com)。");
  assert.deepEqual(await Promise.all(["latinFont", "hyph", "toc"].map(offered)), [true, true, true]);
  const inksAre = (link, code) => page.waitForFunction(colors => ["p a", "p code"].every((selector, index) =>
    getComputedStyle(document.querySelector("#pages " + selector)).color === colors[index]), [link, code]);
  await page.locator('[data-setting="cc"] [data-color="purple"]').click();
  await inksAre("rgb(0, 0, 0)", "rgb(94, 64, 157)");
  await page.locator('[data-setting="blue"] [data-color="blue"]').click();
  await inksAre("rgb(32, 94, 166)", "rgb(94, 64, 157)");
  assert.equal(await page.locator("#pages .tb a code").evaluate(code => getComputedStyle(code).color), "rgb(32, 94, 166)");

  await open("注つき.md", "補足のある本文[^注]と数式 $x^2$。\n\n[^注]: 日本語だけの注。");
  assert.deepEqual(await Promise.all(["latinFont", "hyph"].map(offered)), [false, false]);
  await open("数字.md", "数字は１２です。");
  assert.deepEqual(await Promise.all(["latinFont", "hyph"].map(offered)), [true, true]);

  await open("控え.md", "保存した原稿。");
  await page.evaluate(async () => {
    const { loadSession, saveSession } = await import("/src/storage.js");
    const session = loadSession();
    session.manuscript.toc = true;
    session.settings.latinFont = "Times New Roman";
    saveSession(session);
  });
  await page.reload();
  await page.locator("#pages .tb p").filter({ hasText: "保存した原稿。" }).waitFor();
  assert.deepEqual(await Promise.all(["latinFont", "hyph", "toc"].map(offered)), [true, false, true]);
  await page.locator("#setting-latinFont").selectOption("inherit");
  await chooseSetting(page, "toc", "no");
  assert.deepEqual(await Promise.all(["latinFont", "hyph", "toc"].map(offered)), [false, false, false]);
});

test("横に長い独立した数式は式番号と一緒に版面に収まる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const layout = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const expression = "x_1+x_2+".repeat(16) + "x_{33}";
    const source = "短い式 $a+b$。[^note]\n\n$$" + expression + "\\tag{1}$$\n\n[^note]: 補足。\n\n    $$" + expression + "\\tag{2}$$";
    const root = document.getElementById("pages");
    await paginateMarkdown(root, parseMarkdown(source, { mode: "markdown" }), {
      width: 95, height: 80, margins: [6, 6, 5, 5],
    });
    return [...root.querySelectorAll(".katex-display")].map(formula => {
      const frame = formula.getBoundingClientRect();
      const html = formula.querySelector(".katex-html");
      const bases = [...html.querySelectorAll(":scope > .katex-base")].map(base => base.getBoundingClientRect());
      const tag = html.querySelector(".katex-tag").getBoundingClientRect();
      return {
        scale: Number.parseFloat(formula.style.fontSize),
        fits: bases.every(base => base.left >= frame.left - 1 && base.right < tag.left) && tag.right <= frame.right + 1,
      };
    });
  });
  assert.equal(layout.length, 2);
  assert.ok(layout.every(item => item.scale > 0 && item.scale < 100 && item.fits), JSON.stringify(layout));
});

test("版面の上で分数を切らず、数式の前後の空きを変えられる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const source = "$$\\frac{a+b}{c+d}$$\n\n二つ目の式を組みます。\n\n$$x + y = z$$";
  await page.locator("#file-input").setInputFiles({ name: "数式.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  const formulas = page.locator("#pages .tb > .katex-display");
  await formulas.first().waitFor();
  const leading = page.locator("#setting-lh");
  await leading.fill("170");
  await leading.blur();
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  const metrics = () => formulas.evaluateAll(items => items.map(formula => {
    const glyphs = [...formula.querySelectorAll(".katex-html .vlist .mord, .katex-html .katex-mord")];
    const clipped = glyphs.some(glyph => glyph.getBoundingClientRect().top < formula.parentElement.getBoundingClientRect().top - 0.5);
    const style = getComputedStyle(formula);
    return { marginTop: parseFloat(style.marginTop), marginBottom: parseFloat(style.marginBottom), glyphs: glyphs.length, clipped };
  }));
  const [pageTop, following] = await metrics();
  assert.ok(pageTop.glyphs > 0 && pageTop.marginTop > 0 && !pageTop.clipped, JSON.stringify(pageTop));
  assert.ok(Math.abs(following.marginTop - 10 * 4 / 3) < 0.1);
  const gap = page.locator("#setting-mathGap");
  await gap.fill("18");
  await gap.blur();
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  const [updatedTop, updatedFollowing] = await metrics();
  assert.equal(updatedTop.marginTop, pageTop.marginTop);
  assert.equal(updatedTop.clipped, false);
  assert.equal(updatedFollowing.marginTop, 24);
  assert.equal(updatedFollowing.marginBottom, 24);
});

test("選んだページの原文をツールバーから読み、用紙を移動できる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const first = "# 第一頁\n\n最初の紙面です。";
  const second = "# 第二頁\n\n**原稿の記号**はそのまま見えます。[^note]\n\n[^note]: 注の本文です。";
  const third = "# 第三頁\n\n向かい側の紙面です。";
  await page.locator("#file-input").setInputFiles({ name: "原文の確認.md", mimeType: "text/markdown",
    buffer: Buffer.from([first, second, third].join("\n\n")) });
  const secondHeading = page.locator("#pages").getByRole("heading", { name: "第二頁", exact: true });
  await secondHeading.waitFor();
  await secondHeading.click();
  assert.equal(await page.locator("#source-dialog").isVisible(), false);
  await page.locator("#page-source").click();
  assert.equal(await page.locator("#src").textContent(), second);
  await page.locator("#source-dialog [data-dismiss]").click();

  const view = page.locator("#view");
  await view.click({ position: { x: 10, y: 10 } });
  await page.keyboard.press("Meta+1");
  assert.equal(await page.locator("#zoom-value").textContent(), "100%");
  await page.keyboard.press("Meta+=");
  assert.equal(await page.locator("#zoom-value").textContent(), "125%");
  await view.evaluate(view => view.scrollTo(0, 0));
  const box = await view.boundingBox();
  for (const key of ["Space", "Shift"]) {
    const before = await view.evaluate(view => [view.scrollLeft, view.scrollTop]);
    await page.keyboard.down(key);
    assert.equal(await view.evaluate(view => getComputedStyle(view).cursor), "grab");
    await page.mouse.move(box.x + 240, box.y + 250);
    await page.mouse.down();
    assert.equal(await view.evaluate(view => getComputedStyle(view).cursor), "grabbing");
    await page.mouse.move(box.x + 160, box.y + 170);
    await page.mouse.up();
    await page.keyboard.up(key);
    const after = await view.evaluate(view => [view.scrollLeft, view.scrollTop]);
    assert.ok(after.every((position, i) => position > before[i]));
  }
  await page.locator("#setting-mt").focus();
  const zoom = await page.locator("#zoom-value").textContent();
  await page.keyboard.press("Meta+0");
  assert.equal(await page.locator("#zoom-value").textContent(), zoom);
  await page.locator("#setting-mt").blur();
  await page.keyboard.press("Meta+0");
  assert.equal(await page.locator("#zoom-real").getAttribute("aria-pressed"), "true");
});

test("各言語の目次、ページ数、倍率、印刷の案内が表示に合う", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  let documents = 0;
  const open = async source => {
    const name = `Preview-${++documents}.md`;
    await page.locator("#file-input").setInputFiles({ name, mimeType: "text/markdown", buffer: Buffer.from(source) });
    await page.waitForFunction(name => document.getElementById("document-filename").textContent === name &&
      !document.getElementById("print-button").disabled, name);
  };
  const printHint = page.locator('#print-dialog [data-text="printScale"] + [data-text="printBrowser"]');
  const guides = page.locator("#guides-toggle");
  for (const [language, toc, total, single, spread, browserHint] of [
    ["日本語", "目次", "全 1 ページ", "全体", "全体", "ほかのブラウザで開くと、改行やページ番号が変わることがあります。"],
    ["English", "Table of contents", "1 page", "Fit page", "Fit spread", "Line breaks and page numbers may change in another browser."],
  ]) {
    await page.locator("#language").click();
    await page.getByRole("menuitemradio", { name: language, exact: true }).click();
    await open("# Title\n\nFirst page.");
    assert.equal(await page.locator("#toc-toggle").getAttribute("aria-label"), { 日本語: "目次", English: "Contents" }[language]);
    assert.equal(await guides.getAttribute("title"), { 日本語: "枠線", English: "Guides" }[language]);
    const settings = page.locator("#panel-toggle");
    assert.equal(await settings.getAttribute("title"), { 日本語: "設定を隠す", English: "Hide settings" }[language]);
    await settings.click();
    assert.equal(await settings.getAttribute("aria-label"), { 日本語: "設定を出す", English: "Show settings" }[language]);
    await settings.click();
    assert.equal(await page.locator("#toc").getAttribute("aria-label"), toc);
    assert.equal(await page.locator("#page-count").textContent(), total);
    assert.equal(await page.locator("#zoom-real").textContent(), single);
    const pressed = await guides.getAttribute("aria-pressed");
    const label = await guides.getAttribute("aria-label");
    await guides.click();
    assert.notEqual(await guides.getAttribute("aria-pressed"), pressed);
    assert.equal(await guides.getAttribute("aria-label"), label);
    await chooseExport(page, "print-button");
    assert.ok((await page.locator("#print-summary").textContent()).endsWith(language === "日本語" ? "1ページ" : total));
    assert.equal(await printHint.innerText(), browserHint);
    await page.locator("#print-dialog [data-dismiss]").click();
    await open("# Title\n\nFirst page.\n\n# Second chapter\n\nSecond page.");
    assert.equal(await page.locator("#zoom-real").textContent(), spread);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(single => document.getElementById("zoom-real").textContent === single, single);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForFunction(spread => document.getElementById("zoom-real").textContent === spread, spread);
  }
});

test("短いページでも脚注は版面の下に揃い、指定した間隔を確保する", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await page.locator("#file-input").setInputFiles({ name: "注.md", mimeType: "text/markdown",
    buffer: Buffer.from("# 確認\n\n短い本文に注を付けます。[^1]\n\n[^1]: 注の本文です。") });
  const note = page.locator("#pages .fn:not(:empty)");
  await note.waitFor();
  const gap = () => note.evaluate(element => element.getBoundingClientRect().top - element.previousElementSibling.getBoundingClientRect().bottom);
  const bottom = () => note.evaluate(element => element.parentElement.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom);
  assert.ok(await gap() > 5);
  assert.ok(Math.abs(await bottom()) < 1);
  const aboveRule = page.locator("#setting-fnt");
  const showAboveRule = async () => {
    const details = page.locator("#notes-details");
    if (await details.getAttribute("open") === null) await details.locator("summary").click();
  };
  await showAboveRule();
  assert.equal(await aboveRule.inputValue(), "12");
  await aboveRule.fill("6");
  await aboveRule.blur();
  await page.reload();
  await note.waitFor();
  assert.equal(await aboveRule.inputValue(), "6");
  await page.locator("#template-name").click();
  await page.locator('#presets .preset[data-style-id="binder"]').click();
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.equal(await aboveRule.inputValue(), "12");
  const noteAlign = () => note.evaluate(node => getComputedStyle(node).textAlign);
  assert.equal(await noteAlign(), "justify");
  await chooseSetting(page, "fna", "left");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.equal(await noteAlign(), "left");
  await showAboveRule();
  await aboveRule.fill("0");
  await aboveRule.blur();
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.ok(Math.abs(await gap()) < 1);
  assert.ok(Math.abs(await bottom()) < 1);
  await page.emulateMedia({ media: "print" });
  assert.ok(Math.abs(await gap()) < 1);
  assert.ok(Math.abs(await bottom()) < 1);
});

test("上付き・下付きや註の番号があっても本文の行送りは同じ", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const result = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const manuscript = "同じ一行目。  \n二行目。  \n三行目。\n\n同じ一行目。[^note] H~2~O x^3^  \n二行目。  \n三行目。\n\n[^note]: 註の本文。";
    const root = document.getElementById("pages");
    await paginateMarkdown(root, parseMarkdown(manuscript, { mode: "markdown" }));
    const [plain, marked] = root.querySelectorAll(".tb > p");
    const leading = paragraph => {
      const range = document.createRange();
      range.selectNodeContents(paragraph.lastChild);
      const bottom = range.getClientRects()[0].top;
      range.selectNodeContents(paragraph.firstChild);
      return bottom - range.getClientRects()[0].top;
    };
    return {
      plain: [plain.offsetHeight, leading(plain)],
      marked: [marked.offsetHeight, leading(marked)],
      inline: [...marked.querySelectorAll("sup, sub")].map(node => [node.tagName, getComputedStyle(node).lineHeight]),
    };
  });
  assert.deepEqual(result.inline, [["SUP", "0px"], ["SUB", "0px"], ["SUP", "0px"]]);
  assert.deepEqual(result.plain, result.marked);
});

test("明示的な改行は伸ばさず、長い脚注の続きは次ページの注の先頭に置く", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const report = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const { splitInsideBlock } = await import("/src/preview/split.js");
    const root = document.getElementById("pages");
    const quote = document.createElement("blockquote");
    quote.innerHTML = "<p>版面に入らなかった引用文。</p><p>続きの文。</p>";
    const before = quote.innerHTML;
    splitInsideBlock(quote, () => false, (fragment, read) => {
      root.append(fragment);
      try { return read(); }
      finally { fragment.remove(); }
    });
    const keptQuote = quote.innerHTML === before;
    const compose = source => paginateMarkdown(root, parseMarkdown(source, { mode: "markdown" }), {
      width: 95, height: 42, margins: [5, 5, 5, 5],
    });
    const explicit = ["最初の行", "短い行", "第三行", "第四行", "最後の行"];
    const hard = await compose(explicit.join("  \n"));
    const first = hard[0].querySelector("p.paragraph-split");
    const firstText = first?.textContent.trim();
    const explicitEnd = first?.hasAttribute("data-hard-break-end");
    const lastAlign = first && getComputedStyle(first).textAlignLast;
    const mixed = await compose("短い行  \n" + "ひとつの段落の続きを確認します。".repeat(20));
    const tail = mixed[0].querySelector("p.paragraph-split > .justify-tail");
    const shortLine = tail?.parentElement.firstChild;
    const range = document.createRange();
    if (shortLine) range.selectNodeContents(shortLine);
    const mixedBreak = tail && {
      endsAtWrap: !tail.parentElement.hasAttribute("data-hard-break-end"),
      shortLineFits: range.getBoundingClientRect().width < tail.offsetWidth / 2,
      justifiedTail: getComputedStyle(tail).textAlignLast === "justify",
      breakBeforeTail: tail.previousElementSibling?.matches("br"),
    };
    const citation = Array.from({ length: 60 }, (_, i) => `第${i + 1}項の補足です。`).join("");
    const noted = await compose(`注のある行。[^note]\n\n[^note]: ${citation}`);
    const pieces = noted.flatMap(sheet => [...sheet.querySelectorAll(".footnote")].map(note => ({
      continuation: note.hasAttribute("data-note-continuation"),
      numberVisibility: getComputedStyle(note.firstElementChild).visibility,
      indent: note.firstElementChild.offsetWidth,
      text: note.lastElementChild.textContent.trim(),
      first: note === sheet.querySelector(".footnote"),
    })));
    return { first: firstText, explicitEnd, lastAlign, mixedBreak, keptQuote,
      pieces, citation, overflow: noted.some(sheet => sheet.matches(".markdown-page-overflow")) };
  });
  assert.equal(report.first, "最初の行\n短い行\n第三行");
  assert.equal(report.explicitEnd, true);
  assert.equal(report.keptQuote, true);
  assert.notEqual(report.lastAlign, "justify");
  assert.deepEqual(report.mixedBreak, { endsAtWrap: true, shortLineFits: true, justifiedTail: true, breakBeforeTail: true });
  assert.ok(report.pieces.length > 1);
  assert.equal(report.pieces[0].continuation, false);
  assert.equal(report.pieces[0].numberVisibility, "visible");
  assert.ok(report.pieces.slice(1).every(piece => piece.continuation && piece.first &&
    piece.numberVisibility === "hidden" && piece.indent === report.pieces[0].indent));
  assert.equal(report.pieces.map(piece => piece.text).join(""), report.citation);
  assert.equal(report.overflow, false);
});

test("ルビは半分の大きさで親字の上に組み、目次には親字だけを載せる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const ruby = (text, reading) => `<ruby>${text}<rt>${reading}</rt></ruby>`;
  const seasons = [["春", "はる"], ["夏", "なつ"], ["秋", "あき"], ["冬", "ふゆ"]].map(pair => ruby(...pair));
  const longRun = [...seasons, ruby("朝", "あさ")];
  const words = [ruby("山道", "やまみち"), ruby("坂", "さか")];
  const source = "# <ruby>地図<rt>ちず</rt></ruby>\n\n普通の行。  \n<ruby>星座<rt>せいざ</rt></ruby>の行。  \n普通の行。\n\n普通の行。  \n普通の行。  \n普通の行。" +
    "\n\n<ruby>嚆<rt>こう</rt></ruby><ruby>矢<rt>し</rt></ruby>とする[リンク](https://example.com)。" +
    `\n\n${seasons.join("")}、${longRun.join("")}、${words.join("")}。`;
  await page.locator("#file-input").setInputFiles({ name: "ルビ.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await page.locator("#pages ruby").first().waitFor();
  assert.equal(await page.locator("#toc button").first().textContent(), "地図");
  // Readings given one character at a time are spread over the whole word.
  assert.deepEqual(await page.locator("#pages .tb p ruby").evaluateAll(groups => groups.map(group => group.outerHTML)),
    [ruby("星座", "せいざ"), ruby("嚆矢", "こうし"), ruby("春夏秋冬", "はるなつあきふゆ"), ...longRun, ...words]);
  assert.deepEqual(await page.locator("#pages .tb a").first().evaluate(link => {
    const { textDecorationLine, backgroundImage, printColorAdjust } = getComputedStyle(link);
    return [textDecorationLine, backgroundImage.startsWith('url("data:image/svg+xml'), printColorAdjust];
  }), ["none", true, "exact"]);
  assert.equal(await page.locator("#pages .pn").first().evaluate(number => getComputedStyle(number).fontFamily),
    await page.locator("#pages .tb p").first().evaluate(text => getComputedStyle(text).fontFamily.replace('"Polytype ideographic overlay", ', "")));
  const values = await page.locator("#pages .tb").first().evaluate(area => {
    const [first, second] = area.querySelectorAll("p");
    const ruby = first.querySelector("ruby");
    const rt = ruby.querySelector("rt");
    const sameHeight = first.offsetHeight === second.offsetHeight;
    area.style.setProperty("--body-leading", "1");
    const tightSameHeight = first.offsetHeight === second.offsetHeight;
    area.style.removeProperty("--body-leading");
    return { sameHeight, tightSameHeight,
      ratio: parseFloat(getComputedStyle(rt).fontSize) / parseFloat(getComputedStyle(ruby).fontSize),
      above: rt.getBoundingClientRect().top < ruby.getBoundingClientRect().top };
  });
  assert.deepEqual(values, { sameHeight: true, tightSameHeight: true, ratio: .5, above: true });
  await chooseSetting(page, "toc", "yes");
  await page.locator("[data-generated-contents] .printed-toc-entry").first().waitFor();
  assert.match(await page.locator("[data-generated-contents]").innerText(), /地図/u);
  assert.doesNotMatch(await page.locator("[data-generated-contents]").innerText(), /ちず/u);
});

test("脚注は大きな空きが残るときだけ分け、章末でも行送りを詰めない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const result = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const root = document.getElementById("pages");
    const compose = (source, height) => paginateMarkdown(root, parseMarkdown(source, { mode: "markdown" }), {
      width: 95, height, margins: [5, 5, 5, 5],
    });
    const shortNote = "短い注も、残りを次の版面の先頭で読めます。".repeat(2);
    const notePages = await compose("一行目。  \n二行目。  \n三行目。  \n四行目。[^1]\n\n[^1]: " + shortNote, 47);
    const noteParts = notePages.map(sheet => sheet.querySelector(".footnote > div")?.textContent.trim());
    // One line of the note would fit on the first page. The whole note moves with its line instead.
    const filler = Array.from({ length: 12 }, (_, i) => (i + 1) + "行目。").join("\n\n");
    const wholePages = await compose(filler + "\n\n注のある行。[^1]\n\nあとの行。\n\n[^1]: " + shortNote, 106);
    const whole = wholePages.map(sheet => [Boolean(sheet.querySelector(".tb [data-footnote]")),
      sheet.querySelector(".footnote > div")?.textContent.trim() ?? ""]);
    const tallNotePages = await compose("註を参照します。[^1]\n\n# 後の章\n\n[^1]: 註の冒頭です。\n\n    $$\n    \\rule{8pt}{220pt}\n    $$", 47);
    const tallNote = tallNotePages.map(sheet => ({
      continuation: Boolean(sheet.querySelector(".fn [data-note-continuation] .katex-display")),
      heading: sheet.querySelector(".tb h1")?.textContent,
      hasNote: Boolean(sheet.querySelector(".fn .footnote")),
      overflow: sheet.classList.contains("markdown-page-overflow"),
      zoom: Number(sheet.querySelector(".fn").style.zoom),
    }));
    const lastLines = ["章末の一行目", ...Array(8).fill("続きの行")].join("  \n");
    const chapterPages = await compose("冒頭\n\n" + lastLines + "\n\n# 次の章\n\n後の章の本文。", 73);
    return { noteParts, shortNote, whole, tallNote, firstPageHasReference: Boolean(notePages[0].querySelector(".tb [data-footnote]")),
      leading: chapterPages[0].style.getPropertyValue("--body-leading"),
      chapterText: chapterPages.map(sheet => sheet.querySelector(".tb").textContent.replace(/\s/gu, "")) };
  });
  assert.equal(result.noteParts.length, 2);
  assert.ok(result.firstPageHasReference && result.noteParts.every(Boolean));
  assert.equal(result.noteParts.join(""), result.shortNote);
  assert.deepEqual(result.whole, [[false, ""], [true, result.shortNote]]);
  assert.equal(result.tallNote.length, 3);
  assert.ok(result.tallNote.every(note => !note.overflow));
  assert.ok(result.tallNote[1].continuation && result.tallNote[1].zoom > 0 && result.tallNote[1].zoom < 1);
  assert.equal(result.tallNote[1].heading, undefined);
  assert.equal(result.tallNote[2].heading, "後の章");
  assert.equal(result.tallNote[2].hasNote, false);
  assert.equal(result.chapterText.join(""), "冒頭章末の一行目" + "続きの行".repeat(8) + "次の章後の章の本文。");
  assert.equal(result.leading, "");
});

test("大きな空きができるときは手前のページで調整し、だめなときだけ註を2ページに分ける", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const results = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const root = document.getElementById("pages");
    const lines = (count, name) => Array.from({ length: count }, (_, i) => name + (i + 1) + "行目。").join("\n\n");
    const results = [];
    // Each of these manuscripts divided its note when only the page with the note could change.
    for (const [before, sentences] of [[32, 18], [50, 18], [32, 24], [50, 24], [30, 30], [48, 30]]) {
      const body = lines(before, "前") + "\n\n注のある行。[^1]\n\n" + lines(30, "後");
      const note = "長い注の文です。".repeat(sentences);
      const pages = await paginateMarkdown(root, parseMarkdown(body + "\n\n[^1]: " + note, { mode: "markdown" }), {
        width: 95, height: 130, margins: [5, 5, 5, 5],
      });
      const withNote = pages.filter(sheet => sheet.querySelector(".footnote"));
      results.push({
        whole: withNote.map(sheet => sheet.querySelector(".footnote > div").textContent.trim()).join("") === note,
        sheets: withNote.length,
        together: Boolean(withNote[0].querySelector(".tb [data-footnote]")),
        text: pages.map(sheet => sheet.querySelector(".tb").textContent).join("").replace(/[\s\u2060]/gu, ""),
        expected: body.replace("[^1]", "1").replace(/\s/gu, ""),
        largestGap: Math.max(...pages.slice(0, -1).map(sheet => {
          const area = sheet.querySelector(".tb");
          const last = area.lastElementChild;
          return (area.offsetTop + area.clientHeight - last.offsetTop - last.offsetHeight) / parseFloat(getComputedStyle(area).lineHeight);
        })),
        restored: pages.every(sheet => /^(?:5mm|calc\(5mm \+ 0px\))$/u.test(sheet.style.getPropertyValue("--paper-bottom"))),
      });
    }
    return results;
  });
  for (const { largestGap, text, expected, sheets, ...result } of results) {
    assert.deepEqual(result, { whole: true, together: true, restored: true });
    assert.equal(text, expected);
    assert.ok(largestGap < 3.6, String(largestGap));
  }
  // The rest of a divided note stays together on the next page.
  assert.deepEqual(results.map(result => result.sheets), [1, 1, 1, 1, 2, 1]);
});

test("図を次のページに送ったときは、同じ節の本文だけを手前の余白に流す", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const result = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const { pageMarkdown } = await import("/src/preview/page-source.js");
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="700"><rect width="400" height="700"/></svg>';
    const source = [
      Array(6).fill("図の前の本文。").join("  \n"),
      '![](local.svg "図の説明")',
      "出典：手元の資料[^image]",
      "Source: 手元の別資料",
      "この本文を図より先に組みます。[^text]",
      "## 次の節",
      "これは次の見出しの本文です。[^text]",
      "[^image]: 図の註。",
      "[^text]: 本文の註。",
    ].join("\n\n");
    const manuscript = { ...parseMarkdown(source, { mode: "markdown" }), bundledImages: new Map() };
    const root = document.getElementById("pages");
    const images = new Map([["local.svg", new File([svg], "local.svg", { type: "image/svg+xml" })]]);
    const options = { images, width: 90, height: 110, margins: [10, 10, 10, 10] };
    const rendered = await paginateMarkdown(root, manuscript, options);
    const credit = root.querySelector(".figure-source");
    const caption = root.querySelector("figcaption");
    const figure = caption.closest("figure");
    return {
      sheets: rendered.map(sheet => [...sheet.querySelector(".tb").children].map(node => [node.tagName, node.textContent])),
      credits: [...figure.querySelectorAll(".figure-source")].map(item => item.textContent),
      creditAlign: getComputedStyle(credit).textAlign,
      creditSize: getComputedStyle(credit).fontSize,
      captionSize: getComputedStyle(caption).fontSize,
      leading: [caption, credit].map(item => parseFloat(getComputedStyle(item).lineHeight) / parseFloat(getComputedStyle(item).fontSize)),
      balance: [caption, credit].map(item => getComputedStyle(item).textWrapStyle),
      figureSource: pageMarkdown(figure.closest(".page"), manuscript),
      refs: [...root.querySelectorAll(".tb [data-footnote]")].map(ref => Number(ref.textContent)),
      notes: [...root.querySelectorAll(".footnote")].map(note => [note.firstElementChild.textContent, note.lastElementChild.textContent.trim()]),
    };
  });
  assert.ok(result.leading.every(leading => Math.abs(leading - 1.4) < .01), JSON.stringify(result.leading));
  assert.deepEqual(result.sheets[0].map(([tag]) => tag), ["P", "P"]);
  assert.match(result.sheets[0][1][1], /^この本文を図より先に組みます。/u);
  assert.equal(result.sheets[1][0][0], "FIGURE");
  assert.deepEqual(result.credits, ["出典：手元の資料\u20602", "Source: 手元の別資料"]);
  assert.equal(result.sheets.flat().filter(([, text]) => text === "次の節").length, 1);
  assert.equal(result.creditAlign, "center");
  assert.equal(result.creditSize, result.captionSize);
  assert.deepEqual(result.balance, ["balance", "balance"]);
  assert.match(result.figureSource, /出典：手元の資料\[\^image\]\n\nSource: 手元の別資料/u);
  assert.deepEqual(result.refs, [1, 2, 1]);
  assert.deepEqual(result.notes, [["1", "本文の註。"], ["2", "図の註。"], ["1", "本文の註。"]]);
});

test("画像を外した図の出典は直前の段落と一緒に送る", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const sheets = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const source = [
      Array(5).fill("前の本文。").join("  \n"),
      "この図版は省きました。",
      "出典：手元の資料[^note]",
      "[^note]: 出典の補足。",
    ].join("\n\n");
    const root = document.getElementById("pages");
    const pages = await paginateMarkdown(root, parseMarkdown(source, { mode: "markdown" }), {
      width: 95, height: 55, margins: [5, 5, 5, 5],
    });
    return pages.map(sheet => [...sheet.querySelector(".tb").children].map(node => node.textContent.trim()));
  });
  assert.equal(sheets.length, 2);
  assert.deepEqual(sheets[1], ["この図版は省きました。", "出典：手元の資料\u20601"]);
});

test("自分のスタイルを一つの窓で保存し、製本の設定ごと選び直せる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const open = async name => {
    await page.locator("#file-input").setInputFiles({ name: name + ".md", mimeType: "text/markdown",
      buffer: Buffer.from("# " + name + "\n\n## 最初の節\n\n図のない印刷テストです。") });
    await page.waitForFunction(name => document.querySelector("#document-filename").textContent === name + ".md" &&
      !document.getElementById("print-button").disabled, name);
  };
  const format = async (cover, toc, binding) => {
    assert.equal((await segmentedValue(page, "cover") === "yes"), cover);
    assert.equal((await segmentedValue(page, "toc") === "yes"), toc);
    assert.equal(await segmentedValue(page, "binding"), binding);
  };
  await open("第一冊");
  await chooseSetting(page, "binding", "file");
  await chooseSetting(page, "cover", "yes");
  await chooseSetting(page, "toc", "yes");
  await page.locator("#template-name").click();
  await page.locator('#templates [data-save-style]:is([data-save-style="new"], [data-save-style="copy"]):visible').click();
  assert.equal(await page.locator("dialog[open]").count(), 1);
  assert.equal(await page.locator("#saved-style-author").isVisible(), false);
  await page.locator("#saved-style-name").fill("製本の見本");
  await page.evaluate(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (key !== "polytype.styles.v1") return setItem.call(this, key, value);
      Storage.prototype.setItem = setItem;
      throw new DOMException("Test storage quota", "QuotaExceededError");
    };
  });
  const save = page.locator('#saved-style-form [data-text="storeStyle"]');
  await save.click();
  assert.equal(await page.locator("#saved-style-dialog [role=alert]").isVisible(), true);
  assert.equal(await page.locator("#presets .preset:not([data-built-in])").count(), 0);
  await save.click();
  await format(true, true, "file");

  await chooseSetting(page, "toc", "no");
  await page.locator("#template-changes").click();
  const differences = page.locator("#style-changes-dialog");
  assert.match(await differences.locator("#style-differences").textContent(), /目次/u);
  await differences.locator('[data-save-style="copy"]').click();
  assert.equal(await page.locator("dialog[open]").count(), 1);
  await page.locator("#saved-style-name").fill("目次なし");
  await save.click();
  await page.locator("#template-name").click();
  const saved = page.locator("#presets .preset:not([data-built-in])");
  assert.deepEqual(await saved.allTextContents(), ["製本の見本A4", "目次なしA4"]);
  const pin = page.getByRole("button", { name: "ピン留め · 目次なし" });
  assert.equal(await pin.getAttribute("aria-pressed"), "false");
  await pin.press("Space");
  assert.equal(await pin.getAttribute("aria-pressed"), "true");
  assert.ok(await pin.evaluate(button => document.activeElement === button));
  assert.deepEqual(await saved.allTextContents(), ["目次なしA4", "製本の見本A4"]);
  await saved.filter({ hasText: "製本の見本" }).click();
  await format(true, true, "file");
  await chooseSetting(page, "cover", "no");
  await page.locator("#template-changes").click();
  await differences.locator('[data-save-style="overwrite"]').click();
  assert.equal(await differences.isVisible(), false);
  await page.reload();
  await page.locator("[data-generated-contents]").first().waitFor();
  await open("第二冊");
  await format(false, true, "file");
  await page.locator("#template-name").click();
  assert.deepEqual(await saved.allTextContents(), ["目次なしA4", "製本の見本A4"]);
  assert.equal(await pin.getAttribute("aria-pressed"), "true");
  await saved.filter({ hasText: "目次なし" }).click();
  await format(true, false, "file");

  await page.locator("#template-name").click();
  await page.locator('#presets .preset[data-style-id="binder"]').click();
  await page.locator("#template-name").click();
  await page.locator('#templates [data-save-style]:is([data-save-style="new"], [data-save-style="copy"]):visible').click();
  await page.locator("#saved-style-name").fill("目次なし");
  await save.click();
  await answer(page, "「目次なし」を置き換えますか？", false);
  assert.equal(await page.locator("#saved-style-dialog").isVisible(), true);
  await save.click();
  await answer(page, "「目次なし」を置き換えますか？", true);
  await page.locator("#template-name").click();
  assert.equal(await saved.count(), 2);
  assert.equal(await pin.getAttribute("aria-pressed"), "true");
  await pin.click();
  assert.equal(await pin.getAttribute("aria-pressed"), "false");
  assert.deepEqual(await saved.allTextContents(), ["製本の見本A4", "目次なしA4"]);
  const removeLast = page.locator("#presets .personal-preset").filter({ has: page.locator(".preset:not([data-built-in])") }).last().locator(".style-delete");
  for (const accept of [false, true]) {
    assert.equal(await saved.count(), 2);
    await removeLast.click();
    await answer(page, "「目次なし」を削除しますか？", accept);
  }
  assert.equal(await saved.count(), 1);
});

test("はじめのテンプレートを改名・上書き・ピン留め・削除して復元できる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await page.locator("#file-input").setInputFiles({
    name: "Style.md", mimeType: "text/markdown", buffer: Buffer.from("# 見本\n\n和文と “ABC…” を組みます。"),
  });
  await page.locator("#pages .tb h1").waitFor();
  const rows = page.locator("#presets .personal-preset");
  const binder = rows.filter({ has: page.locator('[data-style-id="binder"].preset') });
  await page.locator("#template-name").click();
  await binder.locator(".style-rename").click();
  await page.locator("#saved-style-name").fill("手元の Binder");
  await page.locator('#saved-style-form [data-text="storeStyle"]').click();
  assert.equal(await page.locator("#template-name").textContent(), "手元の Binder");
  await binder.locator(".preset").click();
  const latinFont = page.locator("#setting-latinFont");
  await latinFont.selectOption("Times New Roman");
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#pages .tb")).getPropertyValue("--body-font").trim().startsWith('"Times New Roman", "Hiragino Mincho ProN"'));
  assert.equal(await page.locator('#controls input[type="checkbox"]').count(), 0);
  for (const key of ["binding", "cover", "toc", "qa", "fna"]) {
    const buttons = page.locator("#setting-" + key + " button");
    assert.equal(await buttons.count(), Object.hasOwn(paperToggleOff, key) ? 1 : 2, key);
    assert.ok(await buttons.evaluateAll(nodes => nodes.every(button => button.title && button.getAttribute("aria-label") && button.querySelector("svg use"))), key);
  }
  await page.locator("#template-name").click();
  await page.locator('#templates [data-save-style="overwrite"]').click();
  await page.reload();
  await page.locator("#pages .tb h1").waitFor();
  assert.equal(await latinFont.inputValue(), "Times New Roman");
  await page.locator("#template-name").click();
  const basic = rows.filter({ has: page.locator('[data-style-id="basic"].preset') });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const pinBasic = basic.locator(".style-pin");
  const pinMotions = () => pinBasic.evaluate(button => {
    button.click();
    return [...document.querySelectorAll("#presets > .personal-preset")].flatMap(row =>
      row.getAnimations().map(animation => animation.effect.getTiming().duration));
  });
  const animated = await pinMotions();
  assert.ok(animated.length > 0 && animated.every(duration => duration === 260));
  assert.equal(await rows.first().locator(".preset").getAttribute("data-style-id"), "basic");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.deepEqual(await pinMotions(), []);
  assert.equal(await pinBasic.getAttribute("aria-pressed"), "false");
  await binder.locator(".style-delete").click();
  assert.match(await page.locator("#confirm-text").textContent(), /戻せます/u);
  await answer(page, "「手元の Binder」を削除しますか？", true);
  assert.equal(await binder.count(), 0);
  await page.locator("#restore-presets").click();
  await answer(page, "はじめのテンプレートに戻しますか？", true);
  assert.equal(await rows.count(), 3);
  assert.match(await binder.locator(".preset").textContent(), /和文 Binder/u);
  assert.equal(await basic.locator(".style-pin").getAttribute("aria-pressed"), "false");
  await binder.locator(".preset").click();
  assert.equal(await latinFont.inputValue(), "inherit");
});

test("本文に従う揃えを固定でき、換算した数値は表示だけ丸める", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const origin = "http://127.0.0.1:" + server.address().port;
  await page.goto(origin + "/index.html");
  await page.evaluate(() => {
    localStorage.setItem("polytype.session.v1", JSON.stringify({ settings: { fnt: 4, dw: 0.25, qa: "inherit", fna: "inherit" } }));
  });
  await page.reload();
  const source = "# 見本\n\n> 引用。[^a]\n\n[^a]: 註の本文です。";
  await page.locator("#file-input").setInputFiles({ name: "揃え.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await page.locator("#pages .tb blockquote").waitFor();
  const matchesBody = () => Promise.all(["qa", "fna"].map(key => segmentedValue(page, key)));
  assert.deepEqual(await matchesBody(), ["justified", "justified"]);
  await chooseSetting(page, "align", "left");
  assert.deepEqual(await matchesBody(), ["left", "left"]);
  await chooseSetting(page, "qa", "left");
  await chooseSetting(page, "fna", "left");
  await chooseSetting(page, "align", "justified");
  assert.deepEqual(await matchesBody(), ["left", "left"]);
  await chooseSetting(page, "qa", "justified");
  await chooseSetting(page, "fna", "justified");
  await chooseSetting(page, "align", "left");
  assert.deepEqual(await matchesBody(), ["justified", "justified"]);
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.equal(await page.locator("#pages blockquote").evaluate(el => getComputedStyle(el).textAlign), "justify");
  assert.equal(await page.locator("#pages .fn:not(:empty)").evaluate(el => getComputedStyle(el).textAlign), "justify");

  const notesDetails = page.locator("#notes-details");
  await notesDetails.locator("summary").click();
  const gap = page.locator("#setting-fnt");
  assert.equal(await gap.inputValue(), "11.3");
  assert.equal(await page.locator("#setting-dw").inputValue(), "0.25");
  await page.locator('[data-step-for="dw"]').first().click();
  assert.equal(await page.locator("#setting-dw").inputValue(), "0.5");
  const storedGap = () => page.evaluate(() => JSON.parse(localStorage.getItem("polytype.session.v1")).settings.fnt);
  assert.ok(Math.abs(await storedGap() - 4 * 72 / 25.4) < 0.000001);
  const steps = page.locator('[data-step-for="fnt"]');
  await steps.first().click();
  assert.equal(await gap.inputValue(), "12");
  await steps.first().click();
  assert.equal(await gap.inputValue(), "13");
  await steps.last().click();
  assert.equal(await storedGap(), 12);
  await gap.fill("11.5");
  await gap.blur();
  await steps.last().click();
  assert.equal(await storedGap(), 11);
});

test("フッターから About を開き、日本語と英語で組み方の決まり・Gemini・ロードマップへ進める", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const origin = "http://127.0.0.1:" + server.address().port;
  const notebookURL = "https://notebook.google.com/notebook/f115ab05-688f-455a-a7d3-5678c2ee5862";
  const notebookRequests = [];
  await page.route("https://notebook.google.com/**", route => {
    notebookRequests.push(route.request().url());
    return route.abort();
  });
  const released = (await readFile(path.join(root, "src/about.js"), "utf8")).includes("const released = true;");
  const { contactKey } = await import("../src/public-links.js");
  const roadmapURLs = {
    ja: "https://app.notion.com/p/Polytype-4459dc1d3d0c8105a85cf94f56156776",
    en: "https://app.notion.com/p/4459dc1d3d0c8181bfbfd168f933ccdf",
  };
  const about = page.locator('article[data-info-page="about"]');
  const footerAbout = page.locator('footer a[data-text="about"]');
  for (const file of ["/legal.html", "/changelog.html", "/layout.html", "/index.html"]) {
    await page.goto(origin + file);
    assert.deepEqual(await page.locator("footer a").allTextContents(), ["Polytype について"]);
    assert.equal(await footerAbout.getAttribute("href"), "./about.html");
  }
  await footerAbout.click();
  await page.waitForURL(origin + "/about.html");
  assert.equal(await page.locator("footer a").count(), 0);
  const article = page.locator('article[data-info-page="layout"]');
  const locales = [
    ["ja", "日本語", "もっと知る", "組み方の決まり", "ページはどこで分かれる？", "Gemini Notebook"],
    ["en", "English", "Find out more", "Layout rules", "Where do pages break?", "Gemini Notebook"],
  ];
  for (const [lang, option, more, title, section, notebookLabel] of locales) {
    if (lang !== "ja") {
      await page.locator("#language").click();
      await page.getByRole("menuitemradio", { name: option, exact: true }).click();
    }
    const heading = about.getByRole("heading", { name: more, exact: true });
    await heading.waitFor();
    const links = heading.locator("xpath=following-sibling::*[1][self::ul]");
    assert.equal(await links.locator('[data-public-link="roadmap"]').getAttribute("href"), roadmapURLs[lang]);
    assert.equal(await links.locator('[data-public-link="repository"]').getAttribute("href"), "https://github.com/kiyoharamurasaki/polytype");
    assert.equal(await links.getByRole("link", { name: notebookLabel, exact: true }).getAttribute("href"), notebookURL);
    assert.equal(await links.locator("li:visible").count(), 4 + Number(released) + Number(Boolean(contactKey)));
    const contact = links.locator('[data-public-link="contact"]');
    assert.equal(await contact.count(), contactKey ? 1 : 0);
    if (contactKey) assert.equal(await contact.getAttribute("href"), "./contact.html");
    const changelog = links.locator('[data-public-link="changelog"]');
    assert.equal(await changelog.count(), released ? 1 : 0);
    if (released) assert.match(await changelog.getAttribute("href"), /^https:\/\/[^/]+\.notion\.site\//u);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await links.getByRole("link", { name: title, exact: true }).click();
    await page.waitForURL(origin + "/layout.html");
    await article.getByRole("heading", { name: title, exact: true }).waitFor();
    const questions = article.locator(":scope > details");
    assert.equal(await questions.count(), 13);
    assert.equal(await article.locator(":scope > details[open]").count(), 0);
    assert.equal(await questions.first().locator("summary").textContent(), section);
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    assert.equal(await page.title(), title + " · Polytype");
    for (const question of await questions.all()) {
      const summary = question.locator("summary");
      const answer = question.locator("summary + *");
      assert.equal(await answer.isHidden(), true);
      await summary.click();
      assert.equal(await question.getAttribute("open"), "");
      assert.equal(await answer.isVisible(), true);
      await summary.press("Space");
      assert.equal(await question.getAttribute("open"), null);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await footerAbout.click();
    await page.waitForURL(origin + "/about.html");
  }
  assert.deepEqual(notebookRequests, []);
});

test("連絡フォームだけが送信でき、開いている原稿や設定を送信しない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const origin = "http://127.0.0.1:" + server.address().port;
  const endpoint = "https://api.web3forms.com/submit";
  const target = origin + "/contact.html?sent";
  const externalRequests = [];
  const submissions = [];
  await page.route(/^https:\/\//u, async route => {
    const request = route.request();
    externalRequests.push(request.url());
    if (request.url() !== endpoint || request.method() !== "POST") {
      await route.abort();
      return;
    }
    submissions.push({ fields: [...new URLSearchParams(request.postData() ?? "")], referrer: request.headers().referer });
    await route.fulfill({ status: 303, headers: { location: target } });
  });
  const moduleURL = origin + "/src/public-links.js";
  const moduleSource = await readFile(path.join(root, "src/public-links.js"), "utf8");
  const keyLine = /^export const contactKey = "[^"]*";$/mu;
  assert.match(moduleSource, keyLine);
  let testKey = "";
  await page.route(moduleURL, route => route.fulfill({
    contentType: "text/javascript",
    body: moduleSource.replace(keyLine, `export const contactKey = ${JSON.stringify(testKey)};`),
  }));

  for (const file of ["index", "about", "layout", "legal", "changelog"]) {
    await page.goto(`${origin}/${file}.html`);
    await page.evaluate(action => {
      document.addEventListener("securitypolicyviolation", event => {
        if (event.effectiveDirective === "form-action") window.formActionBlocked = true;
      }, { once: true });
      const form = document.createElement("form");
      form.action = action;
      form.method = "post";
      document.body.append(form);
      form.requestSubmit();
    }, endpoint);
    await page.waitForFunction(() => window.formActionBlocked === true);
  }
  assert.deepEqual(externalRequests, []);

  await page.goto(origin + "/about.html");
  await page.getByRole("heading", { name: "もっと知る", exact: true }).waitFor();
  const contact = page.locator('[data-public-link="contact"]');
  assert.equal(await contact.count(), 0);
  await page.goto(origin + "/contact.html");
  await page.getByRole("heading", { name: "連絡する", exact: true }).waitFor();
  const form = page.locator("#contact-form");
  assert.equal(await form.isHidden(), true);

  await page.evaluate(() => localStorage.setItem("polytype.session.v1", JSON.stringify({
    manuscript: { name: "Private draft.md", source: "Private manuscript content" },
    settings: { font: "Private custom font" },
  })));
  testKey = "fixture-contact-key";
  await page.goto(origin + "/about.html");
  assert.equal(await contact.getAttribute("href"), "./contact.html");
  await contact.click();
  await form.waitFor();
  assert.equal(await form.getAttribute("action"), endpoint);
  assert.equal(await page.locator('meta[name="referrer"]').getAttribute("content"), "strict-origin");
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  assert.ok(policy.split(";").map(item => item.trim()).includes("form-action 'self' https://api.web3forms.com https://web3forms.com"));
  assert.deepEqual(externalRequests, []);

  for (const [language, option, title, messageLabel, sendLabel, sent, email] of [
    ["ja", "日本語", "連絡する", "内容", "送る", "送りました。ありがとうございます。", ""],
    ["en", "English", "Contact", "Message", "Send", "Sent. Thank you.", "reader@example.invalid"],
  ]) {
    if (language !== "ja") {
      await page.goto(origin + "/contact.html");
      await page.locator("#language").click();
      await page.getByRole("menuitemradio", { name: option, exact: true }).click();
    }
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    assert.ok(await form.evaluate(element => element.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth));
    const message = form.getByRole("textbox", { name: messageLabel, exact: true });
    const emailInput = form.locator('input[name="email"]');
    assert.equal(await message.inputValue(), "");
    assert.equal(await emailInput.inputValue(), "");
    const send = form.getByRole("button", { name: sendLabel, exact: true });
    await send.click();
    assert.equal(await message.evaluate(input => input.validity.valueMissing), true);
    await message.fill("フォームの確認です。 + &");
    if (email) await emailInput.fill(email);
    await Promise.all([page.waitForURL(target), send.click()]);
    await page.getByText(sent, { exact: true }).waitFor();
    assert.equal(await form.isHidden(), true);
    assert.deepEqual(submissions.at(-1), {
      fields: [
        ["access_key", testKey], ["subject", `Polytype (${language})`], ["from_name", "Polytype"],
        ["redirect", target], ["message", "フォームの確認です。 + &"], ...(email ? [["email", email]] : []),
      ],
      referrer: origin + "/",
    });
  }
  assert.deepEqual(externalRequests, [endpoint, endpoint]);
});

test("不具合の報告を日本語と英語で開き、原稿の情報を含めずに編集してコピーできる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const app = await readFile(path.join(root, "src/app.js"), "utf8");
  const brokenApp = app.replace("      await workbench.render(",
    '      if (source.name === "秘密の名前.md") throw new TypeError(source.source + source.name + state.settings.font);\n      await workbench.render(');
  assert.notEqual(brokenApp, app);

  for (const [language, option, label, prompt] of [
    ["ja", "日本語", "報告の文を見る", "何をしたときに起きましたか？"],
    ["en", "English", "View report", "What were you doing when it happened?"],
  ]) {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });
    const external = [];
    page.on("request", request => {
      if (new URL(request.url()).origin !== origin) external.push(request.url());
    });
    await page.route("**/src/app.js", route => route.fulfill({ contentType: "text/javascript", body: brokenApp }));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async value => { window.copiedReport = value; } },
      });
    });
    await page.goto(origin + "/index.html");
    if (language !== "ja") {
      await page.locator("#language").click();
      await page.getByRole("menuitemradio", { name: option, exact: true }).click();
    }
    const notice = page.locator("#problem");
    const open = notice.getByRole("button", { name: label, exact: true });
    const dialog = page.locator("#problem-dialog");
    const text = dialog.locator("#problem-text");
    const fits = element => element.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1;
    });
    await page.evaluate(() => {
      dispatchEvent(new ErrorEvent("error", { message: "ResizeObserver loop limit exceeded" }));
      dispatchEvent(new PromiseRejectionEvent("unhandledrejection", {
        promise: Promise.resolve(), reason: new DOMException("Cancelled", "AbortError"),
      }));
    });
    assert.equal(await notice.isHidden(), true);

    const failLayout = () => page.locator("#file-input").setInputFiles({
      name: "秘密の名前.md", mimeType: "text/markdown", buffer: Buffer.from("ここは報告に入れない本文。"),
    });
    await failLayout();
    await open.waitFor();
    assert.ok(await fits(notice), language);
    assert.equal(await dialog.isHidden(), true);
    await open.click();
    assert.ok(await fits(dialog), language);
    const report = await text.inputValue();
    assert.ok(report.startsWith(prompt), language);
    assert.match(report, new RegExp(`\\nPolytype 0\\.1[^\\n]*\\nChrome\\n${language}\\nTypeError: `));
    assert.match(report, /src\/app\.js:\d+:\d+/u);
    assert.doesNotMatch(report, /秘密の名前|ここは報告に入れない|Hiragino|Baskerville|Palatino/u);

    const edited = report + "\n追記 & + ?";
    await text.fill(edited);
    await dialog.locator("#problem-copy").click();
    await dialog.locator("#problem-copied").waitFor();
    assert.equal(await page.evaluate(() => window.copiedReport), edited);
    const github = new URL(await dialog.locator("#problem-issue").getAttribute("href"));
    const mail = new URL(await dialog.locator("#problem-mail").getAttribute("href"));
    assert.equal(github.origin + github.pathname, "https://github.com/kiyoharamurasaki/polytype/issues/new");
    assert.equal(mail.protocol + mail.pathname, "mailto:info@polytype.ink");
    assert.equal(github.searchParams.get("body"), edited);
    assert.equal(mail.searchParams.get("body"), edited);
    await dialog.locator("[data-dismiss]").click();
    await failLayout();
    await open.waitFor();
    await notice.locator("#problem-close").click();

    const reject = () => page.evaluate(() => {
      const reason = new Error("Failed to fetch");
      reason.stack += `\n    at load (${location.origin}/src/app.js?private=sample.md:17:4)`;
      reason.stack += "\n    at userFile (file:///Users/example/private.md:14:3)";
      dispatchEvent(new PromiseRejectionEvent("unhandledrejection", { promise: Promise.resolve(), reason }));
    });
    await reject();
    await open.click();
    assert.match(await text.inputValue(), /Failed to fetch\nsrc\/app\.js:17:4/u);
    assert.doesNotMatch(await text.inputValue(), /private\.md|sample\.md|\/Users\//u);
    await dialog.locator("[data-dismiss]").click();
    await reject();
    assert.equal(await notice.isHidden(), true);
    await page.evaluate(() => dispatchEvent(new ErrorEvent("error", { error: new ReferenceError("Unknown value") })));
    await open.waitFor();
    assert.deepEqual(external, []);
    await page.close();
  }
});

test("設定を一つずつ取り消し、テンプレートとの差分から個別に戻せる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await page.evaluate(async () => {
    const { loadSession, saveSession } = await import("/src/storage.js");
    saveSession({ ...loadSession(), settings: { tc: "#403e3c", blue: "#24837b", hc: "#2b4862", qc: "#71261f" } });
  });
  await page.reload();
  await page.locator("#file-input").setInputFiles({
    name: "確認.md", mimeType: "text/markdown", buffer: Buffer.from("# 組版\n\n## 節の見出し\n\n### 三段目\n\n#### 四段目\n\n##### 五段目\n\n###### 六段目\n\n> 引用の [参照先](https://example.com) と**本文**[^a]。\n\n[^a]: 註の文。"),
  });
  await page.locator("#pages h1").waitFor();
  const groupNames = await page.locator("#controls > fieldset > legend").allTextContents();
  assert.deepEqual(groupNames, ["用紙", "製本", "余白", "本文", "# 見出し", "** 強調", "> 引用", "リンク", "コード", "$$ 数式", "注と区切り線", "ヘッダー", "フッター"]);
  assert.equal(await page.locator("#controls legend button").count(), 0);
  const guides = page.locator("#guides-toggle");
  assert.equal(await guides.locator('svg rect[stroke-dasharray]').count(), 1);
  await guides.click();
  assert.equal(await guides.getAttribute("aria-pressed"), "false");
  await guides.click();
  assert.deepEqual(await page.locator("#settings-group-paperGroup .row > label:first-child").allTextContents(), ["大きさ", "印刷", "単位"]);
  assert.deepEqual(await page.locator("#settings-group-bookbinding .row > label:first-child").allTextContents(), ["パンチ穴の目印", "表紙", "目次"]);
  const bodyDetails = page.locator("#body-details");
  const headingDetails = page.locator("#heading-details");
  const notesDetails = page.locator("#notes-details");
  await bodyDetails.locator("summary").click();
  const colors = key => page.locator(".row:has(#setting-" + key + ") .color-swatch");
  assert.deepEqual(await colors("tc").evaluateAll(buttons => buttons.map(b => b.dataset.color)), ["black"]);
  assert.deepEqual(await colors("blue").evaluateAll(buttons => buttons.map(b => b.dataset.color)), ["black", "blue", "purple"]);
  assert.equal(await page.locator("#setting-tc").getAttribute("value"), "#403e3c");
  assert.equal(await page.locator("#setting-blue").getAttribute("value"), "#24837b");
  assert.equal(await page.locator("#pages blockquote a").evaluate(a => getComputedStyle(a).color), "rgb(36, 131, 123)");
  assert.equal(await page.locator("#pages blockquote").evaluate(quote => getComputedStyle(quote).color), "rgb(113, 38, 31)");
  assert.equal(await page.locator("#settings-group-colors, #more-settings").count(), 0);
  for (const key of ["h1", "h1t", "h1b", "h1a", "hc1", "h2", "h2t", "hc2"]) assert.equal(await page.locator("#setting-" + key).isVisible(), true);
  assert.equal(await page.locator('label[for="setting-h1b"]').textContent(), "# 後の空き");
  assert.equal(await page.locator("#setting-h1a").getAttribute("aria-label"), "# 揃え");
  assert.equal(await page.locator("#setting-h3").isVisible(), false);
  await headingDetails.locator("summary").click();
  for (const level of [3, 4, 5, 6]) {
    for (const key of ["h" + level, "h" + level + "t", "hc" + level]) assert.equal(await page.locator("#setting-" + key).isVisible(), true);
  }
  for (const [keys, values] of [
    [["hc1", "hc2", "hc3", "hc4", "hc5", "hc6", "sc", "qc"], ["#000000", "#205ea6", "#5e409d"]],
  ]) for (const key of keys) assert.deepEqual(await colors(key).evaluateAll(buttons => buttons.map(b => b.value)), values);
  assert.equal(await headingDetails.locator("#setting-h1b, #setting-h1a").count(), 0);
  assert.deepEqual(await notesDetails.locator(".row > label").allTextContents(), ["線の太さ", "行送り", "線の上", "線の下", "線の位置"]);
  await notesDetails.locator("summary").click();
  const choices = {
    ts: ["yes", "no"], hyph: ["yes", "no"],
    h1a: ["left", "center"], em: ["bold", "italic"], quote: ["italic"],
    qa: ["justified", "left"], dp: ["left", "right"], hda: ["left", "center", "right"], pna: ["left", "center", "right"],
    align: ["justified", "left"], fna: ["justified", "left"], unit: ["mm", "in"],
  };
  for (const [key, values] of Object.entries(choices)) {
    const group = page.locator("#setting-" + key);
    assert.equal(await group.getAttribute("role"), "group");
    assert.deepEqual(await group.locator("button").evaluateAll(buttons => buttons.map(button => button.dataset.value)), values);
    assert.equal(await group.locator('[aria-pressed="true"]').count(), key === "quote" ? 0 : 1);
  }
  for (const [key, icons] of Object.entries({
    align: ["#align-justify", "#align-left"], h1a: ["#align-left", "#align-center"],
    qa: ["#align-justify", "#align-left"], fna: ["#align-justify", "#align-left"],
    dp: ["#rule-left", "#rule-right"], hda: ["#header-left", "#header-center", "#header-right"], pna: ["#footer-left", "#footer-center", "#footer-right"],
  })) {
    assert.deepEqual(await page.locator(`#setting-${key} use`).evaluateAll(uses =>
      uses.map(use => use.getAttribute("href"))), icons);
  }
  for (const side of ["left", "right"]) assert.equal(await page.locator(`#rule-${side} path`).count(), 2);
  for (const align of ["left", "center", "right"]) assert.equal(await page.locator(`#footer-${align} path`).count(), 2);
  for (const [key, letters, names] of [["em", ["#letter-bold", "#letter-italic"], ["太字", "斜体"]], ["quote", ["#letter-italic"], ["斜体"]]]) {
    const buttons = page.locator(`#setting-${key} button`);
    assert.deepEqual(await buttons.locator("use").evaluateAll(uses => uses.map(use => use.getAttribute("href"))), letters);
    assert.deepEqual(await buttons.evaluateAll(rows => rows.map(button => [button.title, button.getAttribute("aria-label")])),
      names.map(name => [name, name]));
  }
  const italicQuote = page.locator("#setting-quote button");
  for (const style of ["italic", "normal"]) {
    await italicQuote.click();
    await page.waitForFunction(style => getComputedStyle(document.querySelector("#pages blockquote")).fontStyle === style, style);
    assert.equal(await italicQuote.getAttribute("aria-pressed"), String(style === "italic"));
  }
  assert.equal(await page.locator('label[for="setting-h1"]').textContent(), "# 大きさ");
  assert.equal(await page.locator('label[for="setting-hc6"]').textContent(), "###### 色");
  assert.equal(await page.locator('label[for="setting-sc"]').textContent(), "色");
  assert.equal(await page.locator("#setting-ec").count(), 0);
  assert.equal(await page.locator("#setting-quote").getAttribute("aria-label"), "文字");
  assert.equal(await page.locator("#setting-hc6").getAttribute("value"), "#2b4862");
  await page.evaluate(() => { window.testOriginalSheet = document.querySelector("#pages .page"); });
  await colors("hc2").and(page.getByRole("button", { name: "青", exact: true })).click();
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.ok(await page.evaluate(() => window.testOriginalSheet === document.querySelector("#pages .page")));
  assert.equal(await page.locator("#pages h2").evaluate(element => getComputedStyle(element).color), "rgb(32, 94, 166)");
  assert.equal(await page.locator("#pages h6").evaluate(element => getComputedStyle(element).color), "rgb(43, 72, 98)");
  assert.deepEqual(await page.locator("#pages :is(h5, h6)").evaluateAll(elements => elements.map(element => getComputedStyle(element).textAlign)), ["left", "left"]);
  await page.keyboard.press("Meta+z");
  await page.locator("#setting-h6").fill("12");
  await page.locator("#setting-h6").blur();
  await page.locator("#setting-h6t").fill("32");
  await page.locator("#setting-h6t").blur();
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.deepEqual(await page.locator("#pages h6").evaluate(element => {
    const style = getComputedStyle(element);
    return [parseFloat(style.fontSize), Math.round(parseFloat(style.marginTop))];
  }), [16, 49]); // 32pt becomes two rows of the text.
  await page.keyboard.press("Meta+z");
  await page.keyboard.press("Meta+z");
  await page.locator("#template-name").click();
  const presets = page.locator("#presets .preset");
  const a5 = presets.filter({ hasText: "和文 Binder A5" });
  const basic = presets.filter({ hasText: "和文 Basic" });
  assert.equal(await a5.locator(".template-paper[data-binder]").count(), 1);
  assert.equal(await basic.locator(".template-paper[data-binder]").count(), 0);
  await a5.click();
  assert.equal(await segmentedValue(page, "ts"), "yes");
  assert.equal(await segmentedValue(page, "binding"), "none");
  for (const [key, value] of Object.entries({ paper: "A5", mi: "22", mo: "14", mt: "17", mb: "16",
    size: "9", lh: "175", fn: "7", h1: "16", h2: "11" })) assert.equal(await page.locator("#setting-" + key).inputValue(), value);
  assert.equal(await page.locator("#templates summary .template-paper[data-binder]").count(), 1);
  await page.waitForFunction(() => document.querySelector("#pages .page")?.style.getPropertyValue("--paper-width") === "148mm");
  await page.keyboard.press("Meta+z");
  await page.locator("#template-name").click();
  await page.locator("#presets .preset", { hasText: "和文 Basic" }).click();
  assert.equal(await page.locator("#setting-mi").inputValue(), "26");
  assert.equal(await page.locator("#setting-mo").inputValue(), "26");
  assert.equal(await segmentedValue(page, "binding"), "none");
  assert.equal(await page.locator("#template-changes").isVisible(), false);
  assert.equal(await page.locator("#setting-hc6").getAttribute("value"), "#000000");
  assert.equal(await page.locator("#setting-blue").getAttribute("value"), "#000000");
  await page.keyboard.press("Meta+z");
  assert.equal(await page.locator("#setting-mi").inputValue(), "37");

  const leading = page.locator("#setting-lh");
  const margin = page.locator("#setting-mt");
  await leading.fill("180");
  await leading.blur();
  await margin.fill("28");
  await margin.blur();
  await page.keyboard.press("Meta+z");
  assert.equal(await leading.inputValue(), "180");
  assert.equal(await margin.inputValue(), "27");
  await page.keyboard.press("Meta+Shift+z");
  assert.equal(await margin.inputValue(), "28");
  await leading.focus();
  await page.keyboard.press("Meta+z");
  assert.equal(await margin.inputValue(), "28");
  await leading.blur();
  await page.locator("#template-changes").click();
  assert.equal(await page.locator("#templates").evaluate(details => details.open), false);
  const list = page.locator("#style-differences");
  assert.match(await list.textContent(), /行送り 175% → 180%/u);
  await list.getByRole("button", { name: "行送り · 元に戻す" }).click();
  assert.equal(await leading.inputValue(), "175");
  assert.equal(await margin.inputValue(), "28");
  assert.doesNotMatch(await list.textContent(), /行送り/u);
  await page.keyboard.press("Meta+z");
  assert.match(await list.textContent(), /行送り 175% → 180%/u);
  await page.keyboard.press("Meta+Shift+z");
  assert.doesNotMatch(await list.textContent(), /行送り/u);
  await page.locator("#style-changes-dialog [data-dismiss]").click();
  await page.reload();
  await page.locator("#pages h1").waitFor();
  for (const details of [bodyDetails, headingDetails, notesDetails]) assert.equal(await details.evaluate(node => node.open), true);
  assert.equal(await leading.inputValue(), "175");
  assert.equal(await margin.inputValue(), "28");

  const paper = page.locator("#setting-paper");
  await chooseSetting(page, "binding", "file");
  await paper.selectOption("Kindle");
  for (const key of ["mt", "mb", "mi", "mo"]) assert.equal(await page.locator("#setting-" + key).inputValue(), "6");
  assert.equal(await segmentedValue(page, "ts"), "no");
  assert.equal(await segmentedValue(page, "binding"), "none");
  await page.keyboard.press("Meta+z");
  assert.equal(await paper.inputValue(), "A4");
  assert.equal(await margin.inputValue(), "28");
  assert.equal(await segmentedValue(page, "ts"), "yes");
  assert.equal(await segmentedValue(page, "binding"), "file");
  await page.keyboard.press("Meta+Shift+z");
  assert.equal(await paper.inputValue(), "Kindle");
  await page.reload();
  await page.locator("#pages h1").waitFor();
  assert.equal(await paper.inputValue(), "Kindle");

  await chooseExport(page, "export-style");
  const styleDownload = page.waitForEvent("download");
  await page.locator("#export-form .primary").click();
  const kindleStyle = await readFile(await (await styleDownload).path(), "utf8");
  assert.match(kindleStyle, /page-width: 107mm\s+page-height: 142mm/u);
  await page.evaluate(() => { window.print = () => {}; });
  await chooseExport(page, "print-button");
  assert.equal(await page.locator("#print-dialog [data-kindle-hint]:visible").count(), 2);
  await page.locator("#print-form .primary").click();
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const size = pdf.toString("latin1").match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/u);
  assert.ok(size);
  assert.ok(Math.abs(Number(size[1]) - 107 * 72 / 25.4) < 1.5);
  assert.ok(Math.abs(Number(size[2]) - 142 * 72 / 25.4) < 1.5);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await paper.selectOption("A5");
  assert.equal(await margin.inputValue(), "28");
  assert.equal(await segmentedValue(page, "ts"), "yes");
  assert.equal(await segmentedValue(page, "binding"), "file");
  await chooseExport(page, "print-button");
  assert.equal(await page.locator("#print-dialog [data-kindle-hint]:visible").count(), 0);
  await page.locator("#print-dialog [data-dismiss]").click();
  await page.locator("#export-button").click();
  assert.deepEqual(await page.locator("#export-menu button:visible").allTextContents(), ["印刷・PDF", ".ulss をダウンロード"]);
  assert.equal(await page.locator("#export-style + .menu-note").textContent(), "Polytype だけの設定も入ります。");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#export-menu").isVisible(), false);
  // The deferred entry point still works when invoked programmatically.
  await page.locator("#kindle-button").evaluate(button => button.click());
  assert.equal(await page.locator("#print-title").textContent(), "Kindle に送る");
  assert.equal(await paper.inputValue(), "A5");
  assert.equal(await page.locator("#print-dialog [data-kindle-hint]:visible").count(), 2);
  await page.locator("#print-kindle-paper").click();
  await page.waitForFunction(() => !document.getElementById("print-submit").disabled);
  assert.equal(await paper.inputValue(), "Kindle");
  assert.match(await page.locator("#print-summary").textContent(), /^Kindle/u);
  assert.equal(await page.locator("#print-kindle-paper").isVisible(), false);
});

test("表紙は原稿ごとに保存し、本文の番号と印刷範囲を分ける", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const open = (name, source) => page.locator("#file-input").setInputFiles({
    name, mimeType: "text/markdown", buffer: Buffer.from(source),
  });
  const authorName = "著".repeat(27);
  await open("書名.md", "# **版面の見本**\n###### " + authorName + "\n###### 第二著者\n\n本文。\n\n# 第二部\n\n続き。");
  await page.locator("#pages .tb h1").first().waitFor();
  assert.equal((await segmentedValue(page, "cover") === "yes"), false);
  await chooseSetting(page, "cover", "yes");
  const cover = page.locator('#pages [data-front="cover"]');
  await cover.waitFor();
  assert.equal(await cover.locator("h1").textContent(), "版面の見本");
  assert.equal(await cover.locator(".cover-author").textContent(), authorName);
  assert.ok(await cover.locator(".cover-author").evaluate(author => {
    const scale = Number(author.style.getPropertyValue("--cover-author-scale"));
    return scale >= .8 && scale < 1 && author.scrollWidth <= author.clientWidth &&
      author.clientHeight <= Math.ceil(parseFloat(getComputedStyle(author).lineHeight));
  }));
  assert.equal(await page.locator("#pages .tb h1").first().textContent(), "版面の見本");
  assert.equal(await page.locator("#pages .tb h6").count(), 2);
  assert.equal(await page.locator("#template-changes").isVisible(), true);
  assert.deepEqual(await page.locator("#pages .pn").allTextContents(), ["1", "2"]);
  assert.deepEqual(await page.locator("#pages .spread").evaluateAll(spreads =>
    spreads.map(spread => [...spread.children].map(sheet => sheet.dataset.front ?? sheet.dataset.pageNumber))),
  [["cover"], ["blank", "1"], ["2"]]);
  assert.match(await page.locator("#page-count").textContent(), /全 2 ページ.*表紙・裏の白紙/u);
  await chooseSetting(page, "binding", "file");
  const blank = page.locator('#pages [data-front="blank"]');
  await blank.locator('.binding-guide[data-edge="right"]').waitFor();
  assert.deepEqual(await blank.evaluate(sheet => ["left", "right"].map(side => sheet.style.getPropertyValue("--paper-" + side))), ["26mm", "37mm"]);
  assert.equal(await cover.locator('.binding-guide[data-edge="left"]').count(), 1);
  assert.equal(await blank.locator(".ta").evaluate(area => getComputedStyle(area).outlineStyle), "dashed");
  await page.emulateMedia({ media: "print" });
  assert.equal(await cover.locator(".ta").evaluate(area => getComputedStyle(area).outlineStyle), "none");
  assert.equal(await blank.locator(".binding-guide").isVisible(), false);
  await page.emulateMedia({ media: null });
  assert.ok(await cover.evaluate(sheet => {
    const bounds = sheet.getBoundingClientRect();
    const h1 = sheet.querySelector("h1");
    const title = h1.getBoundingClientRect();
    const author = sheet.querySelector(".cover-author").getBoundingClientRect();
    return Math.abs((title.top - bounds.top) / bounds.height - .31) < .002 &&
      Math.abs(parseFloat(getComputedStyle(h1).fontSize) / sheet.clientWidth - .09) < .002 &&
      Math.abs((author.top - title.bottom) / bounds.height - .045) < .002;
  }));

  await page.reload();
  await cover.waitFor();
  assert.equal((await segmentedValue(page, "cover") === "yes"), true);
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = [...document.querySelectorAll("#pages .page:not([data-print-skip])")]
        .map(sheet => sheet.dataset.front ?? sheet.dataset.pageNumber).join(",");
    };
  });
  for (const { range, include, expected, count } of [
    { range: null, include: false, expected: "cover,blank,1,2", count: 4 },
    { range: "2", include: false, expected: "2", count: 1 },
    { range: "", include: true, expected: "cover,blank", count: 2 },
    { range: "1", include: true, expected: "cover,blank,1", count: 3 },
  ]) {
    await chooseExport(page, "print-button");
    if (range !== null) {
      await page.locator('[name="print-range"][value="selected"]').check();
      await page.locator("#print-range").fill(range);
      if (include) await page.locator("#print-cover").check();
    }
    await page.getByRole("button", { name: "印刷する", exact: true }).click();
    assert.equal(await page.locator("body").getAttribute("data-printed"), expected);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    assert.equal((pdf.toString("latin1").match(/\/Type \/Page\b/gu) ?? []).length, count);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal((await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type \/Page\b/gu).length, 4);
  await page.setViewportSize({ width: 1280, height: 900 });
  await chooseSetting(page, "ts", "no");
  await page.waitForFunction(() => !document.querySelector("#print-button").disabled);
  assert.equal(await page.locator('#pages [data-front="blank"]').count(), 0);
  const longName = "拡張子が表紙に付かないようにするためのとても長い名前の原稿です";
  await open(longName + ".md", "本文だけの原稿。");
  await page.waitForFunction(() => document.querySelector("#pages .tb").textContent.includes("本文だけ"));
  assert.equal((await segmentedValue(page, "cover") === "yes"), false);
  assert.equal(await cover.count(), 0);
  await chooseSetting(page, "cover", "yes");
  await cover.waitFor();
  assert.equal(await cover.locator(".cover-title").textContent(), longName);
  assert.equal(await cover.locator(".cover-author").count(), 0);
  assert.equal(await cover.locator(".cover-title").evaluate(title => title.style.getPropertyValue("--cover-title-scale")), "0.06");
  const titleLines = await cover.locator(".cover-title").evaluate(title => {
    const walker = document.createTreeWalker(title, 4);
    const range = document.createRange();
    const lines = new Map();
    while (walker.nextNode()) {
      const text = walker.currentNode;
      for (let offset = 0; offset < text.length; offset++) {
        range.setStart(text, offset);
        range.setEnd(text, offset + 1);
        const y = Math.round(range.getBoundingClientRect().top);
        lines.set(y, (lines.get(y) ?? 0) + 1);
      }
    }
    return [...lines.values()];
  });
  assert.ok(titleLines.length > 1 && titleLines.every(length => length > 1), titleLines.join(", "));
});

test("本文の目次は組版後の本文ページを指し、PDF でも移動できる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const origin = "http://127.0.0.1:" + server.address().port;
  await page.goto(origin + "/index.html");
  const source = [
    "# 書名", "## 目次", "- **長い節**……12\n  - 下の節 99\n- [ジャンプ](#第2章-1984)\n- 同じ見出し 3\n- 同じ見出し 4\n- 見つからない……17",
    "第２章　１９８４", "## 長い節", ...Array(22).fill("ページが変わるように用意した本文。".repeat(9)),
    "### 下の節", "ここは下の節。", "# 第2章 1984", "# 同じ見出し", "# 同じ見出し",
  ].join("\n\n");
  await page.locator("#file-input").setInputFiles({ name: "contents.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await page.locator(".printed-toc-entry").first().waitFor();
  const entries = () => page.locator(".printed-toc-entry").evaluateAll(links => links.map(link => {
    const target = document.getElementById(link.getAttribute("href").slice(1));
    return [link.firstElementChild.textContent, Number(link.lastElementChild.textContent), Number(target.closest(".page").dataset.pageNumber)];
  }));
  const initial = await entries();
  assert.deepEqual(initial.map(([label]) => label), ["長い節", "下の節", "ジャンプ", "同じ見出し", "同じ見出し", "第２章　１９８４"]);
  assert.ok(initial.every(([, shown, target]) => shown > 0 && shown === target));
  assert.ok(initial[3][1] < initial[4][1]);
  assert.match(await page.locator("#pages").textContent(), /見つからない……17/u);
  await chooseSetting(page, "toc", "yes");
  await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  assert.equal(await page.locator("[data-generated-contents]").count(), 0);
  assert.deepEqual(await entries(), initial);
  await chooseSetting(page, "cover", "yes");
  await page.locator('[data-front="cover"]').waitFor();
  assert.deepEqual(await entries(), initial);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  assert.ok(/\/Dest \/polytype-printed-heading-/u.test(pdf.toString("latin1")), "PDF から本文目次の項目をたどれる");
  await page.locator("#setting-paper").selectOption("Kindle");
  await page.waitForFunction(() => !document.querySelector("#print-button").disabled &&
    document.querySelector("#pages .page").style.getPropertyValue("--paper-width") === "107mm");
  const kindle = await entries();
  assert.ok(kindle.every(([, shown, target]) => shown === target));
  assert.ok(kindle[1][1] > initial[1][1]);

  await page.goto(origin);
  const printContents = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const root = document.getElementById("pages");
    const examples = [
      "- [First section](#first-section)\n- [Second section](#second-section)\n\n# First section\n\n# Second section",
      "## Inhaltsverzeichnis\n\nKapitel eins…31\nKapitel zwei 41\nUnbekannt 51\n\n# Kapitel eins\n\n# Kapitel zwei",
      "- First section\n- Second section\n\n# First section\n\n# Second section",
    ];
    const results = [];
    for (const example of examples) {
      const manuscript = parseMarkdown(example, { mode: "markdown" });
      const before = JSON.stringify(manuscript.blocks);
      await paginateMarkdown(root, manuscript);
      results.push({
        unchanged: before === JSON.stringify(manuscript.blocks),
        labels: [...root.querySelectorAll(".printed-toc-entry > span:first-child")].map(item => item.textContent),
        text: root.textContent,
      });
    }
    return results;
  });
  assert.ok(printContents.every(result => result.unchanged));
  assert.deepEqual(printContents.map(result => result.labels), [["First section", "Second section"], ["Kapitel eins", "Kapitel zwei"], []]);
  assert.match(printContents[1].text, /Unbekannt 51/u);
});

test("製本で自動目次を挿入すると表紙のあとから始まり、本文の番号を指す", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const source = "巻頭の文章です。\n\n# 最初の章\n\n## 同じ節\n\nここが本文です。\n\n### 目次に載せない節\n\n# 次の章\n\n## 同じ節";
  await page.locator("#file-input").setInputFiles({ name: "book.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  const autoToc = page.locator("[data-generated-contents]");
  const insertToc = value => chooseSetting(page, "toc", value);
  const firstPage = page.locator('#pages [data-page-number="1"]');
  await firstPage.waitFor();
  assert.equal((await segmentedValue(page, "toc") === "yes"), false);
  assert.equal(await autoToc.count(), 0);

  await insertToc("yes");
  await autoToc.waitFor();
  assert.equal(await firstPage.locator("h1").textContent(), "目次");
  assert.match(await page.locator('#pages [data-page-number="2"] .tb').textContent(), /巻頭の文章/u);
  const items = await autoToc.locator("a").evaluateAll(links => links.map(link => {
    const heading = document.getElementById(link.getAttribute("href").slice(1));
    return { title: link.firstElementChild.textContent, number: link.lastElementChild.textContent,
      page: heading.closest(".page").dataset.pageNumber };
  }));
  assert.deepEqual(items.map(({ title }) => title), ["最初の章", "同じ節", "次の章", "同じ節"]);
  assert.ok(items.every(item => item.number === item.page && Number(item.page) > 2));
  assert.ok(Number(items[1].page) < Number(items[3].page));

  await chooseSetting(page, "cover", "yes");
  await page.locator('#pages [data-front="blank"]').waitFor();
  assert.deepEqual(await page.locator("#pages .page").evaluateAll(sheets =>
    sheets.slice(0, 3).map(sheet => sheet.dataset.front ?? sheet.dataset.pageNumber)), ["cover", "blank", "1"]);
  assert.equal(await firstPage.locator("h1").textContent(), "目次");
  const pdf = await page.pdf({ preferCSSPageSize: true });
  assert.match(pdf.toString("latin1"), /\/Dest \/polytype-printed-heading-/u);

  await page.reload();
  await autoToc.waitFor();
  assert.equal((await segmentedValue(page, "toc") === "yes"), true);
  await insertToc("no");
  await autoToc.waitFor({ state: "detached" });
  assert.match(await firstPage.locator(".tb").textContent(), /巻頭の文章/u);
});

test("ブラウザでMarkdownを組版し、ページをまたぐ書式・脚注・図を確認する", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());

  const browser = await chromium.launch({
    executablePath: process.env.POLYTYPE_CHROME,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const origin = "http://127.0.0.1:" + server.address().port;
  const external = [];
  await page.route("**/*", route => {
    const url = route.request().url();
    if (new URL(url).origin === origin) return route.continue();
    external.push(url);
    return route.abort();
  });
  await page.goto(origin);

  async function render(source, mode = "ulysses", options = {}) {
    return page.evaluate(async ({ source, mode, options }) => {
      const { parseMarkdown } = await import("/src/markdown.js");
      const { paginateMarkdown } = await import("/src/preview/paginate.js");
      const { pageMarkdown } = await import("/src/preview/page-source.js");
      const root = document.getElementById("pages");
      const manuscript = parseMarkdown(source, { mode });
      await paginateMarkdown(root, manuscript, options);
      return [...root.querySelectorAll(".page")].map(page => ({
        start: page.querySelector(".tb").innerText.trimStart().replace(/\s+/gu, " ").slice(0, 32),
        rows: page.querySelectorAll("tbody tr").length,
        header: page.querySelector("thead")?.textContent,
        text: page.querySelector(".tb").textContent,
        paragraphs: [...page.querySelectorAll(".tb > p")].map(p => p.textContent),
        strong: page.querySelectorAll(".tb strong").length,
        links: page.querySelectorAll('.tb a[href="#here"]').length,
        refs: [...page.querySelectorAll(".tb [data-footnote]")].map(note => note.dataset.footnote),
        notes: page.querySelector(".fn").textContent,
        source: pageMarkdown(page, manuscript),
        overflow: page.classList.contains("markdown-page-overflow"),
      }));
    }, { source, mode, options });
  }

  const paragraph = Array.from({ length: 180 }, (_, i) =>
    "確認文" + i + "を並べ、次のページでも書式を残す。");
  const long = "**" + paragraph.slice(0, 95).join("") + "**" +
    "[ここへ](#here)" + paragraph.slice(95).join("");
  const split = await render("# 長い段落 {#here}\n" + long);
  assert.ok(split.length > 1);
  assert.ok(split.filter(page => page.strong).length > 1);
  assert.equal(split.reduce((n, page) => n + page.links, 0), 1);
  assert.equal(split.flatMap(page => page.paragraphs).join(""), paragraph.slice(0, 95).join("") +
    "ここへ" + paragraph.slice(95).join(""));
  assert.ok(split.every(page => !page.overflow));
  assert.ok(split.slice(1).every(page => !/^[、。]/u.test(page.start)));
  assert.ok(await page.locator(".tb, .fn").evaluateAll(areas => areas.every(area => getComputedStyle(area).lineBreak === "strict")));
  assert.deepEqual(await page.evaluate(async () => {
    const { splitToFit } = await import("/src/preview/split.js");
    const p = document.createElement("p");
    p.textContent = "甲「乙丙";
    return splitToFit(p, part => part.textContent.length <= 2).map(part => part.textContent);
  }), ["甲", "「乙丙"]);
  const plain = await render(paragraph.join(""));
  assert.ok(plain.length > 1);
  assert.deepEqual(plain.map(sheet => sheet.source), plain.map(sheet => sheet.paragraphs.join("")));
  assert.equal(plain.map(sheet => sheet.source).join(""), paragraph.join(""));

  const splitBreaks = await page.evaluate(async () => {
    const { splitToFit } = await import("/src/preview/split.js");
    const p = document.createElement("p");
    p.innerHTML = "<em>前<br><br></em> 後";
    const [before, after] = splitToFit(p, part => !part.textContent.includes("後"));
    p.innerHTML = "前<br><br> ";
    const [last, remainder] = splitToFit(p, part => part.textContent.trim() === "前");
    return [before.textContent, after.textContent.trim(), before.querySelectorAll("br").length,
      after.querySelectorAll("br").length, last.textContent.trim(), remainder];
  });
  assert.deepEqual(splitBreaks, ["前 ", "後", 0, 0, "前", null]);

  const tableRows = Array.from({ length: 85 }, (_, i) =>
    "| " + (i + 1) + " | 行の確認" + (i === 84 ? "[^table]" : "") + " |");
  const listItems = Array.from({ length: 75 }, (_, i) =>
    "- リストの項目" + (i + 1) + (i === 74 ? "[^list] 同じ注[^list]" : ""));
  const report = await render([
    "# 表とリスト", "| 行番号 | 内容 |", "| ---: | :--- |", ...tableRows, "",
    ...listItems, "", "[^table]: 表の最終行の注", "[^list]: リストの最終項目の注",
    "", "# 次の章", "番号の再開[^list]",
  ].join("\n"));
  const tablePages = report.filter(page => page.rows > 0);
  assert.ok(tablePages.length >= 2);
  assert.equal(tablePages.reduce((n, page) => n + page.rows, 0), 85);
  assert.ok(tablePages.every(page => page.header === tablePages[0].header));
  assert.equal(report.find(page => page.notes.includes("表の最終行の注")),
    report.find(page => page.refs.includes("1-1")));
  const listNotePage = report.find(page => page.refs.includes("1-2"));
  assert.equal(listNotePage.notes.match(/リストの最終項目の注/gu)?.length, 1);
  assert.match(listNotePage.source, /\[\^list\]: リストの最終項目の注/u);
  assert.doesNotMatch(report[0].source, /\[\^list\]: リストの最終項目の注/u);
  assert.equal(report.at(-1).notes.trim(), "1リストの最終項目の注");

  const address = "https://example.com/" + "very-long-path".repeat(25);
  await render("本文[^link]\n\n[^link]: <" + address + ">", "markdown");
  const note = page.locator(".footnote");
  assert.equal(await note.locator("a").getAttribute("href"), address);
  assert.ok(await note.evaluate(element => element.scrollWidth <= element.clientWidth + 1));

  const pictures = await page.evaluate(async () => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const picture = new File([
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="70"><rect width="80" height="70"/></svg>',
    ], "local.svg", { type: "image/svg+xml" });
    const images = new Map([["local.svg", picture]]);
    const root = document.getElementById("pages");
    const docs = parseMarkdown('![図](local.svg "ローカルの題")\n![](https://example.org/external.svg "外部の題")');
    await paginateMarkdown(root, docs, { images });
    return [...root.querySelectorAll("figure")].map(figure => ({
      width: figure.querySelector("img")?.naturalWidth,
      title: figure.querySelector("img")?.title,
      caption: figure.querySelector("figcaption").textContent,
    }));
  });
  assert.deepEqual(pictures, [
    { width: 80, title: "ローカルの題", caption: "ローカルの題" },
    { width: undefined, title: undefined, caption: "外部の題" },
  ]);
  assert.deepEqual(external, []);

  const sample = await readFile(path.join(root, "samples/check.md"), "utf8");
  const check = await render(sample);
  assert.ok(check.every(page => !page.overflow));
  assert.equal(await page.locator(".tb .katex-display").count(), 3);
  assert.equal(await page.locator(".tb figure img").count(), 2);
  const plurality = await readFile(path.join(root, "samples/plurality-preface-ja.md"), "utf8");
  const preface = await render(plurality, "markdown");
  assert.equal(preface.length, 1);
  assert.equal(preface[0].paragraphs.length, 9);
  assert.match(preface[0].text, /未来を解放/u);
  assert.match(preface[0].notes, /Democracy Report 2023/u);
  assert.deepEqual(external, []);

  const printTest = await readFile(path.join(root, "samples/print-test.md"), "utf8");
  const printPages = await render(printTest);
  const printNotePage = printPages.find(page => page.text.includes("〔34〕見出しは、文章の地図である"));
  assert.ok(printNotePage.refs.length && printNotePage.notes.trim());
  t.diagnostic(JSON.stringify({ check: check.map(page => page.start), print: printPages.map(page => page.start) }));
});

test("長いコード・列の多い表・長い番地の欄が、紙の下でも右でも切れない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  const render = source => page.evaluate(async source => {
    const { parseMarkdown } = await import("/src/markdown.js");
    const { paginateMarkdown } = await import("/src/preview/paginate.js");
    const root = document.getElementById("pages");
    await paginateMarkdown(root, parseMarkdown(source, { mode: "markdown" }));
    return [...root.querySelectorAll(".page")].map(sheet => {
      const body = sheet.querySelector(".tb");
      const right = body.getBoundingClientRect().right + 1;
      return {
        code: [...body.querySelectorAll("pre")].map(pre => pre.textContent).join(""),
        last: body.lastElementChild?.tagName,
        text: body.textContent,
        stretched: body.querySelectorAll("[data-justify-end]").length,
        cut: body.scrollHeight > body.clientHeight + 1 ||
          [...body.querySelectorAll("table, td, th, td a")].some(cell => cell.getBoundingClientRect().right > right),
        narrow: [...body.querySelectorAll("th")].some(cell => cell.offsetHeight > 2.5 * parseFloat(getComputedStyle(cell).lineHeight)),
      };
    });
  }, source);

  const lines = Array.from({ length: 120 }, (_, i) => "line " + (i + 1) + (i % 9 ? "" : "\n")).join("\n") + "\n";
  const listing = await render("前の段落。\n\n```\n" + lines + "```\n\n後の段落。");
  assert.ok(listing.length > 2);
  assert.equal(listing.map(sheet => sheet.code).join(""), lines);
  assert.ok(listing.every(sheet => !sheet.cut));
  assert.match(listing[0].code, /line 1\n/u);

  const filler = count => Array.from({ length: count }, (_, i) => "段落" + i + "。").join("\n\n");
  for (let count = 28; count < 40; count++) {
    const short = await render(filler(count) + "\n\n```\n一\n二\n三\n四\n```");
    assert.equal(short.filter(sheet => sheet.code).length, 1, "短いコードは分けない");
  }

  const row = cells => "| " + cells.join(" | ") + " |\n";
  const table = (head, ...rows) => row(head) + row(head.map(() => "---")) + rows.map(row).join("");
  const months = Array.from({ length: 12 }, (_, i) => i + 1 + "月の数");
  for (const source of [
    table(months, months.map((_, i) => "1,00" + i)),
    table(["名前", "番地"], ["一つ目の名前", "https://www.example.com/" + "a-long-path/".repeat(20)], ["二", "短い文。".repeat(30)]),
  ]) {
    const sheets = await render(source);
    assert.ok(sheets.every(sheet => !sheet.cut && !sheet.narrow), source.slice(0, 40));
  }

  let headings = 0;
  for (let count = 22; count < 40; count++) {
    const sheets = await render("# 章\n\n" + filler(count) + "\n\n## 二段目\n\n### 三段目\n\n#### 四段目\n\n本文。");
    assert.ok(sheets.every(sheet => !/^H\d$/u.test(sheet.last)), "見出しだけをページの下に残さない：" + count);
    if (sheets.length > 1) headings++;
    const lists = await render("# 章\n\n" + filler(count) + "\n\n- 項目\n  - 入れ子\n    - もう一段\n- 次");
    assert.ok(lists.every(sheet => !sheet.stretched), "箇条書きの短い行を広げない：" + count);
  }
  assert.ok(headings);
});

test("ウェブの画像は取得せず、同名の手元の画像を入れるよう案内する", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const origin = "http://127.0.0.1:" + server.address().port;
  const imageURL = "https://example.invalid/figures/drawing.svg?size=80";
  const requests = [];
  await page.route("https://example.invalid/**", route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto(origin + "/index.html");
  await page.locator("#file-input").setInputFiles({
    name: "画像の案内.md", mimeType: "text/markdown", buffer: Buffer.from(`# 図の見本\n\n![図の例](${imageURL})`),
  });
  const figure = page.locator("#pages figure");
  await figure.getByText("画像を読み込めません：" + imageURL, { exact: true }).waitFor();
  assert.equal(await figure.locator("img").count(), 0);
  await page.locator("#document-name").click();
  const imageButton = page.locator("#srcpane").getByRole("button", { name: "画像を選ぶ", exact: true });

  const picking = page.waitForEvent("filechooser");
  await imageButton.click();
  await (await picking).setFiles({
    name: "drawing.svg", mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50"/></svg>'),
  });
  const image = figure.getByRole("img", { name: "図の例", exact: true });
  await image.waitFor();
  assert.match(await image.getAttribute("src"), /^blob:/u);
  assert.equal(await image.evaluate(node => node.naturalWidth), 80);
  assert.equal(await page.locator("#image-notice").isHidden(), true);
  assert.deepEqual(requests, []);
});

test("フォルダから原稿と画像を組み、開いた原稿には画像だけを足せる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const dropFolder = files => page.evaluate(files => {
    function entry([name, content]) {
      if (!Array.isArray(content)) {
        const type = name.endsWith(".svg") ? "image/svg+xml" : "text/plain";
        return { name, isFile: true, file: resolve => resolve(new File([content], name, { type })) };
      }
      return {
        name, isDirectory: true,
        createReader() {
          const children = content.map(entry);
          return { readEntries: resolve => resolve(children.splice(0, 1)) };
        },
      };
    }
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", {
      value: { types: ["Files"], files: [], items: [{ webkitGetAsEntry: () => entry(["本", files]) }] },
    });
    document.body.dispatchEvent(drop);
  }, files);

  await dropFolder([["a.md", "# あ"], ["b.md", "# い"]]);
  await page.locator("#status").filter({ hasText: /原稿が2つ以上あります/u }).waitFor();
  assert.equal(await page.locator("#workbench").isVisible(), false);

  const svg = width => '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="20"/>';
  const draft = "# 図の原稿\n\n![最初](a/figure.svg)\n\n![次](b/figure.svg)\n\n![追加](extra.svg)\n\n![残り](later.svg)";
  await dropFolder([["draft.md", draft], ["a", [["figure.svg", svg(40)]]], ["b", [["figure.svg", svg(60)]]]]);
  const pages = page.locator("#pages");
  const figure = name => pages.getByRole("img", { name, exact: true });
  const notice = page.locator("#image-notice");
  const count = notice.locator("#image-notice-text");
  await notice.waitFor();
  assert.equal(await count.getAttribute("data-count"), "2");
  assert.equal(await figure("最初").evaluate(img => img.naturalWidth), 40);
  assert.equal(await figure("次").evaluate(img => img.naturalWidth), 60);

  await dropFolder([["別の原稿.md", "# 別の原稿"], ["extra.svg", svg(80)]]);
  await figure("追加").waitFor();
  assert.equal(await count.getAttribute("data-count"), "1");
  assert.equal(await pages.getByRole("heading", { name: "図の原稿", exact: true }).count(), 1);
  assert.equal(await pages.getByRole("heading", { name: "別の原稿", exact: true }).count(), 0);

  await page.locator("#image-notice-close").click();
  await page.reload();
  await figure("追加").waitFor();
  assert.equal(await count.getAttribute("data-count"), "1");
  assert.equal(await notice.isHidden(), true);
});

test("Obsidian の画像と TextPack を読み、違う名前の原稿を選んだら確かめる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"/>');
  const file = (name, text) => ({ name, mimeType: "text/markdown", buffer: Buffer.from(text) });
  const filename = page.locator("#document-filename");
  const heading = name => page.locator("#pages").getByRole("heading", { name, exact: true });
  const notice = page.locator("#image-notice");

  await page.locator("#file-input").setInputFiles(file("a.md", "# 一つ目\n\n![[写真 1.svg]]\n\n![外](file:///Users/x/b%20c.svg)"));
  await notice.waitFor();
  assert.equal(await notice.locator("#image-notice-text").textContent(), "画像が2枚足りません：写真 1.svg、b c.svg");
  await page.locator("#pages figure").getByText("画像を読み込めません：写真 1.svg", { exact: true }).waitFor();
  const addImage = async name => {
    const picking = page.waitForEvent("filechooser");
    await notice.locator("#image-notice-files").click();
    await (await picking).setFiles({ name, mimeType: "image/svg+xml", buffer: svg });
  };
  await addImage("関係ない.svg");
  await page.locator("#status").filter({ hasText: "名前の合う画像がありませんでした。" }).waitFor();
  await addImage("写真 1.svg");
  await page.locator("#image-notice-text").filter({ hasText: "画像が1枚足りません：b c.svg" }).waitFor();
  await addImage("b c.svg");
  await notice.waitFor({ state: "hidden" });
  assert.equal(await page.locator("#pages figure img").count(), 2);

  const reopen = async chosen => {
    await page.locator("#document-name").click();
    const picking = page.waitForEvent("filechooser");
    await page.locator("#reopen").click();
    await (await picking).setFiles(chosen);
  };
  const replace = page.locator("#replace-dialog");
  await reopen(file("a.md", "# 直した\n\n![[写真 1.svg]]"));
  await heading("直した").waitFor();
  assert.equal(await replace.isVisible(), false);
  assert.equal(await page.locator("#pages figure img").count(), 1);
  await reopen(file("b.md", "# 二つ目"));
  await replace.waitFor();
  assert.equal(await replace.locator("#replace-names").textContent(), "いまの原稿は「a.md」です。選んだのは「b.md」です。");
  await replace.locator("[data-dismiss]").click();
  assert.equal(await filename.textContent(), "a.md");
  await reopen(file("b.md", "# 二つ目"));
  await replace.locator("#replace-confirm").click();
  await heading("二つ目").waitFor();
  assert.equal(await filename.textContent(), "b.md");

  await page.locator("#file-input").setInputFiles({ name: "本.textpack", mimeType: "application/zip", buffer: storedZip([
    ["本.textbundle/info.json", Buffer.from("{}")],
    ["本.textbundle/text.md", Buffer.from("# 束の原稿\n\n![](assets/fig.svg)")],
    ["本.textbundle/assets/fig.svg", svg],
  ]) });
  await heading("束の原稿").waitFor();
  await page.locator("#pages figure img").waitFor();
  assert.equal(await notice.isHidden(), true);
  const lineBreaks = page.locator("#setting-lineBreaks");
  assert.equal(await lineBreaks.isVisible(), false);

  // Ulysses says in info.json that it wrote the file. Each line is a paragraph there, even beside a blank line.
  const fromUlysses = "# 題\n一段落目。\n二段落目。\n\n三段落目。";
  await page.locator("#file-input").setInputFiles({ name: "Ulysses.textpack", mimeType: "application/zip", buffer: storedZip([
    ["Content.textbundle/info.json", Buffer.from('{"creatorIdentifier":"com.ulyssesapp.mac"}')],
    ["Content.textbundle/text.md", Buffer.from(fromUlysses)],
  ]) });
  await heading("題").waitFor();
  assert.deepEqual(await page.locator("#pages .tb p").allTextContents(), ["一段落目。", "二段落目。", "三段落目。"]);
  for (const reload of [false, true]) {
    if (reload) { await page.reload(); await heading("題").waitFor(); }
    assert.equal(await page.locator("#setting-align").isVisible(), true);
    assert.equal(await lineBreaks.isVisible(), false);
  }
  await page.locator("#file-input").setInputFiles(file("ふつう.md", fromUlysses));
  await page.waitForFunction(() => document.querySelectorAll("#pages .tb p").length === 2);
  assert.equal(await lineBreaks.isVisible(), true);
  assert.equal(await page.locator('[data-setting="lineBreaks"] > label').textContent(), "改行（1か所）");
  assert.equal(await page.locator('#setting-lineBreaks [aria-pressed="true"]').getAttribute("data-value"), "markdown");
  await lineBreaks.getByRole("button", { name: "段落にする", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll("#pages .tb p").length === 3);
  await page.locator("#file-input").setInputFiles({ name: "本.ulyz", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
  await page.locator("#status").filter({ hasText: /TextPack で書き出して/u }).waitFor();
});

test("パンチ穴の目印は紙面を組み直さずに出し入れし、紙を動かしても画面に枠が付かない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "ja-JP" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const source = "# 題\n\n" + "本文の行を並べます。".repeat(400);
  await page.locator("#file-input").setInputFiles({ name: "穴.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await page.locator("#pages .markdown-page").nth(1).waitFor();
  await page.evaluate(() => { window.firstPage = document.querySelector("#pages .markdown-page"); });
  const holes = () => page.locator("#pages > .spread > .page").evaluateAll(pages => pages.map(sheet =>
    [...sheet.querySelectorAll(".hole")].map(hole => hole.dataset.edge)));
  const button = page.locator("#setting-binding button");
  const before = (await holes())[0].length > 0;
  for (const shown of [!before, before, !before]) {
    await button.click();
    await page.waitForFunction(shown => Boolean(document.querySelector("#pages .hole")) === shown, shown);
    assert.equal(await button.getAttribute("aria-pressed"), String(shown));
    assert.equal(await page.evaluate(() => window.firstPage === document.querySelector("#pages .markdown-page")), true);
  }
  if (before) await button.click();
  const edges = await holes();
  assert.ok(edges.every((sheet, index) => sheet.length === 2 && sheet.every(edge => edge === (index % 2 ? "right" : "left"))));

  const view = page.locator("#view");
  await view.click({ position: { x: 8, y: 8 } });
  await page.keyboard.press("Space");
  assert.equal(await view.evaluate(element => element.matches(":focus-visible")), true);
  assert.equal(await view.evaluate(element => getComputedStyle(element).outlineStyle), "none");
});

test("強調の色は ** と * の両方に効き、「＋」から紙で読める18色を選べる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const open = async text => {
    await page.locator("#file-input").setInputFiles({ name: "色.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
    await page.locator("#pages strong").first().waitFor();
    await page.waitForFunction(() => !document.getElementById("print-button").disabled);
  };
  const inkIs = (selector, color) => page.waitForFunction(([selector, color]) =>
    getComputedStyle(document.querySelector("#pages " + selector)).color === color, [selector, color]);
  const chip = (key, color) => page.locator(`.row[data-setting="${key}"] [data-color="${color}"]`);
  await open("# 旅の**記録**\n\n**太い**話。\n\n> 引用の**文**。");
  assert.equal(await page.locator("#setting-sc").isVisible(), true);
  assert.equal(await page.locator("#setting-em").isVisible(), false);
  await chip("hc1", "blue").click();
  await inkIs("h1 strong", "rgb(32, 94, 166)");
  await chip("sc", "purple").click();
  for (const place of ["p strong", "h1 strong", "blockquote strong"]) await inkIs(place, "rgb(94, 64, 157)");

  await open("# 旅\n\n**太い**話と*形だけ*の話。");
  await inkIs("p em", "rgb(94, 64, 157)");
  await chip("sc", "purple").click();
  await inkIs("p em", "rgb(94, 64, 157)");
  await inkIs("p strong", "rgb(94, 64, 157)");

  const popover = page.locator("#color-popover");
  const more = page.locator("#setting-sc");
  await more.click();
  await popover.waitFor();
  assert.equal(await more.getAttribute("aria-expanded"), "true");
  assert.equal(await popover.locator(".color-swatch").count(), 18);
  assert.equal(await popover.locator('[aria-pressed="true"]').getAttribute("title"), "紫 600");
  const box = await popover.boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280 && box.y + box.height <= 800);
  await popover.getByRole("button", { name: "緑 800", exact: true }).click();
  await inkIs("p strong", "rgb(61, 76, 7)");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await inkIs("p strong", "rgb(22, 79, 74)");
  assert.equal(await popover.locator("input").count(), 0);
  await page.keyboard.press("Escape");
  assert.equal(await popover.isVisible(), false);
  assert.equal(await more.getAttribute("value"), "#164f4a");

  const imported = [
    "inline-strong { font-color: #af3029 }",
    "inline-emphasis { font-color: #205ea6 }",
  ].join("\n");
  await page.locator("#file-input").setInputFiles({ name: "色の違うスタイル.ulss", mimeType: "text/plain", buffer: Buffer.from(imported) });
  await inkIs("p strong", "rgb(175, 48, 41)");
  await inkIs("p em", "rgb(32, 94, 166)");
  const { parseULSS } = await import("../src/ulss/parse.js");
  const exportedColors = async () => {
    await chooseExport(page, "export-style");
    const downloading = page.waitForEvent("download");
    await page.locator("#export-form").getByRole("button", { name: "ダウンロード", exact: true }).click();
    const download = await downloading;
    const { settings: { sc, ec } } = parseULSS(await readFile(await download.path(), "utf8"));
    return [sc, ec];
  };
  assert.deepEqual(await exportedColors(), ["#af3029", "#205ea6"]);
  await chip("sc", "purple").click();
  await inkIs("p em", "rgb(94, 64, 157)");
  assert.deepEqual(await exportedColors(), ["#5e409d", "#5e409d"]);
});

test("注の区切り線は、選んだ太さのまま PDF に入る", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await page.locator("#file-input").setInputFiles({ name: "線.md", mimeType: "text/markdown", buffer: Buffer.from("# 題\n\n本文[^a]。\n\n[^a]: 註。") });
  await page.locator("#pages .fn").first().waitFor();
  await page.locator("#notes-details summary").click();
  for (const weight of ["0.5", "0.75", "1", "2"]) {
    await page.locator("#setting-dw").fill(weight);
    await page.locator("#setting-dw").press("Tab");
    await page.waitForFunction(scale => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector("#pages .fn"), "::before").transform).d - scale) < .001,
      Number(weight) * 4 / 3);
  }
});

/** An uncompressed ZIP archive. The reader doesn't check CRCs. */
function storedZip(files) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const path = Buffer.from(name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(path.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(path.length, 28);
    entry.writeUInt32LE(offset, 42);
    local.push(head, path, data);
    central.push(entry, path);
    offset += head.length + path.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

test("公開画面から原稿を開き、調整・印刷・書き出し・終了まで操作できる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1370, height: 920 } });
  const origin = "http://127.0.0.1:" + server.address().port;
  const disallowed = [];
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.route("**/*", route => {
    const request = route.request();
    if (new URL(request.url()).origin === origin && request.method() === "GET") return route.continue();
    disallowed.push(request.method());
    return route.abort();
  });
  await page.goto(origin + "/index.html");
  await page.getByRole("button", { name: "ファイルを選ぶ" }).waitFor();
  const previewLabel = await page.locator("#welcome .preview-label").isVisible();
  assert.equal(await page.locator("#welcome h1").innerText(), previewLabel ? "Polytype.Preview" : "Polytype.");
  const browserNote = page.locator(".wordmark + .browser-note");
  assert.equal(await browserNote.isVisible(), true);
  await page.setViewportSize({ width: 1279, height: 920 });
  assert.equal(await browserNote.isVisible(), false);
  await page.setViewportSize({ width: 1370, height: 920 });
  assert.equal(await page.locator("#workbench").isVisible(), false);
  assert.equal(await page.locator("#theme-button").isVisible(), false);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  const prefaceParagraphs = page.locator("#pages .tb > p");

  const preface = await readFile(path.join(root, "samples/plurality-preface-ja.md"), "utf8");
  const [title, ...lines] = preface.trim().split(/\n+/u).map(line => line.trimEnd());
  const notes = lines.filter(line => line.startsWith("[^VDem]: "));
  const body = lines.filter(line => !notes.includes(line));
  const legacyPreface = [title, "> 保存済みの引用を残す。", ...body, "", ...notes, ""].join("\n");
  await page.evaluate(async original => {
    const { loadSession, saveSession } = await import("/src/storage.js");
    const session = loadSession();
    session.manuscript = {
      id: "old-preface", name: "plurality-preface-ja.md", lang: "ja", mode: "markdown",
      opened: Date.now(), original, source: original,
    };
    saveSession(session);
  }, legacyPreface);
  await page.reload();
  await prefaceParagraphs.nth(8).waitFor();
  assert.equal(await prefaceParagraphs.count(), 9);
  assert.equal(await page.locator('#setting-lineBreaks [aria-pressed="true"]').getAttribute("data-value"), "markdown");
  await page.locator("#document-name").click();
  assert.equal(await page.locator("#close-document").count(), 0);
  await page.locator("#mobile-finish").click();
  await page.locator("#finish-form .destructive").click();
  await page.locator("#restart").click();
  await page.locator('[data-sample="en"]').click();
  await page.locator("#pages").getByRole("heading", { name: "Seeing Plural", exact: true }).waitFor({ timeout: 90000 });
  assert.equal(await page.locator("#pages").getAttribute("lang"), "en");
  await page.locator("#pages").getByRole("heading", { name: "Conclusion", exact: true }).waitFor();
  assert.ok(await page.locator('#pages figure img[src*="/library/plurality-public/"]').count() > 0);
  assert.equal(await page.getByText(/This figure contains a screenshot/u).count(), 4);
  assert.equal(await page.getByText(/The quotation that appeared here/u).count(), 1);

  const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50"/></svg>');
  await page.locator("#file-input").setInputFiles({
    name: "確認.md", mimeType: "text/markdown",
    buffer: Buffer.from("# 第一頁\n本文です。\n![見本](images/local.svg)\n# 第二頁\n二枚目の文章です。"),
  });
  await page.locator("#pages").getByRole("heading", { name: "第二頁", exact: true }).waitFor();
  assert.equal(await page.locator("#image-button strong").getAttribute("hidden"), null);
  await page.locator("#image-input").setInputFiles({ name: "local.svg", mimeType: "image/svg+xml", buffer: image });
  await page.locator("#pages figure img").waitFor();
  assert.equal(await page.locator("#image-button strong").getAttribute("hidden"), "");
  assert.equal(await page.locator("#pages figure img").evaluate(img => img.naturalWidth), 80);
  assert.equal(await page.locator("#pages .page").count(), 2);
  await page.locator("#toc-toggle").click();
  assert.equal(await page.locator("#toc button").count(), 2);
  await page.locator("#toc button").last().click();
  assert.equal(await page.locator('#toc [aria-current="true"]').textContent(), "第二頁");
  await page.locator("#page-source").click();
  assert.match(await page.locator("#src").textContent(), /^# 第二頁\s+二枚目の文章です。/u);
  await page.locator("#source-previous").click();
  assert.match(await page.locator("#src").textContent(), /^# 第一頁[\s\S]+!\[見本\]\(images\/local.svg\)/u);
  await page.locator("#source-dialog [data-dismiss]").click();
  assert.equal(await page.locator("#zoom-real").getAttribute("aria-pressed"), "true");
  await page.locator("#zoom-fit").click();
  assert.equal(await page.locator("#zoom-fit").getAttribute("aria-pressed"), "true");
  await page.locator("#zoom-in").click();
  const manual = await page.locator("#zoom-value").textContent();
  await page.locator("#panel-toggle").click();
  // The settings icon must not turn into the contents icon, its mirror image.
  assert.equal(await page.locator("#panel-toggle svg").evaluate(icon => getComputedStyle(icon).transform), "none");
  assert.equal(await page.locator("#side").isVisible(), false);
  assert.equal(await page.locator("#zoom-value").textContent(), manual);
  await page.locator("#panel-toggle").click();
  await page.locator("#setting-mt").fill("30");
  await page.locator("#setting-mt").blur();
  await page.waitForFunction(() => document.querySelector("#pages .page")?.style.getPropertyValue("--paper-top") === "30mm");

  await page.locator("#template-name").click();
  assert.equal(await page.locator("#presets .preset").count(), 3);
  await page.locator('#templates [data-save-style]:is([data-save-style="new"], [data-save-style="copy"]):visible').click();
  await page.locator("#saved-style-name").fill("手元のスタイル");
  await page.locator("#saved-style-details > summary").click();
  await page.locator("#saved-style-author").fill("組版テスト作者");
  await page.locator("#saved-style-form").getByRole("button", { name: "保存", exact: true }).click();
  assert.match(await page.locator("#template-name").textContent(), /手元のスタイル/u);
  await page.locator("#template-name").click();
  assert.equal(await page.locator('#presets .preset:not([data-built-in])[aria-pressed="true"]').textContent(), "手元のスタイルA4");
  await page.locator("#style-library").click();
  await page.locator("#style-search").fill("組版テスト作者");
  assert.equal(await page.locator("#style-results li").count(), 1);
  await page.getByRole("button", { name: "スタイル名を変更", exact: true }).click();
  await page.locator("#saved-style-name").fill("改名したスタイル");
  await page.locator("#saved-style-form").getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("button", { name: "改名したスタイル", exact: true }).click();
  assert.equal(await page.locator("#template-name").textContent(), "改名したスタイル");

  await chooseExport(page, "export-style");
  assert.equal(await page.locator("#export-title").textContent(), ".ulss をダウンロード");
  assert.match(await page.locator('#export-form [data-text="exportHint"]').textContent(), /^今の設定の控えです。/u);
  await page.locator("#style-name").fill("確認スタイル");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "ダウンロード", exact: true }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "確認スタイル.ulss");
  const exported = await readFile(await download.path(), "utf8");
  assert.match(exported, /page-inset-top: 30mm/u);

  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = [...document.querySelectorAll("#pages .page:not([data-print-skip])")].map(element => element.querySelector(".pn").textContent).join(",");
    };
  });
  await chooseExport(page, "print-button");
  assert.equal(await page.locator("#print-range-hint").isVisible(), false);
  await page.locator('[name="print-range"][value="selected"]').check();
  assert.equal(await page.locator("#print-range-hint").isVisible(), true);
  await page.locator("#print-range").fill("3");
  await page.getByRole("button", { name: "印刷する", exact: true }).click();
  assert.equal(await page.locator("#print-error").isVisible(), true);
  await page.locator("#print-range").fill("2");
  await page.getByRole("button", { name: "印刷する", exact: true }).click();
  assert.equal(await page.locator("body").getAttribute("data-printed"), "2");
  const pdf = await page.pdf({ preferCSSPageSize: true });
  assert.equal((pdf.toString("latin1").match(/\/Type \/Page\b/gu) ?? []).length, 1);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  await page.reload();
  await page.locator("#pages figure img").waitFor();
  assert.equal(await page.locator("#pages figure img").evaluate(img => img.naturalWidth), 80);
  assert.equal(await page.locator("#template-name").textContent(), "改名したスタイル");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobile-adjust").click();
  assert.equal(await page.locator("#side").isVisible(), true);
  assert.equal(await page.locator("#pages .spread").count(), 2);
  await page.locator("#close-adjust").click();
  assert.equal(await page.locator("#side").isVisible(), false);
  if (await page.locator("#next-page").isEnabled()) await page.locator("#next-page").click();
  await page.locator("#previous-page").click();
  assert.equal(await page.locator("#pages .page:visible").count(), 1);
  assert.equal(await page.locator("#page-buttons").textContent(), "1 / 2");
  await page.locator("#next-page").click();
  assert.equal(await page.locator("#page-buttons").textContent(), "2 / 2");
  await page.setViewportSize({ width: 1370, height: 920 });
  await page.locator("#document-name").click();
  await page.locator("#mobile-finish").click();
  await page.getByRole("button", { name: "消して終了", exact: true }).click();
  await page.getByRole("heading", { name: "またね。", exact: true }).waitFor();
  assert.equal(await page.locator("#finished-details").textContent(), "原稿も画像も全て消しました。");
  assert.equal(await page.locator("#finished .finish-mark > g > g").count(), 7);
  assert.equal(await page.locator('#finished .finish-mark path[pathLength="1"]').count(), 4);
  assert.equal(await page.locator("#finished .finish-mark path").first().evaluate(path => getComputedStyle(path).animationName), "finish-cloth");
  await page.locator("#restart").click();
  await page.getByRole("button", { name: "ファイルを選ぶ" }).waitFor();
  await page.reload();
  assert.equal(await page.locator("#workbench").isVisible(), false);

  const folder = await mkdtemp(path.join(tmpdir(), "polytype-style-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const extraRules = "\ndocument-settings { column-count: 2 }\ndefaults { ligatures: all }\n" +
    'area-header:right-page { content: "%heading-1" }\n';
  await writeFile(path.join(folder, "Style.ulss"), exported + extraRules);
  await writeFile(path.join(folder, "Info.plist"), '<?xml version="1.0"?><plist><dict><key>styleSheet</key><string>Style.ulss</string></dict></plist>');
  execFileSync("zip", ["-q", "確認.ulstyle", "Style.ulss", "Info.plist"], { cwd: folder });
  await page.locator("#file-input").setInputFiles(path.join(folder, "確認.ulstyle"));
  await page.locator("#pages").getByRole("heading", { name: "組版チェック用サンプル", exact: true }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.locator("#welcome").isVisible(), true);
  await page.locator("#file-input").setInputFiles({ name: "再書き出し.md", mimeType: "text/markdown",
    buffer: Buffer.from("# 再書き出し\n\n読み込んだスタイルを使います。") });
  await page.locator("#pages").getByRole("heading", { name: "再書き出し", exact: true }).waitFor();
  await page.locator("#setting-mt").fill("31");
  await page.locator("#setting-mt").blur();
  await chooseExport(page, "export-style");
  const reexport = page.waitForEvent("download");
  await page.getByRole("button", { name: "ダウンロード", exact: true }).click();
  const updatedStyle = await readFile(await (await reexport).path(), "utf8");
  assert.ok(updatedStyle.includes(extraRules));
  assert.match(updatedStyle, /page-inset-top: 31mm\s*\}\s*$/u);
  await page.locator("#language").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await page.locator("#pages").getByRole("heading", { name: "再書き出し", exact: true }).waitFor();
  await page.getByRole("link", { name: "About Polytype", exact: true }).click();
  const importHeading = page.getByRole("heading", { name: "Bring in a style from Ulysses" });
  const installHeading = page.getByRole("heading", { name: "Add a style to Ulysses" });
  await importHeading.waitFor();
  assert.equal(await page.getByRole("link", { name: "Source", exact: true }).getAttribute("href"), "https://github.com/kiyoharamurasaki/polytype");
  for (const heading of [importHeading, installHeading]) assert.equal(await heading.evaluate(el => el.nextElementSibling.children.length), 3);
  const coffee = page.getByRole("link", { name: "buy the author a coffee" });
  assert.equal(await coffee.getAttribute("href"), "https://ko-fi.com/kiyoharamurasaki");
  await page.getByRole("link", { name: "Legal notice" }).click();
  await page.getByRole("heading", { name: "Legal notice", exact: true }).waitFor();
  assert.equal(await page.locator("article dt").count(), 11);
  const email = page.getByRole("link", { name: "info@polytype.ink", exact: true });
  assert.equal(await email.getAttribute("href"), "mailto:info@polytype.ink");
  assert.equal(await email.evaluate(link => link.closest("dd").textContent.trim()), "info@polytype.ink");
  await page.goBack();
  await importHeading.waitFor();
  assert.equal(await page.locator("#theme-button").isVisible(), false);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await page.locator("#language").click();
  assert.deepEqual(await page.getByRole("menuitemradio").allTextContents(), ["日本語", "English"]);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Polytype", exact: true }).click();
  await page.locator("#pages").getByRole("heading", { name: "再書き出し", exact: true }).waitFor();
  assert.equal(await page.locator("#setting-font").inputValue(), "Baskerville");
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");

  await page.locator("#template-name").click();
  await page.locator("#style-library").click();
  assert.equal(await page.locator("#style-language").inputValue(), "en");
  assert.equal(await page.locator("#style-results li").count(), 3);
  await page.locator("#style-language").selectOption("");
  assert.equal(await page.locator("#style-results li").count(), 7);
  await page.locator("#style-results li").filter({ hasText: "改名したスタイル" })
    .getByRole("button", { name: "Delete style", exact: true }).click();
  await answer(page, "Delete “改名したスタイル”?", true);
  assert.equal(await page.locator("#library-dialog").isVisible(), true);
  assert.equal(await page.locator("#style-results li").count(), 6);
  await page.locator("#library-dialog [data-dismiss]").click();

  await page.evaluate(async () => {
    const directory = await navigator.storage.getDirectory();
    const handle = await directory.getFileHandle("Entwurf.md", { create: true });
    window.replaceFileContent = async content => {
      const file = await handle.createWritable();
      await file.write(content);
      await file.close();
    };
    await window.replaceFileContent("# Datei\n\nEine Zeile\nNoch eine Zeile");
    window.showOpenFilePicker = async () => [handle];
  });
  await page.locator("#document-name").click();
  await page.locator("#reopen").click();
  await page.locator("#replace-confirm").click();
  await page.locator("#pages").getByRole("heading", { name: "Datei", exact: true }).waitFor();
  await page.locator("#document-name").click();
  assert.match(await page.locator("#reload-hint").textContent(), /load on their own/u);
  assert.equal(await page.locator('#setting-lineBreaks [aria-pressed="true"]').getAttribute("data-value"), "ulysses");
  await page.keyboard.press("Escape");
  await page.locator('#setting-lineBreaks [data-value="markdown"]').click();
  await page.evaluate(async () => {
    await window.replaceFileContent("# Aktualisiert\n\nEine Zeile\nNoch eine Zeile");
    window.dispatchEvent(new Event("focus"));
  });
  await page.locator("#pages").getByRole("heading", { name: "Aktualisiert", exact: true }).waitFor();
  assert.equal(await page.locator('#setting-lineBreaks [aria-pressed="true"]').getAttribute("data-value"), "markdown");
  await page.reload();
  await page.locator("#pages").getByRole("heading", { name: "Aktualisiert", exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector("#reload-hint").textContent.includes("load on their own"));

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#document-name").click();
  await page.locator("#mobile-finish").click();
  await page.locator("#clear-style").check();
  await page.locator('#finish-form [data-text="deleteFinish"]').click();
  await page.getByRole("heading", { name: "See you.", exact: true }).waitFor();
  assert.equal(await page.locator("#finished-details").textContent(), "Your manuscript, images and current settings are cleared.");
  assert.equal(await page.locator("#finished-styles").isVisible(), false);
  assert.equal(await page.locator("#finished .finish-mark path").first().evaluate(path => getComputedStyle(path).animationName), "none");
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(disallowed, []);
});

test("終えるとき、保存した自分のスタイルは残し、残っていることを書く", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const finish = async clear => {
    await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from("# 旅\n\n本文。") });
    await page.waitForFunction(() => document.querySelector("#pages .tb") && !document.querySelector("#print-button").disabled);
    await page.locator("#document-name").click();
    await page.locator("#mobile-finish").click();
    if (clear) await page.locator("#clear-style").check();
    await page.locator('#finish-form [data-text="deleteFinish"]').click();
    await page.locator("#finished").waitFor();
    const lines = await page.locator("#finished p:visible").allTextContents();
    await page.locator("#restart").click();
    return lines;
  };
  assert.deepEqual(await finish(true), ["原稿と画像、調整中の設定を消しました。"]);
  await page.evaluate(async () => {
    const { defaults } = await import("./src/settings.js");
    localStorage.setItem("polytype.styles.v1", JSON.stringify({ noteGapUnit: "pt", hidden: [],
      styles: [{ id: "binder", name: "binder", language: "ja", settings: { ...defaults }, pinned: true }] }));
  });
  await page.reload();
  assert.deepEqual(await finish(true), ["原稿と画像、調整中の設定を消しました。"]);
  await page.evaluate(() => {
    const shelf = JSON.parse(localStorage.getItem("polytype.styles.v1"));
    shelf.styles[0].layout = { cover: true, toc: false };
    localStorage.setItem("polytype.styles.v1", JSON.stringify(shelf));
  });
  await page.reload();
  assert.deepEqual(await finish(true), ["原稿と画像、調整中の設定を消しました。", "保存した自分のスタイルは残っています。"]);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("polytype.styles.v1")).styles[0].layout),
    { cover: true, toc: false });
  await page.evaluate(async () => {
    const { defaults } = await import("./src/settings.js");
    localStorage.setItem("polytype.styles.v1", JSON.stringify({ noteGapUnit: "pt", hidden: [],
      styles: [{ id: "mine", name: "mine", language: "ja", settings: { ...defaults, size: 11 } }] }));
  });
  await page.reload();
  assert.deepEqual(await finish(true), ["原稿と画像、調整中の設定を消しました。", "保存した自分のスタイルは残っています。"]);
  assert.deepEqual(await finish(false), ["原稿も画像も全て消しました。"]);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("polytype.styles.v1")).styles.length), 1);
});

test("紙の上のリンクはふつうに押しても離れず、注の線の上は大きくあかない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await context.route("https://example.com/**", route => route.fulfill({ contentType: "text/html", body: "ok" }));
  const page = await context.newPage();
  const start = "http://127.0.0.1:" + server.address().port + "/index.html";
  await page.goto(start);
  const notes = Array.from({ length: 40 }, (_, i) => i + 1);
  const text = "# 旅\n\n[外](https://example.com/)と[中](#later)と本文。\n\n" +
    notes.map(i => "本文を続けて、行を重ねる。".repeat(9 + i % 4) + "[^" + i + "]\n\n").join("") + "## 後ろ {#later}\n\n本文。\n\n" +
    notes.map(i => "[^" + i + "]: " + "注の文を続ける。".repeat(3 + i % 3 * 5) + "\n").join("\n");
  await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await page.waitForFunction(() => document.querySelectorAll("#pages .tb").length > 2 && !document.querySelector("#print-button").disabled);
  const left = await page.evaluate(() => [...document.querySelectorAll("#pages .markdown-page")].slice(0, -1).map(sheet => {
    const body = sheet.querySelector(".tb");
    const last = body.lastElementChild;
    return body.offsetTop + body.clientHeight - last.offsetTop - last.offsetHeight;
  }));
  assert.ok(left.length > 1 && left.every(room => room >= -1 && room < 3.5 * 24.5), JSON.stringify(left));
  const outside = page.locator('#pages a[href="https://example.com/"]');
  await outside.click();
  await page.waitForTimeout(200);
  assert.equal(page.url().split("#")[0], start);
  assert.equal(context.pages().length, 1);
  const opened = context.waitForEvent("page");
  await outside.click({ modifiers: ["ControlOrMeta"] });
  const fromPointer = await opened;
  await fromPointer.waitForURL("https://example.com/");
  await fromPointer.close();
  const entered = context.waitForEvent("page");
  await outside.press("Enter");
  const fromKeyboard = await entered;
  await fromKeyboard.waitForURL("https://example.com/");
  await fromKeyboard.close();
  assert.equal(page.url(), start);
  await page.locator("#pages a", { hasText: "中" }).click();
  await page.waitForFunction(() => document.querySelector("#view").scrollTop > 100);
});

test("ページが余っても、見出しの上の空きはいつも同じで、余りはページの下に残る", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  // A code block that moves to the next page as a whole leaves a few lines empty.
  const text = Array.from({ length: 12 }, (_, i) => "# 章" + i + "\n\n" + "本文を続けて、行を重ねる。\n\n".repeat(9) + "### 節\n\n" +
    "本文を続けて、行を重ねる。\n\n".repeat(8 + i) + "```\n" + "code\n".repeat(6) + "```\n\n本文。").join("\n\n");
  await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await page.waitForFunction(() => document.querySelectorAll("#pages .tb").length > 6 && !document.querySelector("#print-button").disabled);
  const gaps = await page.evaluate(() => [...document.querySelectorAll("#pages .markdown-page")].flatMap(sheet => {
    const heading = sheet.querySelector(".tb > h3");
    if (!heading || sheet.querySelector(".tb > pre") ) return [];
    const row = parseFloat(getComputedStyle(heading).lineHeight);
    const foot = sheet => {
      const area = sheet.querySelector(".tb");
      const last = area.lastElementChild;
      return area.offsetTop + area.clientHeight - last.offsetTop - last.offsetHeight;
    };
    const above = element => element.offsetTop - element.previousElementSibling.offsetTop - element.previousElementSibling.offsetHeight;
    return [{ heading: above(heading) / row, paragraph: above(heading.previousElementSibling),
      after: above(heading.nextElementSibling) / row, foot: foot(sheet) / row }];
  }));
  assert.ok(gaps.some(gap => gap.foot > 1.9), JSON.stringify(gaps));
  // One row from the setting, and nothing between paragraphs.
  assert.ok(gaps.every(gap => Math.abs(gap.heading - 1) < .1 && Math.abs(gap.paragraph) <= 1), JSON.stringify(gaps));
  assert.ok(gaps.every(gap => Math.abs(gap.after - 1) < .1), JSON.stringify(gaps));
  assert.equal(await page.locator("#pages .tb > h1 + *").evaluateAll(elements =>
    elements.filter(element => element.style.marginBlockStart).length), 0);
});

test("区切りは中央の短い線で、上下に1行ずつあき、章の直前と最後には出ない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const text = "# 章\n\n前の文。\n\n---\n\n後の文。\n\n> 引用。\n\n---\n\n### 節\n\n文。\n\n---\n\n# 次の章\n\n"
    + "本文一行。\n\n".repeat(31) + "---\n\n# 最後の章\n\n文。\n\n---\n";
  await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await page.waitForFunction(() => document.querySelectorAll("#pages h1").length === 3 && !document.querySelector("#print-button").disabled);
  const rules = await page.locator("#pages .paragraph-divider").evaluateAll(dividers => dividers.map(divider => {
    const row = parseFloat(getComputedStyle(divider.parentElement).lineHeight);
    const previous = divider.previousElementSibling;
    const next = divider.nextElementSibling;
    const rule = getComputedStyle(divider, "::before");
    return {
      above: Math.round((divider.offsetTop - previous.offsetTop - previous.offsetHeight) / row * 10) / 10,
      below: next && Math.round((next.offsetTop - divider.offsetTop - divider.offsetHeight) / row * 10) / 10,
      height: Math.round(divider.offsetHeight / row * 10) / 10,
      width: Math.round(parseFloat(rule.width) / 96 * 25.4),
      weight: Math.round(parseFloat(rule.borderTopWidth) * new DOMMatrix(rule.transform).d * .75 * 100) / 100,
      shown: rule.visibility === "visible",
    };
  }));
  const rule = { above: 1, below: 1, height: 1, width: 13, weight: .25, shown: true };
  assert.deepEqual(rules, [rule, rule]);
  assert.equal(await page.locator("#pages .tb > :only-child.paragraph-divider").count(), 0);
});

test("①②③や・の行が改行で並ぶ段落は、どの行も同じ位置から始まる", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const text = "はじめの段落。\n\n次のようなものだ。\n\n①資金不足  \n②**市場**の欠如  \n③調整の失敗\n\n・**職場**  \n・保健\n\nふつうの行  \n次の行\n\n①だけの段落。\n\n・だけの段落。\n\n1.5倍にする。\n";
  await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await page.locator("#pages .marked-lines").first().waitFor();
  const starts = await page.locator("#pages .tb > p").evaluateAll(paragraphs => paragraphs.map(paragraph => {
    const left = paragraph.getBoundingClientRect().left;
    const lines = [0];
    for (const node of paragraph.childNodes) if (node.nodeName === "BR") lines.push([...paragraph.childNodes].indexOf(node) + 1);
    return lines.map(index => {
      const range = document.createRange();
      const walker = document.createTreeWalker(paragraph.childNodes[index], NodeFilter.SHOW_TEXT);
      const node = paragraph.childNodes[index].nodeType === 3 ? paragraph.childNodes[index] : walker.nextNode();
      const start = node.data.search(/\S/u);
      range.setStart(node, start);
      range.setEnd(node, start + 1);
      return range.getBoundingClientRect().left - left > 3;
    });
  }));
  assert.deepEqual(starts, [[true], [true], [false, false, false], [false, false], [true, false], [false], [false], [true]]);
});

test("手を入れていないテンプレートは言語に合わせて替わり、変えたものとドイツ語の保存ずみ設定は壊さない", async t => {
  const server = pageServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const choose = async name => {
    await page.locator("#language").click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  };
  await page.locator("#file-input").setInputFiles({ name: "a.md", mimeType: "text/markdown", buffer: Buffer.from("# Title\n\nText.") });
  await page.locator("#pages h1").waitFor();
  const template = async () => [await page.locator("#template-name").textContent(), await page.locator("#template-changes").isVisible()];
  await choose("English");
  assert.deepEqual(await template(), ["Binder", false]);
  assert.equal(await page.locator("#setting-size").inputValue(), "11.5");
  await page.locator("#template-name").click();
  assert.deepEqual(await page.locator("#presets .preset").evaluateAll(items => items.map(item => item.dataset.styleId)), ["binderEn", "binderA5En", "basicEn"]);
  await page.locator('#presets [data-style-id="binderA5En"].preset').click();
  await choose("日本語");
  assert.deepEqual(await template(), ["和文 Binder A5", false]);
  await page.locator("#setting-mt").fill("30");
  await page.locator("#setting-mt").blur();
  await choose("English");
  assert.deepEqual(await template(), ["和文 Binder A5", true]);
  assert.equal(await page.locator("#setting-mt").inputValue(), "30");
  await page.evaluate(async () => {
    const { loadSession, saveSession } = await import("/src/storage.js");
    saveSession({ ...loadSession(), language: "de" });
  });
  await page.reload();
  await page.locator("#pages h1").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.equal(await page.locator("#setting-mt").inputValue(), "30");
});

test("the page buttons follow the spread being read, down to the last one", async t => {
  const server = pageServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  await page.locator("#file-input").setInputFiles(path.join(root, "samples/check.md"));
  await page.waitForFunction(() => document.querySelector("#pages > .spread") && !document.getElementById("print-button").disabled);
  const current = page.locator('#page-buttons [aria-current="page"]');
  const last = await page.locator("#page-buttons button").last().textContent();
  await page.locator("#page-buttons button").last().click();
  // Let the scroll event that follows the jump arrive.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(await current.textContent(), last);
  assert.equal(await page.locator("#next-page, #next").first().isDisabled(), true);
  await page.locator("#view").evaluate(view => { view.scrollTop = 0; });
  await page.waitForFunction(() => document.querySelector('#page-buttons [aria-current="page"]').textContent === "1");
  await page.locator("#view").evaluate(view => { view.scrollTop = view.scrollHeight; });
  await page.waitForFunction(text => document.querySelector('#page-buttons [aria-current="page"]').textContent === text, last);
  const single = await page.locator("#pages > .spread.last").evaluate(spread =>
    spread.firstElementChild.getBoundingClientRect().left - spread.getBoundingClientRect().left);
  assert.ok(Math.abs(single) < 1, "a single last page sits on the left of the spread");

  const source = Array.from({ length: 44 }, (_, i) => `# 章 ${i + 1}\n\n本文。`).join("\n\n");
  await page.locator("#file-input").setInputFiles({ name: "長い目次.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await page.locator("#toc button").last().waitFor({ state: "attached" });
  await page.waitForFunction(() => document.querySelectorAll("#toc button").length === 44 && !document.getElementById("print-button").disabled);
  await page.locator("#page-buttons button").last().click();
  assert.equal(await page.locator("#toc").isHidden(), true);
  await page.locator("#toc-toggle").click();
  assert.ok(await page.locator('#toc [aria-current="true"]').evaluate(button => {
    const item = button.getBoundingClientRect();
    const list = button.parentElement.getBoundingClientRect();
    return button.parentElement.scrollTop > 0 && item.top >= list.top && item.bottom <= list.bottom;
  }), "opening the contents makes the current heading visible");
});

test("初めて開くと、和文 Binder がパンチ穴・表紙・目次つきで選ばれている", async t => {
  const server = pageServer({ authorTemplate: true }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.POLYTYPE_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  const file = { name: "a.md", mimeType: "text/markdown", buffer: Buffer.from("# 題\n\n###### 作者\n\n文。\n\n## 節\n\n文。\n\n### 小さな節\n\n文。[^a]\n\n[^a]: 註。\n") };
  const ready = () => page.waitForFunction(() => document.querySelector("#pages h1") && !document.querySelector("#print-button").disabled);
  const book = () => page.evaluate(() => ({
    cover: Boolean(document.querySelector("#pages [data-front='cover']")),
    contents: Boolean(document.querySelector("#pages .printed-toc-leader")),
    ...Object.fromEntries(["binding", "cover", "toc"].map(key => ["set-" + key, document.querySelector(`#setting-${key} button`).getAttribute("aria-pressed")])),
    name: document.getElementById("template-name").textContent,
    changed: !document.getElementById("template-changes").hidden,
  }));
  const complete = { cover: true, contents: true, "set-binding": "true", "set-cover": "true", "set-toc": "true", name: "和文 Binder", changed: false };
  await page.locator("#file-input").setInputFiles(file);
  await ready();
  assert.deepEqual(await book(), complete);
  await page.reload();
  await ready();
  assert.deepEqual(await book(), complete);

  const language = async name => {
    await page.locator("#language").click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
    await ready();
  };
  await language("English");
  assert.deepEqual(await book(), { cover: false, contents: false, "set-binding": "false", "set-cover": "false",
    "set-toc": "false", name: "Binder", changed: false });
  await language("日本語");
  assert.deepEqual(await book(), complete);

  // What people change is kept, and choosing the template again brings the cover back.
  await page.locator("#setting-cover button").click();
  await page.waitForFunction(() => !document.querySelector("#pages [data-front='cover']"));
  assert.equal((await book()).changed, true);
  await language("English");
  assert.deepEqual(await book(), { ...complete, cover: false, "set-cover": "false", changed: true });
  await language("日本語");
  await page.reload();
  await ready();
  assert.equal((await book()).cover, false);
  await page.locator("#template-name").click();
  await page.locator('#presets .preset[data-style-id="binder"]').click();
  await page.waitForFunction(() => document.querySelector("#pages [data-front='cover']"));
  assert.deepEqual(await book(), complete);

  // Pinning it does not make it a style of their own.
  await page.locator("#template-name").click();
  await page.locator('#presets .style-pin[data-style-id="binder"]').click();
  await page.keyboard.press("Escape");
  await page.locator("#document-name").click();
  await page.locator("#mobile-finish").click();
  await page.locator("#clear-style").check();
  await page.locator('#finish-form [data-text="deleteFinish"]').click();
  await page.locator("#finished").waitFor();
  assert.equal(await page.locator("#finished-styles").isVisible(), false);
  await page.locator("#restart").click();
  await page.locator("#file-input").setInputFiles(file);
  await ready();
  assert.deepEqual(await book(), complete);

  // An earlier pin saved the whole built-in template. Its pin survives the update to the shipped settings.
  await page.evaluate(async () => {
    const { defaults } = await import("/src/settings.js");
    localStorage.removeItem("polytype.session.v1");
    localStorage.setItem("polytype.styles.v1", JSON.stringify({ noteGapUnit: "pt", styles: [{ id: "binder", name: "和文 Binder",
      author: "Kiyohara Murasaki", language: "ja", paper: "A4", settings: defaults, file: "./styles/wabun-binder.ulss", pinned: true }] }));
  });
  await page.reload();
  await page.locator("#file-input").setInputFiles(file);
  await ready();
  assert.deepEqual(await book(), complete);
  await page.locator("#template-name").click();
  assert.equal(await page.locator('#presets .style-pin[data-style-id="binder"]').getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");

  // Reopening an existing manuscript keeps the choices it had before the new defaults.
  await page.evaluate(async () => {
    const { defaults } = await import("/src/settings.js");
    const { loadSession, saveSession } = await import("/src/storage.js");
    const session = loadSession();
    delete session.manuscript.cover;
    delete session.manuscript.toc;
    saveSession({ ...session, settings: defaults });
  });
  await page.reload();
  await ready();
  assert.deepEqual(await book(), { ...complete, cover: false, contents: false, "set-binding": "false", "set-cover": "false",
    "set-toc": "false", changed: true });
});
