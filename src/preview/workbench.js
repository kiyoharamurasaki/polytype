import { paginateMarkdown, cancelMarkdownRender, clearMarkdownPages } from "./paginate.js";
import { pageAnchor, restorePageAnchor } from "./anchor.js";
import { visibleHeading } from "./contents.js";
import { createCoverSheets, fitCoverText } from "./cover.js";
import { pageMarkdown } from "./page-source.js";
import { createZoom } from "./zoom.js";
import { bindPaperNavigation } from "./pan.js";
import { defaults, headingColors, headingLevels, paperSizes } from "../settings.js";

// These never move text to another line or page.
const paintOnlySettings = new Set(["unit", "binding", "tc", "sc", "ec", "qc", "blue", "cc", ...headingColors, "dl", "dp", "hd", "hda", "pna", "pnb"]);

// Black means "the same as the text around it", so bold words keep the colour of a heading or a quote.
const ownInk = value => value === defaults.tc ? "currentColor" : value;

// One long line for each printed line: a repeated tile would be blurred in the PDF.
const linkLine = color => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 3" preserveAspectRatio="none"><path fill="${color}" d="M0 2.6h1000V3H0z"/></svg>`)}")`;

function typography(root, settings) {
  const s = settings;
  const font = [s.latinFont === "inherit" ? null : s.latinFont, s.font].filter(Boolean).map(name => JSON.stringify(name)).join(", ");
  const fallback = /Sans|Gothic|Helvetica|Avenir/u.test(s.font)
    ? "sans-serif" : '"Hiragino Mincho ProN", "YuMincho", Georgia, serif';
  const values = {
    "body-font": font + ", " + fallback, "body-weight": s.weight,
    "body-size": s.size + "pt", "body-leading": s.lh / 100, "body-indent": s.indent + "em",
    "body-align": s.align === "justified" ? "justify" : "left", "body-hyphens": s.hyph === "yes" ? "auto" : "manual",
    "paragraph-gap": s.pgap + "pt", "ink": s.tc, "strong-ink": ownInk(s.sc), "emphasis-ink": ownInk(s.ec), "quote-ink": s.qc, "link-color": s.blue, "code-color": s.cc, "link-line": linkLine(s.blue),
    ...Object.fromEntries(headingLevels.flatMap(level => [
      ["heading-" + level + "-ink", s["hc" + level]],
      ["h" + level + "-size", s["h" + level] + "pt"],
      ["h" + level + "-before", s["h" + level + "t"] + "pt"],
    ])),
    "h1-after": s.h1b + "pt", "h1-align": s.h1a,
    "emphasis-slant": s.em === "italic" ? "italic" : "normal", "emphasis-weight": s.em === "bold" ? "bold" : "normal",
    "quote-slant": s.quote, "quote-align": s.qa === "justified" ? "justify" : s.qa,
    "math-gap": s.mathGap + "pt",
    "note-size": s.fn + "pt", "note-leading": s.fnlh + "pt", "note-gap": s.fnt + "pt",
    "note-align": (s.fna === "inherit" ? s.align : s.fna) === "justified" ? "justify" : "left",
    "note-rule-length": s.dl + "mm", "note-rule-weight": s.dw + "pt", "note-rule-scale": s.dw * 4 / 3, "note-rule-gap": s.ds + "pt",
    "note-rule-start": s.dp === "right" ? "auto" : "0", "page-number-bottom": s.pnb + "mm",
  };
  root.toggleAttribute("data-running-head", s.hd === "chapter" && s.paper !== "Kindle");
  for (const [name, value] of Object.entries(values)) {
    const property = "--" + name;
    if (root.style.getPropertyValue(property) !== String(value)) root.style.setProperty(property, value);
  }
}

/** The chapter name above each page. The page where the chapter starts already shows it as its heading. */
function runningHeads(pages) {
  let chapter = "";
  return pages.map(page => {
    const heading = page.querySelector(".tb > h1");
    if (!heading) return chapter;
    const copy = heading.cloneNode(true);
    copy.querySelectorAll("rt, [data-footnote], .katex-html, annotation").forEach(element => element.remove());
    chapter = copy.textContent.replace(/\u2060/gu, "").replace(/\s+/gu, " ").trim();
    return "";
  });
}

function addPageFurniture(page, pageNumber, settings, chapter) {
  page.dataset.pageNumber = pageNumber;
  if (settings.paper !== "Kindle") {
    const number = document.createElement("div");
    number.className = "pn";
    number.style.textAlign = settings.pna;
    number.textContent = pageNumber;
    page.append(number);
  }
  if (chapter && settings.paper !== "Kindle") {
    const head = document.createElement("div");
    head.className = "running-head";
    head.setAttribute("aria-hidden", "true");
    head.style.textAlign = settings.hda;
    head.textContent = chapter;
    page.append(head);
  }
}

function bindingEdge(sheet, settings) {
  if (sheet.dataset.front) return sheet.dataset.front === "blank" ? "right" : "left";
  return settings.ts === "yes" && sheet.dataset.pageNumber % 2 === 0 ? "right" : "left";
}

function addBindingGuides(page, edge, settings) {
  page.querySelectorAll(":scope > :is(.binding-guide, .hole)").forEach(guide => guide.remove());
  if (settings.binding !== "file") return;
  for (const [className, position] of [["binding-guide", ""], ["hole", "top"], ["hole", "bottom"]]) {
    const guide = document.createElement("span");
    guide.className = className;
    guide.dataset.edge = edge;
    guide.dataset.position = position;
    guide.setAttribute("aria-hidden", "true");
    page.append(guide);
  }
}

export function createWorkbench(elements, mobile, t, pageLabel) {
  const { root, view, wrap, toc, pageButtons, previous, next, count, zoomValue, zoomModes } = elements;
  let pages = [];
  let frontSheets = [];
  let spreads = [];
  let active = 0;
  let selectedSheet;
  let selectedAt;
  let renderedManuscript;
  let layout;
  let coverSource;
  let settings;
  let revision = 0;
  let contents = [];
  let currentHeading;
  let clickedHeadingAt;
  // Where the last jump to a spread ended. Near the end the view cannot scroll far enough to show it at the top.
  let arrivedAt;
  const spreadSize = () => !mobile.matches && (pages.length > 1 || frontSheets.length === 2) ? 2 : 1;

  function drawBindingGuides() {
    for (const sheet of [...frontSheets, ...pages]) addBindingGuides(sheet, bindingEdge(sheet, settings), settings);
  }

  function revealCurrentHeading() {
    if (!currentHeading || !toc.clientHeight) return;
    const list = toc.getBoundingClientRect();
    const item = currentHeading.button.getBoundingClientRect();
    if (item.top < list.top || item.bottom > list.bottom) toc.scrollTop += item.top - list.top - list.height / 3;
  }

  function highlight(entry) {
    if (currentHeading === entry) return;
    currentHeading?.button.removeAttribute("aria-current");
    entry?.button.setAttribute("aria-current", "true");
    currentHeading = entry;
    revealCurrentHeading();
  }

  function trackContents() {
    if (!contents.length || clickedHeadingAt === view.scrollTop) return;
    clickedHeadingAt = undefined;
    const top = view.getBoundingClientRect().top + parseFloat(getComputedStyle(view).paddingTop) + 1;
    const entry = contents.findLast(item => item.spread < active ||
      (item.spread === active && item.heading.getBoundingClientRect().top <= top));
    highlight(entry ?? contents.find(item => item.spread === active));
  }

  function navigation() {
    previous.disabled = active <= 0;
    next.disabled = active >= spreads.length - 1;
    count.value = pageLabel(pages.length, frontSheets.length);
    zoomModes.full.textContent = t(spreadSize() === 2 ? "zoomFull" : "zoomPage");
    if (mobile.matches) {
      const spread = spreads[active];
      pageButtons.textContent = !spread ? "" : spread.front
        ? t(spread.front === "cover" ? "cover" : "coverBack")
        : spread.range + " / " + pages.length;
      return;
    }
    const indexes = spreads.map((_, index) => index);
    const visible = indexes.length > 7
      ? indexes.filter(index => index === 0 || index === indexes.length - 1 || Math.abs(index - active) <= 1) : indexes;
    const buttons = visible.flatMap((index, i) => {
      const spread = spreads[index];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = spread.front ? t(spread.front === "cover" ? "cover" : "coverBack") : spread.range;
      if (index === active) button.setAttribute("aria-current", "page");
      button.dataset.spread = index;
      if (i && index - visible[i - 1] > 1) {
        const ellipsis = document.createElement("span");
        ellipsis.textContent = "…";
        return [ellipsis, button];
      }
      return [button];
    });
    const focus = pageButtons.contains(document.activeElement) ? document.activeElement.dataset.spread : undefined;
    pageButtons.replaceChildren(...buttons);
    if (focus !== undefined) pageButtons.querySelector('[data-spread="' + focus + '"]')?.focus({ preventScroll: true });
  }

  function track() {
    if (selectedAt !== view.scrollTop) {
      selectedSheet = selectedAt = undefined;
    }
    if (arrivedAt !== view.scrollTop) arrivedAt = undefined;
    if (!selectedSheet && arrivedAt === undefined && !mobile.matches && spreads.length > 1) {
      // The spread a third of the way down is the one being read, not a sliver of the one above it.
      const top = view.getBoundingClientRect().top + view.clientHeight / 3;
      let low = 0;
      let high = spreads.length - 1;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (spreads[middle].node.getBoundingClientRect().bottom > top) high = middle;
        else low = middle + 1;
      }
      if (view.scrollTop > 0 && view.scrollTop + view.clientHeight >= view.scrollHeight - 1) low = spreads.length - 1;
      if (low !== active) { active = low; navigation(); }
    }
    trackContents();
  }

  const zoom = createZoom(view, wrap, root, zoomValue, () => ({
    width: settings ? paperSizes[settings.paper][0] : 0,
    height: settings ? paperSizes[settings.paper][1] : 0,
    spread: spreadSize(),
  }), track, zoomModes);
  const resetPaperNavigation = bindPaperNavigation(view, zoom);

  function go(index) {
    const spread = spreads[index];
    if (!spread) return;
    active = index;
    selectedSheet = selectedAt = undefined;
    clickedHeadingAt = undefined;
    if (mobile.matches) {
      root.querySelector("[data-active]")?.removeAttribute("data-active");
      spread.node.dataset.active = "";
      zoom.apply();
      view.scrollTop = 0;
    } else {
      const padding = parseFloat(getComputedStyle(view).paddingTop);
      view.scrollTop += spread.node.getBoundingClientRect().top - view.getBoundingClientRect().top - padding;
      arrivedAt = view.scrollTop;
    }
    navigation();
    trackContents();
  }

  function currentSheet() {
    const spread = spreads[active]?.node;
    if (selectedAt === view.scrollTop && root.contains(selectedSheet)) return selectedSheet;
    return spread?.querySelector("[data-page-number]") ?? spread?.firstElementChild;
  }

  function showSheet(sheet) {
    const index = spreads.findIndex(({ node }) => node.contains(sheet));
    if (index < 0) return;
    go(index);
    selectedSheet = sheet;
    selectedAt = view.scrollTop;
  }

  function showHeading(heading) {
    showSheet(heading.closest(".page"));
    view.scrollTop += heading.getBoundingClientRect().top - view.getBoundingClientRect().top;
    selectedAt = view.scrollTop;
  }

  function arrange(showCover = false, sheet = currentSheet(), readingPosition) {
    if (!settings) return;
    const sheets = [...frontSheets, ...pages];
    spreads = [];
    for (let index = 0; index < sheets.length;) {
      const first = index === 0;
      const right = settings.ts === "yes" && first && !mobile.matches && sheets.length > 1;
      const size = right || (first && frontSheets.length) || mobile.matches ? 1 : Math.min(2, sheets.length - index);
      const left = size === 1 && !first && !mobile.matches;
      const spreadSheets = sheets.slice(index, index + size);
      const numbers = spreadSheets.map(sheet => sheet.dataset.pageNumber).filter(Boolean);
      const node = document.createElement("div");
      node.className = "spread" + (right ? " cover" : left ? " last" : "");
      node.append(...spreadSheets);
      spreads.push({
        node, start: index,
        range: numbers.join("–"),
        front: numbers.length ? undefined : spreadSheets[0].dataset.front,
      });
      index += size;
    }
    const anchoredPage = readingPosition && sheets.findLast(page => {
      const fragments = [...page.querySelectorAll('.tb > [data-source-block="' + readingPosition.block + '"]')];
      return fragments.some(element => Number(element.dataset.fragmentStart ?? 0) <= readingPosition.offset);
    });
    const offset = showCover ? 0 : anchoredPage ? sheets.indexOf(anchoredPage) : sheet ? sheets.findIndex(page => sheet.dataset.pageNumber
      ? page.dataset.pageNumber === sheet.dataset.pageNumber
      : page.dataset.front === sheet.dataset.front) : 0;
    root.replaceChildren(...spreads.map(item => item.node));
    const target = Math.max(0, spreads.findLastIndex(item => item.start <= offset));
    active = target;
    updateContents();
    if (!mobile.matches) zoom.apply();
    go(target);
    if (readingPosition && !showCover) restorePageAnchor(root, view, readingPosition);
    if (sheet && sheets[offset]) {
      selectedSheet = sheets[offset];
      selectedAt = view.scrollTop;
    }
  }

  function cancel() {
    revision++;
    cancelMarkdownRender(root);
  }

  function updateContents() {
    const indexes = new Map(spreads.map(({ node }, index) => [node, index]));
    contents = [...root.querySelectorAll(".tb :is(h1,h2,h3,h4,h5,h6)")].map(heading => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.dataset.level = heading.tagName[1];
      button.textContent = visibleHeading(heading);
      const entry = { heading, button, spread: indexes.get(heading.closest(".spread")) };
      button.addEventListener("click", () => {
        showHeading(heading);
        clickedHeadingAt = view.scrollTop;
        highlight(entry);
      });
      return entry;
    });
    clickedHeadingAt = undefined;
    toc.replaceChildren(...(contents.length ? contents.map(item => item.button) : [document.createTextNode(t("noHeading"))]));
    trackContents();
  }

  view.addEventListener("scroll", track, { passive: true });
  view.addEventListener("click", event => {
    const sheet = event.target.closest(".page");
    if (sheet?.parentElement.matches(".spread") && root.contains(sheet)) {
      selectedSheet = sheet;
      selectedAt = view.scrollTop;
    }
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest(".printed-toc-entry");
    if (link) {
      const heading = document.getElementById(link.getAttribute("href").slice(1));
      if (!heading || !root.contains(heading)) return;
      event.preventDefault();
      showHeading(heading);
      return;
    }
    // A click on the paper must not leave the page. The browser opens the link with Command or Control, and with the keyboard.
    if (event.detail && !event.target.closest('a[href^="#"]') && event.target.closest("a[href]")) event.preventDefault();
  });
  mobile.addEventListener("change", () => arrange());
  previous.addEventListener("click", () => go(active - 1));
  next.addEventListener("click", () => go(active + 1));
  pageButtons.addEventListener("click", event => {
    const button = event.target.closest("[data-spread]");
    if (button) go(Number(button.dataset.spread));
  });

  return {
    get pages() { return pages; },
    get frontSheets() { return frontSheets; },
    get missingImages() { return root.querySelectorAll("figure[data-missing-local-image]").length; },
    currentSheet, showSheet,
    sourceFor(sheet) {
      if (sheet.dataset.front === "cover") return coverSource;
      if (sheet.dataset.pageNumber && renderedManuscript) return pageMarkdown(sheet, renderedManuscript);
      return "";
    },
    zoom, navigation, updateContents, revealCurrentHeading,
    guides: enabled => root.toggleAttribute("data-guides", enabled),
    cancel,
    clear() {
      cancel();
      resetPaperNavigation();
      pages = []; frontSheets = []; spreads = []; active = 0;
      selectedSheet = selectedAt = renderedManuscript = coverSource = undefined;
      layout = undefined;
      clearMarkdownPages(root);
      zoom.apply();
      updateContents();
    },
    async render(manuscript, newSettings, images, language, front, contentsTitle) {
      const version = ++revision;
      settings = newSettings;
      const coverKey = JSON.stringify(front);
      if (layout && renderedManuscript === manuscript && layout.images === images &&
          layout.language === language && layout.coverKey === coverKey && layout.contentsTitle === contentsTitle &&
          Object.keys(newSettings).every(key => paintOnlySettings.has(key) || newSettings[key] === layout.settings[key])) {
        typography(root, newSettings);
        for (const [key, selector] of [["pna", ".pn"], ["hda", ".running-head"]]) {
          if (newSettings[key] === layout.settings[key]) continue;
          for (const element of root.querySelectorAll(selector)) element.style.textAlign = newSettings[key];
        }
        const bindingChanged = newSettings.binding !== layout.settings.binding;
        layout.settings = newSettings;
        if (bindingChanged) drawBindingGuides();
        return;
      }
      const [width, height] = paperSizes[newSettings.paper];
      const { mt, mb, mi, mo, ts } = newSettings;
      const sameManuscript = renderedManuscript === manuscript;
      await paginateMarkdown(root, manuscript, {
        images, width, height, margins: [mt, mb, mi, mo], twoSided: ts === "yes", contentsTitle,
        prepare(staging) {
          staging.lang = language;
          typography(staging, newSettings);
        },
        install(rendered) {
          if (version !== revision) return;
          const previousSheet = currentSheet();
          const readingPosition = sameManuscript && pageAnchor(previousSheet, view);
          root.lang = language;
          typography(root, newSettings);
          pages = rendered;
          renderedManuscript = manuscript;
          coverSource = front?.sourceText;
          const showCover = Boolean(front) && !frontSheets.length;
          frontSheets = front ? createCoverSheets(pages[0], front, ts === "yes") : [];
          const heads = runningHeads(pages);
          pages.forEach((page, index) => addPageFurniture(page, index + 1, newSettings, heads[index]));
          drawBindingGuides();
          arrange(showCover, previousSheet, readingPosition);
          for (const link of root.querySelectorAll('a[href]:not([href^="#"])')) {
            link.target = "_blank";
            link.rel = "noopener";
          }
          if (frontSheets.length) fitCoverText(frontSheets[0]);
          layout = { images, language, coverKey, contentsTitle, settings: newSettings };
        },
      });
    },
  };
}
