export const softBreak = /[\u2028\u000B\u0085]/gu;

export function blockLine(state, line) {
  return state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
}

export function pushParagraph(state, content, start, end) {
  state.push("paragraph_open", "p", 1).map = [start, end];
  const inline = state.push("inline", "", 0);
  inline.content = content;
  inline.map = [start, end];
  inline.children = [];
  state.push("paragraph_close", "p", -1);
}

// markdown-it has an API for replacing a rule, but none for reading it by name.
// Keep access to the pinned version's rule descriptors in one place.
export function wrapRule(ruler, name, wrap) {
  const rule = ruler.__rules__.find(rule => rule.name === name);
  ruler.at(name, wrap(rule.fn), { alt: rule.alt });
}

export function wrapBlockRule(md, name, wrap) {
  wrapRule(md.block.ruler, name, wrap);
}

export function skipInlineComment(state, silent, open, close) {
  if (!state.src.startsWith(open, state.pos)) return false;
  const end = state.src.indexOf(close, state.pos + open.length);
  if (end === -1 || end + close.length > state.posMax) return false;
  // Flush pending text so removing a comment cannot create new delimiters.
  if (!silent) state.push("hidden_comment", "", 0);
  state.pos = end + close.length;
  return true;
}

function htmlCommentBlock(state, start, end, silent) {
  if (!blockLine(state, start).startsWith("<!--")) return false;
  for (let line = start; line < end && state.sCount[line] >= state.blkIndent; line++) {
    const text = blockLine(state, line);
    const close = text.indexOf("-->", line === start ? 4 : 0);
    if (close === -1) continue;
    if (!silent) {
      const rest = text.slice(close + 3).trim();
      if (rest) pushParagraph(state, rest, line, line + 1);
      state.line = line + 1;
    }
    return true;
  }
  return false;
}

function htmlBreak(state, silent) {
  if (state.src[state.pos] !== "<") return false;
  const match = /^<br[ \t]*\/?>/i.exec(state.src.slice(state.pos, state.posMax));
  if (!match) return false;
  if (!silent) state.push("hardbreak", "br", 0);
  state.pos += match[0].length;
  return true;
}

function rubyAnnotation(state, silent) {
  if (!state.src.startsWith("<ruby>", state.pos)) return false;
  const match = /^<ruby>([^<>\r\n]+)<rt>([^<>\r\n]+)<\/rt><\/ruby>/u.exec(state.src.slice(state.pos, state.posMax));
  if (!match || !match[1].trim() || !match[2].trim()) return false;
  if (!silent) {
    const token = state.push("ruby_annotation", "ruby", 0);
    token.content = state.md.utils.unescapeAll(match[1]);
    token.meta = { reading: state.md.utils.unescapeAll(match[2]) };
  }
  state.pos += match[0].length;
  return true;
}

function htmlComment(state, silent) {
  if (skipInlineComment(state, silent, "<!--", "-->")) return true;
  if (state.env.commentProbe && state.src.startsWith("<!--", state.pos)) {
    state.env.commentProbe.unclosed = true;
  }
  return false;
}

function sampleImage(md) {
  const path = "sample:figure-1";
  wrapRule(md.inline.ruler, "image", image => (state, silent) => {
    if (!state.src.startsWith("![", state.pos)) return image(state, silent);
    const labelEnd = state.md.helpers.parseLinkLabel(state, state.pos + 1, false);
    const original = state.src;
    const destination = labelEnd + 2;
    const end = destination + path.length;
    if (labelEnd < 0 || original[labelEnd + 1] !== "(" || !original.startsWith(path, destination) ||
        !/[)\s]/u.test(original[end] ?? "")) {
      return image(state, silent);
    }
    // Reuse the normal image tokenizer, without enabling a custom scheme in links.
    state.src = original.slice(0, destination) + "sample/figure-1" + original.slice(end);
    try {
      const matched = image(state, silent);
      if (matched && !silent) state.tokens.at(-1).attrSet("src", path);
      return matched;
    } finally {
      state.src = original;
    }
  });
}

