import { paginateMarkdown, cancelMarkdownRender, clearMarkdownPages } from "./paginate.js";
import { pageAnchor, restorePageAnchor } from "./anchor.js";
import { visibleHeading } from "./contents.js";
import { createCoverSheets, fitCoverText } from "./cover.js";
import { pageMarkdown } from "./page-source.js";
import { createZoom } from "./zoom.js";
import { bindPaperNavigation } from "./pan.js";
import { headingColors, headingLevels, paperSizes } from "../settings.js";

const paintOnlySettings = new Set(["unit", "tc", "ec", "qc", "blue", ...headingColors, "dl", "dp", "pna", "pnb"]);

function typography(root, settings) {
  const s = settings;
  const font = JSON.stringify(s.font);
  const fallback = /Sans|Gothic|Helvetica|Avenir/u.test(s.font)
    ? "sans-serif" : '"Hiragino Mincho ProN", "YuMincho", Georgia, serif';
  const values = {
    "body-font": font + ", " + fallback, "body-weight": s.weight,
    "body-size": s.size + "pt", "body-leading": s.lh / 100, "body-indent": s.indent + "em",
    "body-align": s.align === "justified" ? "justify" : "left", "body-hyphens": s.hyph === "yes" ? "auto" : "manual",
    "paragraph-gap": s.pgap + "pt", "ink": s.tc, "emphasis-ink": s.ec, "quote-ink": s.qc, "code-color": s.blue,
    ...Object.fromEntries(headingLevels.flatMap(level => [
      ["heading-" + level + "-ink", s["hc" + level]],
      ["h" + level + "-size", s["h" + level] + "pt"],
      ["h" + level + "-before", s["h" + level + "t"] + "pt"],
    ])),
    "h1-after": s.h1b + "pt", "h1-align": s.h1a,
    "emphasis-slant": s.em === "italic" ? "italic" : "normal", "emphasis-weight": s.em === "bold" ? "bold" : "normal",
    "quote-slant": s.quote, "quote-align": s.qa,
    "note-size": s.fn + "pt", "note-leading": s.fnlh + "pt", "note-gap": s.fnt + "mm",
    "note-rule-length": s.dl + "mm", "note-rule-weight": s.dw + "pt", "note-rule-gap": s.ds + "pt",
    "note-rule-start": s.dp === "right" ? "auto" : "0", "page-number-bottom": s.pnb + "mm",
  };
  for (const [name, value] of Object.entries(values)) {
    const property = "--" + name;
    if (root.style.getPropertyValue(property) !== value) root.style.setProperty(property, value);
  }
}

function addPageFurniture(page, pageNumber, settings) {
  page.dataset.pageNumber = pageNumber;
  if (settings.paper !== "Kindle") {
    const number = document.createElement("div");
    number.className = "pn";
    number.style.textAlign = settings.pna;
    number.textContent = pageNumber;
    page.append(number);
  }
  const edge = settings.ts === "yes" && pageNumber % 2 === 0 ? "right" : "left";
  addBindingGuides(page, edge, settings);
}

