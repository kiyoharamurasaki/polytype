import { blockLine, pushParagraph, skipInlineComment, wrapBlockRule, wrapRule } from "./rules.js";

function continuesParagraph(line) {
  return / {2,}$/u.test(line) || /(?:^|[^\\])(?:\\\\)*\\$/u.test(line);
}

function opensComment(state, line, lineNumber) {
  if (!line.includes("<!--") || !state.src.includes("-->", state.eMarks[lineNumber])) return false;
  const commentProbe = {};
  state.md.inline.parse(line, state.md, { commentProbe }, []);
  return commentProbe.unclosed === true;
}

function ulyssesParagraph(state, start, end) {
  const listItem = state.parentType === "list";
  const parent = state.parentType;
  const terminators = state.md.block.ruler.getRules("paragraph");
  state.parentType = "paragraph";
  let next = start + 1;
  let comment = opensComment(state, blockLine(state, start), start);
  for (; next < end; next++) {
    if (state.sCount[next] < state.blkIndent) break;
    if (comment) {
      const line = blockLine(state, next);
      const close = line.indexOf("-->");
      comment = close < 0 || opensComment(state, line.slice(close + 3), next);
      continue;
    }
    if (state.isEmpty(next)) break;
    if (!listItem && !continuesParagraph(blockLine(state, next - 1))) break;
    if (terminators.some(rule => rule(state, next, end, true))) break;
    comment = opensComment(state, blockLine(state, next));
  }
  state.parentType = parent;
  const content = state.getLines(start, next, state.blkIndent, false).replace(/^[ \t]+|[ \t]+$/gu, "");
  pushParagraph(state, content, start, next);
  state.line = next;
  return true;
}

function ulyssesComment(state, start, _end, silent) {
  if (!blockLine(state, start).startsWith("%%")) return false;
  if (!silent) {
    state.line = start + 1;
    state.env.ulyssesSyntax = true;
  }
  return true;
}

const pairs = new Map([[0x3A, "mark"], [0x7C, "redaction"]]);

function pairDelimiter(state, silent) {
  const marker = state.src.charCodeAt(state.pos);
  if (silent || !pairs.has(marker)) return false;
  const { length, can_open, can_close } = state.scanDelims(state.pos, true);
  if (length !== 2) return false;

  // Deletion can surround punctuation or other Markdown, even in running text.
  const redaction = marker === 0x7C;
  const after = state.pos + length;
  const open = redaction ? after < state.posMax && /\S/u.test(state.src.charAt(after)) : can_open;
  const close = redaction ? /\S/u.test(state.src.charAt(state.pos - 1)) : can_close;
  state.push("text", "", 0).content = state.src.slice(state.pos, state.pos + length);
  state.delimiters.push({
    marker, length: 0, token: state.tokens.length - 1, end: -1, open, close,
  });
  state.pos += length;
  return true;
}

function applyPairs(state) {
  const runs = [state.delimiters, ...state.tokens_meta.flatMap(meta => meta?.delimiters ? [meta.delimiters] : [])];
  for (const run of runs) {
    for (const delimiter of run) {
      const tag = pairs.get(delimiter.marker);
      if (!tag || delimiter.end < 0) continue;
      state.env.ulyssesSyntax = true;
      Object.assign(state.tokens[delimiter.token], {
        type: tag + "_open", tag, nesting: 1, content: "",
      });
      Object.assign(state.tokens[run[delimiter.end].token], {
        type: tag + "_close", tag, nesting: -1, content: "",
      });
    }
  }
}

function omitRedactions(state) {
  let depth = 0;
  let visible = 0;
  for (const token of state.tokens) {
    if (token.type === "redaction_open" || token.type === "redaction_close") {
      depth += token.nesting;
    } else if (!depth) {
      state.tokens[visible++] = token;
    }
  }
  state.tokens.length = visible;
}

