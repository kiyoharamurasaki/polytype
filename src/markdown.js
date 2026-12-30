import MarkdownIt from "../vendor/markdown-it/markdown-it.mjs";
import { deflist, emoji, footnote, mark, sub, sup, taskLists, tex } from "../vendor/markdown-it/plugins.mjs";
import katex from "../vendor/katex/katex.mjs";
import { softBreak, manuscriptRules, wrapBlockRule, wrapRule } from "./markdown/rules.js";
import { ulyssesRules } from "./markdown/ulysses.js";

const emojiNames = [
  "joy", "smile", "grin", "wink", "thinking", "+1", "thumbsup", "clap", "pray", "eyes",
  "heart", "star", "sparkles", "tada", "fire", "rocket", "bulb", "memo", "book", "books",
  "pencil2", "bookmark", "paperclip", "printer", "page_facing_up", "warning", "white_check_mark",
  "x", "question", "coffee", "tea", "sunny", "moon", "cat", "dog", "butterfly",
];

function validateLink(url) {
  if (/[\u0000-\u0020\u007F\\]/u.test(url) || url.startsWith("//")) return false;
  const scheme = /^[a-z][a-z0-9+.-]*:/iu.exec(url);
  return !scheme || /^(https?|mailto):$/iu.test(scheme[0]);
}

function noteDefinitions(md, ulysses) {
  md.inline.ruler.disable("footnote_inline");
  wrapBlockRule(md, "footnote_def", definition => (state, start, end, silent) => {
    if (!state.src.startsWith("[^", state.bMarks[start] + state.tShift[start])) return false;
    const first = state.tokens.length;
    let last = Math.min(end, start + 1);
    let wrapped = !ulysses;
    for (let line = last; line < end; line++) {
      if (state.isEmpty(line)) { wrapped = false; continue; }
      const text = state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
      if (state.sCount[line] - state.blkIndent < 4 && (!wrapped || /^\[\^[^\]]+\]:/u.test(text))) break;
      last = line + 1;
    }
    const matched = definition(state, start, last, silent);
    if (matched && !silent) {
      const definition = state.tokens[first];
      definition.map = [start, state.line];
      state.env.noteLines?.set(definition.meta.label, definition.map);
    }
    return matched;
  });
  md.renderer.rules.footnote_ref = (tokens, index) => {
    const { key, number, label } = tokens[index].meta;
    return key ? `\u2060<sup data-footnote="${key}">${number}</sup>` : md.utils.escapeHtml(`[^${label}]`);
  };
}

function textOnly(renderer, token, options, env) {
  return renderer.renderInlineAsText(token.children ?? [], options, env);
}

function configureOutput(md) {
  const { renderer } = md;
  renderer.rules.mark_open = renderer.rules.mark_close = () => "";
  renderer.rules.hr = () => '<div class="paragraph-divider"></div>\n';
  renderer.rules.fence = (tokens, index) =>
    `<pre><code>${md.utils.escapeHtml(tokens[index].content)}</code></pre>\n`;
  renderer.rules.image = (tokens, index, options, env) =>
    `［画像：${md.utils.escapeHtml(textOnly(renderer, tokens[index], options, env))}］`;
  renderer.rules.link_open = (tokens, index, options, env, self) => {
    const token = tokens[index];
    if (/^https?:\/\//iu.test(token.attrGet("href") ?? "") &&
        tokens[index + 1]?.type === "text" && /^https?:\/\/\S+$/iu.test(tokens[index + 1].content)) {
      token.attrJoin("class", "url");
    }
    return self.renderToken(tokens, index, options);
  };

  md.core.ruler.after("github-task-lists", "printable_tasks", state => {
    for (const token of state.tokens) {
      const checkbox = token.children?.[0];
      if (checkbox?.type !== "html_inline" || !checkbox.content.startsWith('<input class="task-list-item-checkbox"')) continue;
      checkbox.type = "text";
      checkbox.content = checkbox.content.includes("checked=") ? "☑" : "☐";
    }
  });
}

