const headingTag = "h1, h2, h3, h4, h5, h6";
const listTag = "ol, ul";
const leaderDots = "·".repeat(320);
const contentsNames = new Set(["目次", "もくじ", "contents", "tableofcontents", "inhalt", "inhaltsverzeichnis"]);
const oldNumber = /(?:\s*(?:[.．・·]{2,}|[…‥]+)\s*|\s+)[0-9０-９]+\s*$/u;
const compare = text => text.normalize("NFKC").toLowerCase().replace(/\s+/gu, "");
const slugify = text => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_\s-]/gu, "").replace(/\s/gu, "-");

export function visibleHeading(heading) {
  const copy = heading.cloneNode(true);
  copy.querySelectorAll("rt, [data-footnote], .katex-html, annotation").forEach(node => node.remove());
  return copy.textContent.trim();
}

function headingIndex(content) {
  const titles = new Map();
  const links = new Map();
  for (const [index, heading] of content.entries()) {
    if (!heading.matches(headingTag)) continue;
    const text = visibleHeading(heading);
    const key = compare(text);
    const slug = slugify(text);
    let anchor = slug;
    for (let count = 1; links.has(anchor); count++) anchor = slug + "-" + count;
    const target = { heading, id: "polytype-printed-heading-" + (index + 1), key };
    links.set(anchor, target);
    if (!contentsNames.has(key)) {
      if (!titles.has(key)) titles.set(key, []);
      titles.get(key).push(target);
    }
  }
  return { titles, links };
}

function fragmentTarget(href, links) {
  if (!href?.startsWith("#") || href === "#") return;
  try {
    const fragment = decodeURIComponent(href.slice(1));
    return links.get(fragment) ?? links.get(slugify(fragment));
  } catch {
    return undefined;
  }
}

function oldPageLabel(text) {
  return oldNumber.exec(text)?.index ?? text.length;
}

function makeEntry(label, target, keep) {
  const document = label.ownerDocument;
  const entry = document.createElement("a");
  entry.href = "#" + target.id;
  entry.className = "printed-toc-entry";
  const title = document.createElement("span");
  label.querySelectorAll("a").forEach(link => link.replaceWith(...link.childNodes));
  title.append(...label.childNodes);
  if (keep < title.textContent.length) {
    const walker = document.createTreeWalker(title, 4);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const length = node.length;
      if (length > keep) node.deleteData(keep, length - keep);
      keep = Math.max(0, keep - length);
    }
  }
  const leader = document.createElement("span");
  leader.className = "printed-toc-leader";
  leader.dataset.dots = leaderDots;
  leader.setAttribute("aria-hidden", "true");
  const page = document.createElement("span");
  page.className = "printed-toc-page";
  entry.append(title, leader, page);
  label.append(entry);
  target.heading.id = target.id;
  return entry;
}

function entryMatcher(headings) {
  const seen = new Map();
  return label => {
    label.querySelectorAll("rt").forEach(reading => reading.remove());
    const text = label.textContent.trimEnd();
    const key = compare(text);
    const link = label.querySelector("a[href]");
    let keep = text.length;
    let target;
    if (link) {
      target = fragmentTarget(link.getAttribute("href"), headings.links);
      if (target && target.key !== key) keep = oldPageLabel(text);
    } else {
      if (!headings.titles.has(key)) keep = oldPageLabel(text);
      const match = compare(text.slice(0, keep));
      const count = seen.get(match) ?? 0;
      target = headings.titles.get(match)?.[count];
      if (target) seen.set(match, count + 1);
    }
    return target ? makeEntry(label, target, keep) : null;
  };
}

function listRows(list) {
  return [...list.querySelectorAll("li")].map(item => {
    const label = item.firstElementChild?.matches("p") ? item.firstElementChild : item;
    // Tight lists place their child list beside the label's inline nodes.
    const nodes = [...label.childNodes].filter(node => node.nodeType !== 1 || !node.matches(listTag));
    return { label, nodes };
  });
}

function renderList(list, rows, match) {
  let changed = false;
  for (const { label, nodes } of rows) {
    const line = label.ownerDocument.createElement("span");
    line.append(...nodes.map(node => node.cloneNode(true)));
    const entry = match(line);
    if (!entry) continue;
    nodes.forEach(node => node.remove());
    label.prepend(entry);
    changed = true;
  }
  if (changed) list.classList.add("printed-toc-list");
  return changed;
}

