const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function coverInformation({ blocks, cover }, filename, document) {
  const titleIndex = blocks.findIndex(block => block.level === 1 && block.markup === "#");
  const author = titleIndex >= 0 ? blocks.find((block, index) => index > titleIndex && block.level === 6 && block.markup === "######") : undefined;
  function headingText(block) {
    if (!block) return "";
    const heading = document.createElement("template");
    heading.innerHTML = block.html;
    heading.content.querySelectorAll("rt, [data-footnote], .katex-html, annotation").forEach(element => element.remove());
    return heading.content.textContent.replace(/\s+/gu, " ").trim();
  }
  const fallback = filename.replace(/\.[^.]+$/u, "").trim() || filename;
  return {
    title: cover?.title || headingText(blocks[titleIndex]) || fallback,
    author: cover?.author || headingText(author),
    sourceText: [blocks[titleIndex]?.sourceText, author?.sourceText].filter(Boolean).join("\n\n"),
  };
}

export function createCoverSheets(firstPage, front, duplex) {
  const document = firstPage.ownerDocument;
  function makeSheet(kind) {
    const sheet = firstPage.cloneNode(false);
    sheet.dataset.front = kind;
    const guide = document.createElement("div");
    guide.className = "ta";
    guide.setAttribute("aria-hidden", "true");
    sheet.append(guide);
    return sheet;
  }
  const cover = makeSheet("cover");
  const content = document.createElement("div");
  content.className = "cover-content";
  const title = document.createElement("h1");
  title.className = "cover-title";
  title.textContent = front.title;
  content.append(title);
  if (front.author) {
    const author = document.createElement("p");
    author.className = "cover-author";
    author.textContent = front.author;
    content.append(author);
  }
  cover.append(content);
  if (!duplex) return [cover];
  const blank = makeSheet("blank");
  for (const [side, opposite] of [["left", "right"], ["right", "left"]]) {
    blank.style.setProperty("--paper-" + side, firstPage.style.getPropertyValue("--paper-" + opposite));
  }
  return [cover, blank];
}

function fitCoverTitle(cover) {
  const title = cover.querySelector(".cover-title");
  title.classList.add("cover-title-measuring");
  const available = title.clientWidth;
  if (available && title.scrollWidth > available) {
    const size = Math.max(6, Math.floor(900 * available / title.scrollWidth) / 100);
    title.style.setProperty("--cover-title-scale", size / 100);
    if (title.scrollWidth > available) {
      // Keep two characters together at each edge so a balanced wrap has no lone end character.
      const segments = [...graphemes.segment(title.textContent)].map(({ segment }) => segment);
      if (segments.length >= 4) {
        let start = 1;
        let end = segments.length - 2;
        while (start < end && !segments[start].trim()) start++;
        while (end > start && !segments[end].trim()) end--;
        if (start < end) {
          const pair = pieces => {
            const span = title.ownerDocument.createElement("span");
            span.className = "cover-title-pair";
            span.textContent = pieces.join("");
            return span;
          };
          title.replaceChildren(pair(segments.slice(0, start + 1)), segments.slice(start + 1, end).join(""),
            pair(segments.slice(end)));
        }
      }
    }
  }
  title.classList.remove("cover-title-measuring");
}

export function fitCoverText(cover) {
  fitCoverTitle(cover);
  const author = cover.querySelector(".cover-author");
  if (!author) return;
  author.classList.add("cover-author-nowrap");
  if (author.scrollWidth <= author.clientWidth) return;
  const scale = (author.clientWidth - 1) / author.scrollWidth;
  if (scale >= .8) author.style.setProperty("--cover-author-scale", scale);
  else author.classList.remove("cover-author-nowrap");
}