const embeddedImage = /^!\[\[([^\]|#\n]+\.(?:png|jpe?g|gif|webp|avif|svg|bmp|tiff?|heic))(?:\|([^\]\n]*))?\]\]/iu;

const unspaced = "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\u3000-\\u303f\\u30fb\\u30fc\\uff00-\\uff60]";
const unspacedStart = new RegExp("^" + unspaced, "u");
const unspacedEnd = new RegExp(unspaced + "$", "u");

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\u30fb\u30fc\uff00-\uffee]/u;

/**
 * CommonMark decides from spaces and punctuation whether ** opens or closes. Japanese has no spaces, so
 * **「引用」**と would stay as typed. Next to a Japanese character, punctuation does not get in the way.
 */
function emphasisBesideCJK(md) {
  const State = md.inline.State;
  md.inline.State = class extends State {
    scanDelims(start, canSplitWord) {
      const result = super.scanDelims(start, canSplitWord);
      if (!canSplitWord) return result;
      const end = start + result.length;
      const before = [...this.src.slice(Math.max(0, start - 2), start)].at(-1) ?? " ";
      const after = String.fromCodePoint(this.src.codePointAt(end) ?? 32);
      if (cjk.test(before) || cjk.test(after)) {
        if (/\S/u.test(after)) result.can_open ||= cjk.test(after) || cjk.test(before);
        if (/\S/u.test(before)) result.can_close ||= cjk.test(before) || cjk.test(after);
      }
      return result;
    }
  };
}

function createParser(ulysses) {
  const md = new MarkdownIt({ html: false, linkify: true, typographer: false });
  emphasisBesideCJK(md);
  let imageLink = false;
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
  md.use(footnote).use(deflist).use(mark).use(sub).use(sup).use(taskLists, { enabled: false });
  md.use(emoji, { enabled: emojiNames, shortcuts: {} });
  md.use(tex, {
    delimiters: "all",
    render: (code, displayMode) => katex.renderToString(code, {
      displayMode, throwOnError: false, trust: false, maxExpand: 1000, maxSize: 20,
    }),
  });
  for (const [rule, type] of [["backticks", "code_inline"], ["math_inline_dollar", "math_inline"], ["math_inline_bracket", "math_inline"]]) {
    wrapRule(md.inline.ruler, rule, parse => (state, silent) => {
      const start = state.pos;
      const before = state.tokens.length;
      const matched = parse(state, silent);
      const spans = state.env.literalSource === state.src && state.env.literalSpans;
      if (spans && !silent && matched && state.tokens.length > before && state.tokens.at(-1).type === type) {
        spans.push([start, state.pos]);
      }
      return matched;
    });
  }
  md.use(manuscriptRules, { ulysses });
  md.use(noteDefinitions, ulysses);
  if (ulysses) md.use(ulyssesRules);
  md.validateLink = url => validateLink(url) || (imageLink && /^file:\/\//iu.test(url));
  wrapRule(md.inline.ruler, "image", parse => (state, silent) => {
    const first = state.tokens.length;
    // Only images may point to a local file: a printed link must not carry a private path.
    imageLink = true;
    let matched;
    try { matched = parse(state, silent); } finally { imageLink = false; }
    if (matched && !silent && state.tokens[first]?.type === "image") {
      state.tokens[first].meta = { ...state.tokens[first].meta, end: state.pos };
    }
    return matched;
  });
  // Obsidian writes ![[picture.png]] or ![[picture.png|300]].
  md.inline.ruler.before("image", "embedded_images", (state, silent) => {
    if (!state.src.startsWith("![[", state.pos)) return false;
    const match = embeddedImage.exec(state.src.slice(state.pos, state.posMax));
    if (!match) return false;
    if (!silent) {
      const token = state.push("image", "img", 0);
      const alt = match[2] && !/^\d+(?:x\d+)?$/u.test(match[2].trim()) ? match[2].trim() : "";
      token.attrs = [["src", state.md.normalizeLink(match[1].trim())], ["alt", ""]];
      token.content = alt;
      token.children = [];
      if (alt) state.md.inline.parse(alt, state.md, state.env, token.children);
      token.meta = { end: state.pos + match[0].length };
    }
    state.pos += match[0].length;
    return true;
  });
  md.core.ruler.after("inline", "unlinked_images", state => {
    for (const { children } of state.tokens) {
      if (!children) continue;
      for (let i = children.length - 3; i >= 0; i--) {
        if (children[i].type === "link_open" &&
            children[i + 1].type === "image" && children[i + 2].type === "link_close") {
          const image = children[i + 1];
          image.meta = { inlineOnly: true };
          children.splice(i, 3, image);
        }
      }
    }
  });
  md.use(configureOutput);
  // Japanese and Chinese have no space between words: joining two lines must not leave one.
  const softbreak = md.renderer.rules.softbreak;
  md.renderer.rules.softbreak = (tokens, index, options, ...rest) => {
    const before = tokens.slice(0, index).findLast(token => token.content || token.type === "image");
    const after = tokens.slice(index + 1).find(token => token.content || token.type === "image");
    const joined = !options.breaks && before?.type === "text" && after?.type === "text" &&
      unspacedEnd.test(before.content) && unspacedStart.test(after.content);
    return joined ? "" : softbreak(tokens, index, options, ...rest);
  };
  return md;
}

const parsers = { ulysses: createParser(true), markdown: createParser(false) };
function parserFor(mode) {
  if (mode !== "ulysses" && mode !== "markdown") throw new RangeError("Unknown manuscript mode: " + mode);
  return parsers[mode];
}

export function detectManuscriptMode(source) {
  if (/::|\|\||\+\+|^\s*%%/mu.test(source)) {
    const flags = {};
    parsers.ulysses.parse(source, flags);
    if (flags.ulyssesSyntax) return "ulysses";
  }
  const tokens = parsers.markdown.parse(source, {});
  const lines = source.replace(/\r\n?/gu, "\n").split("\n");
  const paragraphs = tokens.flatMap((token, index) => token.type === "paragraph_open" && token.level === 0
    ? [{ lines: token.map, inline: tokens[index + 1].children }] : []);
  const blankBetween = paragraphs.some((paragraph, index) => index > 0 &&
    lines.slice(paragraphs[index - 1].lines[1], paragraph.lines[0]).some(line => !line.trim()));
  if (!blankBetween && paragraphs.some(paragraph => paragraph.inline.some(token => token.type === "softbreak"))) {
    return "ulysses";
  }
  return "markdown";
}

/** The number of single line breaks between two lines of text. A line beside a picture stands alone either way. */
export function countBreaksInParagraphs(source) {
  return parsers.markdown.parse(source, {}).reduce((count, token) => count + (token.children?.filter((child, index, all) =>
    child.type === "softbreak" && all[index - 1]?.type !== "image" && all[index + 1]?.type !== "image").length ?? 0), 0);
}

function extractDefinitions(tokens, md, env) {
  const definitions = new Map();
  const start = tokens.findIndex(token => token.type === "footnote_block_open");
  if (start < 0) return { body: tokens, definitions };
  for (let i = start + 1; i < tokens.length - 1;) {
    const open = tokens[i++];
    const content = [];
    while (tokens[i].type !== "footnote_close") {
      if (tokens[i].type !== "footnote_anchor") content.push(tokens[i]);
      i++;
    }
    definitions.set(open.meta.id, md.renderer.render(content, md.options, env));
    i++;
  }
  return { body: tokens.slice(0, start), definitions };
}

function labelReferences(tokens, definitions, { noteLines }, sourceExcerpt) {
  const notes = new Map();
  let section = 0;
  let numbers = new Map();
  for (const token of tokens) {
    if (token.type === "heading_open" && token.tag === "h1" && token.level === 0) {
      section++;
      numbers = new Map();
    }
    for (const child of token.children ?? []) {
      if (child.type !== "footnote_ref") continue;
      const { id, label } = child.meta;
      if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
      const number = numbers.get(id);
      const key = section + "-" + number;
      Object.assign(child.meta, { key, number });
      const lines = noteLines.get(label);
      notes.set(key, { number, html: definitions.get(id) ?? "", ...(lines && { sourceText: sourceExcerpt(lines) }) });
    }
  }
  return notes;
}

function renderBlocks(tokens, md, env) {
  const first = tokens[0];
  const inline = tokens[1];
  let children = inline?.children?.filter(token => token.type !== "hidden_comment") ?? [];
  const blocks = [];
  let line = first.map?.[0];
  while (first.type === "paragraph_open" && children[0]?.type === "image" && !children[0].meta?.inlineOnly) {
    const image = children[0];
    const hasNextLine = ["softbreak", "hardbreak"].includes(children[1]?.type) &&
      /^[ \t]*\\?\n/u.test(inline.content.slice(image.meta.end));
    if (children.length > 1 && !hasNextLine) break;

    const imageEnd = hasNextLine
      ? first.map[0] + inline.content.slice(0, image.meta.end).split("\n").length : first.map[1];
    const alt = textOnly(md.renderer, image, md.options, env);
    const title = image.attrGet("title") ?? "";
    const path = image.attrGet("src");
    const escape = md.utils.escapeHtml;
    blocks.push({
      type: "figure", lines: [line, imageEnd],
      html: `<figure data-image-path="${escape(path)}" data-image-alt="${escape(alt)}" data-image-title="${escape(title)}"><figcaption>${escape(title)}</figcaption></figure>\n`,
    });
    if (!hasNextLine) return blocks;
    line = imageEnd;
    children = children.slice(2);
  }
  if (blocks.length) {
    blocks.push({ type: "paragraph", lines: [line, first.map[1]], html: `<p>${md.renderer.renderInline(children, md.options, env)}</p>\n` });
    return blocks;
  }
  return [{
    type: first.type === "html_figure_open" ? "figure" : first.type.replace(/_open$/u, ""),
    lines: first.map,
    ...(first.type === "heading_open" && { level: Number(first.tag[1]), markup: first.markup }),
    html: md.renderer.render(tokens, md.options, env),
  }];
}

/** Parse manuscript text into top-level blocks and a map of page-local note references. */
export function parseMarkdown(source, { mode = "ulysses", sourceExcerpt } = {}) {
  const md = parserFor(mode);
  if (!sourceExcerpt) {
    const lines = source.split(/\r\n?|\n|\u2029/u);
    sourceExcerpt = ([start, end]) => lines.slice(start, end).join("\n");
  }
  const env = { noteLines: new Map() };
  const { body, definitions } = extractDefinitions(md.parse(source, env), md, env);
  const notes = labelReferences(body, definitions, env, sourceExcerpt);
  const blocks = [];
  for (let start = 0; start < body.length;) {
    let end = start + 1;
    let depth = body[start].nesting;
    while (depth > 0 && end < body.length) depth += body[end++].nesting;
    for (const block of renderBlocks(body.slice(start, end), md, env)) {
      if (!block.html) continue;
      if (block.lines) block.sourceText = sourceExcerpt(block.lines);
      blocks.push(block);
    }
    start = end;
  }
  return { blocks, notes, ...(env.cover && { cover: env.cover }) };
}

const protectedBlocks = new Set([
  "fence", "code_block", "math_block", "table_open", "blockquote_open",
  "bullet_list_open", "ordered_list_open", "dl_open", "footnote_reference_open", "html_figure_open", "cover_metadata",
]);

function splitManuscriptLine(md, line) {
  const breaks = [...line.matchAll(softBreak)];
  if (!breaks.length) return [line];
  const literalSpans = [];
  md.inline.parse(line, md, { literalSource: line, literalSpans }, []);
  const parts = [];
  let start = 0;
  let span = 0;
  for (const { index } of breaks) {
    while (literalSpans[span]?.[1] <= index) span++;
    if (literalSpans[span]?.[0] <= index) continue;
    parts.push(line.slice(start, index));
    start = index + 1;
  }
  parts.push(line.slice(start));
  return parts;
}

/** Prepare a pasted Ulysses manuscript while preserving structural Markdown whitespace. */
export function normalizeManuscript(source, {
  mode = "ulysses", removeBlankLines = true, removeFullWidthIndent = true, sourceLines,
} = {}) {
  const md = parserFor(mode);
  const text = source.replace(/\r\n?|\u2029/gu, "\n");
  const lines = text.split("\n");
  const tokens = [];
  md.block.parse(text, md, {}, tokens);
  const protectedLines = new Set();
  for (const token of tokens) {
    if (!token.map || !protectedBlocks.has(token.type)) continue;
    for (let line = token.map[0]; line < token.map[1]; line++) protectedLines.add(line);
  }

  let softBreaks = 0;
  const clean = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (protectedLines.has(i)) {
      clean.push(line);
      sourceLines?.push(line);
      continue;
    }
    if (mode === "ulysses" && removeBlankLines && /^[ \t\u3000]*$/u.test(line) &&
        !protectedLines.has(i - 1) && !protectedLines.has(i + 1)) {
      // The blank line ended the paragraph, so a break at the end of the line above has nothing left to break.
      if (clean.length && !protectedLines.has(i - 1)) clean[clean.length - 1] = clean.at(-1).replace(/(?: {2,}|(?<!\\)\\)$/u, "");
      continue;
    }

    const parts = splitManuscriptLine(md, line);
    softBreaks += parts.length - 1;
    for (let j = 0; j < parts.length; j++) {
      let part = parts[j];
      if (j > 0 && mode === "markdown") {
        clean.push("");
        sourceLines?.push("");
      }
      sourceLines?.push(part);
      if (removeFullWidthIndent) part = part.replace(/^\u3000+/u, "");
      if (!/ {2,}$/u.test(part)) part = part.replace(/[ \t]+$/u, "");
      clean.push(part);
    }
  }
  const result = clean.join("\n");
  return { text: result, changed: result !== source, softBreaks };
}