function addBindingGuides(page, edge, settings) {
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
  const { root, view, wrap, toc, pageButtons, previous, next, count, zoomValue, zoomModes, onPageClick } = elements;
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
  let provisional;

  function highlight(entry) {
    if (currentHeading === entry) return;
    currentHeading?.button.removeAttribute("aria-current");
    entry?.button.setAttribute("aria-current", "true");
    currentHeading = entry;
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
    if (!selectedSheet && !mobile.matches && spreads.length > 1) {
      const top = view.getBoundingClientRect().top + 20;
      let low = 0;
      let high = spreads.length - 1;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (spreads[middle].node.getBoundingClientRect().bottom > top) high = middle;
        else low = middle + 1;
      }
      if (low !== active) { active = low; navigation(); }
    }
    trackContents();
  }

  const zoom = createZoom(view, wrap, root, zoomValue, () => ({
    width: settings ? paperSizes[settings.paper][0] : 0,
    height: settings ? paperSizes[settings.paper][1] : 0,
    spread: !mobile.matches && (pages.length > 1 || frontSheets.length === 2) ? 2 : 1,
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
    if (provisional && !root.contains(heading)) discardProvisional();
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
      const spreadSheets = sheets.slice(index, index + size);
      const numbers = spreadSheets.map(sheet => sheet.dataset.pageNumber).filter(Boolean);
      const node = document.createElement("div");
      node.className = "spread" + (right ? " cover" : "");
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

  function discardProvisional(restore = true) {
    if (!provisional) return;
    if (restore) {
      for (const [before, after] of provisional.sheets) after.replaceWith(before);
      settings = layout?.settings ?? settings;
      zoom.apply();
    }
    provisional = undefined;
    root.removeAttribute("data-provisional");
    count.removeAttribute("data-provisional");
    pageButtons.removeAttribute("data-provisional");
  }

  function showProvisional(sheets, anchor, newSettings) {
    const visible = pageAnchor(currentSheet(), view);
    if (visible?.page !== anchor.page || visible.block !== anchor.block) return false;
    const previousNumbers = new Map([...root.querySelectorAll(".printed-toc-entry")]
      .map(entry => [entry.getAttribute("href"), entry.lastElementChild.textContent]));
    const pairs = sheets.flatMap((sheet, index) => {
      const number = anchor.page + index;
      const before = pages[number - 1];
      if (!before?.isConnected) return [];
      typography(sheet, newSettings);
      sheet.inert = true;
      for (const entry of sheet.querySelectorAll(".printed-toc-entry")) {
        entry.lastElementChild.textContent = previousNumbers.get(entry.getAttribute("href")) ?? "";
      }
      addPageFurniture(sheet, number, { ...newSettings, paper: layout.settings.paper });
      before.replaceWith(sheet);
      return [[before, sheet]];
    });
    if (!pairs.length) return false;
    root.dataset.provisional = "";
    count.dataset.provisional = "";
    pageButtons.dataset.provisional = "";
    zoom.apply();
    restorePageAnchor(root, view, visible);
    provisional = { sheets: pairs, anchor: visible, scrollTop: view.scrollTop };
    return true;
  }

  function cancel() {
    revision++;
    cancelMarkdownRender(root);
    discardProvisional();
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
    } else if (sheet && sheet === selectedSheet && event.button === 0 && !event.target.closest("a, button") &&
        document.getSelection()?.isCollapsed !== false) {
      onPageClick(sheet);
    }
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
    get hasMissingImages() { return Boolean(root.querySelector("figure[data-missing-local-image]")); },
    currentSheet, showSheet,
    sourceFor(sheet) {
      if (sheet.dataset.front === "cover") return coverSource;
      if (sheet.dataset.pageNumber && renderedManuscript) return pageMarkdown(sheet, renderedManuscript);
      return "";
    },
    zoom, navigation, updateContents,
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
        if (newSettings.pna !== layout.settings.pna) {
          for (const number of root.querySelectorAll(".pn")) number.style.textAlign = newSettings.pna;
        }
        layout.settings = newSettings;
        return;
      }
      const [width, height] = paperSizes[newSettings.paper];
      const { mt, mb, mi, mo, ts } = newSettings;
      const sameManuscript = renderedManuscript === manuscript;
      const anchor = sameManuscript && pages.length > 6 && pageAnchor(currentSheet(), view);
      await paginateMarkdown(root, manuscript, {
        images, width, height, margins: [mt, mb, mi, mo], twoSided: ts === "yes", contentsTitle,
        prepare(staging) {
          staging.lang = language;
          typography(staging, newSettings);
        },
        preview: anchor && { ...anchor, show: sheets => showProvisional(sheets, anchor, newSettings) },
        install(rendered) {
          if (version !== revision) return;
          const previousSheet = currentSheet();
          const readingPosition = sameManuscript && (provisional?.scrollTop === view.scrollTop
            ? provisional.anchor : pageAnchor(previousSheet, view));
          discardProvisional(false);
          root.lang = language;
          typography(root, newSettings);
          pages = rendered;
          renderedManuscript = manuscript;
          coverSource = front?.sourceText;
          const showCover = Boolean(front) && !frontSheets.length;
          frontSheets = front ? createCoverSheets(pages[0], front, ts === "yes") : [];
          frontSheets.forEach(sheet => addBindingGuides(sheet, sheet.dataset.front === "blank" ? "right" : "left", newSettings));
          pages.forEach((page, index) => addPageFurniture(page, index + 1, newSettings));
          arrange(showCover, previousSheet, readingPosition);
          if (frontSheets.length) fitCoverText(frontSheets[0]);
          layout = { images, language, coverKey, contentsTitle, settings: newSettings };
        },
      });
    },
  };
}