function shortLines(paragraph) {
  const document = paragraph.ownerDocument;
  const walker = document.createTreeWalker(paragraph, 5);
  const range = document.createRange();
  const lines = [];
  range.selectNodeContents(paragraph);
  function addLine() {
    const line = paragraph.cloneNode(false);
    line.append(range.cloneContents());
    if (line.textContent.trim()) lines.push(line);
  }
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const element = node.nodeType === 1 ? node : node.parentElement;
    if (element.closest(".katex, code, ruby")) continue;
    if (element.matches("br")) {
      range.setEndBefore(element);
      addLine();
      range.setStartAfter(element);
    } else if (node.nodeType === 3) {
      for (const { index } of node.data.matchAll(/\n/gu)) {
        range.setEnd(node, index);
        addLine();
        range.setStart(node, index + 1);
      }
    }
  }
  range.setEnd(paragraph, paragraph.childNodes.length);
  addLine();
  return lines;
}

function generateContents(title, headings) {
  const targets = [...headings.links.values()].filter(({ heading, key }) => key && heading.matches("h1, h2") && !contentsNames.has(key));
  if (!targets.length) return [];
  const document = targets[0].heading.ownerDocument;
  const heading = document.createElement("h1");
  heading.textContent = title;
  const list = document.createElement("ul");
  list.className = "printed-toc-list";
  list.dataset.generatedContents = "";
  for (const target of targets) {
    const item = document.createElement("li");
    item.dataset.level = target.heading.tagName[1];
    item.textContent = visibleHeading(target.heading);
    makeEntry(item, target, item.textContent.length);
    list.append(item);
  }
  return [heading, list];
}

/** Reserve the number column before layout, giving a source contents section priority. */
export function preparePrintedContents(content, generatedTitle) {
  const headings = headingIndex(content);
  const result = [];
  let match;
  let hasEntries = false;
  let hasContentsHeading = false;
  for (const element of content) {
    if (element.matches(headingTag)) {
      const contentsHeading = contentsNames.has(compare(visibleHeading(element)));
      hasContentsHeading ||= contentsHeading;
      match = contentsHeading ? entryMatcher(headings) : undefined;
    } else if (element.matches(listTag)) {
      const rows = listRows(element);
      const linksOnly = !match && rows.length > 0 && rows.every(({ nodes }) => {
        const line = element.ownerDocument.createElement("span");
        line.append(...nodes.map(node => node.cloneNode(true)));
        const link = line.querySelector("a[href^='#']");
        return link && fragmentTarget(link.getAttribute("href"), headings.links) &&
          compare(line.textContent) === compare(link.textContent);
      });
      if (match || linksOnly) hasEntries = renderList(element, rows, match ?? entryMatcher(headings)) || hasEntries;
    } else if (match && element.matches("p")) {
      const lines = shortLines(element);
      if (lines.length && lines.every(line => line.textContent.trim().length <= 100)) {
        const entries = lines.map(match);
        if (entries.some(Boolean)) {
          result.push(...lines);
          hasEntries = true;
          continue;
        }
        // A short unmatched row may sit between matching items in a line-based contents section.
        if (lines.length === 1 && /[。！？.!?]$/u.test(lines[0].textContent.trim())) match = undefined;
      } else {
        match = undefined;
      }
    } else {
      match = undefined;
    }
    result.push(element);
  }
  if (generatedTitle && !hasEntries && !hasContentsHeading) {
    const generated = generateContents(generatedTitle, headings);
    if (generated.length) {
      result[0].dataset.startPage = "";
      return { content: [...generated, ...result], hasEntries: true };
    }
  }
  return { content: result, hasEntries };
}

export function numberPrintedContents(pages) {
  const destinations = new Map();
  pages.forEach((page, index) => {
    for (const heading of page.querySelectorAll('[id^="polytype-printed-heading-"]')) destinations.set(heading.id, index + 1);
  });
  for (const page of pages) {
    for (const entry of page.querySelectorAll(".printed-toc-entry")) {
      const number = destinations.get(entry.getAttribute("href").slice(1));
      if (number) entry.querySelector(".printed-toc-page").textContent = number;
    }
  }
}