function orderedChildren(state, start, end) {
  const changes = new Map();
  const parentIndent = state.sCount[start];
  // Unlike CommonMark, two spaces after an ordered marker suffice in Ulysses mode.
  // Adjust the tokenizer's indentation columns while leaving the source bytes alone.
  for (let line = start; line < end;) {
    const marker = /^\d{1,9}[.)] /u.exec(blockLine(state, line));
    if (!marker || state.sCount[line] !== parentIndent) break;
    const required = parentIndent + marker[0].length;
    let next = line + 1;
    let extra = 0;
    for (; next < end; next++) {
      if (state.isEmpty(next)) continue;
      const indent = state.sCount[next];
      if (indent < parentIndent + 2) break;
      if (indent < required) extra = required - indent;
      if (extra) {
        changes.set(next, indent);
        state.sCount[next] += extra;
      }
    }
    line = next;
  }
  return changes;
}

function mergeAdjacentLists(state) {
  const lines = state.src.split("\n");
  const lists = [];
  state.tokens = state.tokens.filter((token, index) => {
    if (token.type === "ordered_list_open" || token.type === "bullet_list_open") {
      if (lists.at(-1)?.continuation === token) return false;
      lists.push({ open: token });
    }
    if (token.type === "ordered_list_close" || token.type === "bullet_list_close") {
      const list = lists.at(-1);
      const next = state.tokens[index + 1];
      if (next?.type === list.open.type && next.level === list.open.level &&
          list.open.map[1] === next.map[0] && lines[next.map[0] - 1]?.trim()) {
        list.open.map[1] = next.map[1];
        list.continuation = next;
        return false;
      }
      lists.pop();
    }
    return true;
  });
}

export function ulyssesRules(md) {
  md.block.ruler.disable("lheading");
  md.block.ruler.at("paragraph", ulyssesParagraph);
  md.block.ruler.before("reference", "ulysses_comment", ulyssesComment, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  wrapBlockRule(md, "code", code => (state, ...args) =>
    state.listIndent < 0 && code(state, ...args));
  wrapBlockRule(md, "list", list => (state, start, end, silent) => {
    if (silent && state.parentType === "paragraph") {
      const parent = state.parentType;
      state.parentType = "root";
      try {
        return list(state, start, end, true);
      } finally {
        state.parentType = parent;
      }
    }
    if (silent || !/^\d{1,9}[.)] /u.test(blockLine(state, start))) {
      return list(state, start, end, silent);
    }
    const indents = orderedChildren(state, start, end);
    try {
      return list(state, start, end, false);
    } finally {
      for (const [line, indent] of indents) state.sCount[line] = indent;
    }
  });
  const nextPipe = new WeakMap();
  wrapRule(md.inline.ruler, "text", text => (state, silent) => {
    let cursor = nextPipe.get(state);
    if (!cursor || cursor.source !== state.src || state.pos < cursor.from || state.pos > cursor.end) {
      const pipe = state.src.indexOf("|", state.pos);
      cursor = { source: state.src, from: state.pos, end: pipe < 0 ? state.src.length : pipe };
      nextPipe.set(state, cursor);
    }
    if (state.pos >= cursor.end) return false;
    const max = state.posMax;
    state.posMax = Math.min(max, cursor.end);
    try {
      return text(state, silent);
    } finally {
      state.posMax = max;
    }
  });
  md.inline.ruler.before("emphasis", "ulysses_pair", pairDelimiter);
  md.inline.ruler2.before("emphasis", "ulysses_pair", applyPairs);
  md.inline.ruler2.push("ulysses_redactions", omitRedactions);
  md.inline.ruler.before("emphasis", "ulysses_comment", (state, silent) => {
    const matched = skipInlineComment(state, silent, "++", "++");
    if (matched && !silent) state.env.ulyssesSyntax = true;
    return matched;
  });
  md.core.ruler.after("block", "ulysses_lists", mergeAdjacentLists);
}