function unicodeEmail(state, silent) {
  if (state.src[state.pos] !== "<") return false;
  const match = /^<([^\s@<>\\]+@[^\s@<>\\]+\.[^\s@<>\\]+)>/u.exec(
    state.src.slice(state.pos, state.posMax),
  );
  if (!match || /[\u0000-\u001F\u007F]/u.test(match[1])) return false;
  const href = state.md.normalizeLink("mailto:" + match[1]);
  if (!state.md.validateLink(href) || state.linkLevel > 0) return false;
  if (!silent) {
    state.push("link_open", "a", 1).attrSet("href", href);
    state.push("text", "", 0).content = match[1];
    state.push("link_close", "a", -1);
  }
  state.pos += match[0].length;
  return true;
}

function splitSoftBreaks(children, Token) {
  return children.flatMap(token => {
    if (token.type !== "text") return [token];
    const parts = token.content.split(softBreak);
    if (parts.length === 1) return [token];
    return parts.flatMap((part, index) => {
      const text = new Token("text", "", 0);
      text.content = part;
      return index === 0 ? [text] : [new Token("hardbreak", "br", 0), text];
    });
  });
}

function headingNames(state) {
  for (let i = 0; i < state.tokens.length; i++) {
    const token = state.tokens[i];
    if (token.type !== "heading_open") continue;
    const inline = state.tokens[i + 1];
    const name = /(?:^|[ \t]+)\{#([\p{L}\p{N}_-]+)\}$/u.exec(inline.content);
    if (!name) continue;
    token.attrSet("id", name[1]);
    inline.content = inline.content.slice(0, name.index);
  }
}

// The upstream table rule removes the escape from \| before inline parsing.
// Mask just those pipes during table detection and restore the original bytes
// before inline parsing, so two escaped pipes cannot become a deletion marker.
const maskedTables = new WeakMap();

function protectTablePipes(md, ulysses) {
  wrapBlockRule(md, "table", table => (state, start, end, silent) => {
    const header = blockLine(state, start);
    if (!header.includes("|") || start + 1 >= end) return false;
    if (ulysses && !silent) {
      let next = start + 2;
      while (next < end && blockLine(state, next).includes("|")) next++;
      end = Math.min(end, next);
    }

    const source = state.src;
    let masked = maskedTables.get(state);
    if (masked === undefined) {
      // The core normalize rule has already replaced any literal NUL.
      masked = source.replaceAll("\\|", "\\\0");
      maskedTables.set(state, masked);
    }
    const firstToken = state.tokens.length;
    state.src = masked;
    try {
      if (!table(state, start, end, silent)) return false;
      for (const token of state.tokens.slice(firstToken)) {
        if (token.type !== "inline" || !token.content.includes("\0")) continue;
        token.content = token.content.replaceAll("\0", "|");
        token.meta = { escapedTablePipes: true };
      }
      return true;
    } finally {
      state.src = source;
    }
  });
}

export function manuscriptRules(md, { ulysses }) {
  const { block, core, inline, renderer } = md;
  core.ruler.after("normalize", "unicode_paragraph_breaks", state => {
    state.src = state.src.replaceAll("\u2029", "\n");
  });
  block.ruler.before("html_block", "html_comment", htmlCommentBlock, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  inline.ruler.before("autolink", "html_comment", htmlComment);
  inline.ruler.before("autolink", "html_break", htmlBreak);
  inline.ruler.before("autolink", "ruby_annotation", rubyAnnotation);
  inline.ruler.after("autolink", "unicode_email", unicodeEmail);
  renderer.rules.hidden_comment = () => "";
  renderer.rules.ruby_annotation = (tokens, index) => {
    const { content, meta } = tokens[index];
    const escape = md.utils.escapeHtml;
    return `<ruby>${escape(content)}<rt>${escape(meta.reading)}</rt></ruby>`;
  };
  core.ruler.before("inline", "heading_names", headingNames);
  sampleImage(md);
  protectTablePipes(md, ulysses);

  core.ruler.after("inline", "manuscript_breaks", state => {
    let lists = 0;
    for (const token of state.tokens) {
      if (token.type === "list_item_open") lists++;
      if (token.type === "list_item_close") lists--;
      if (!token.children) continue;
      token.children = splitSoftBreaks(token.children, state.Token);
      for (const child of token.children) {
        if (ulysses && lists && child.type === "softbreak") child.type = "hardbreak";
        if (token.meta?.escapedTablePipes && child.type === "code_inline") {
          child.content = child.content.replaceAll("\\|", "|");
        }
      }
    }
  });
}
