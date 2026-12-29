import { issueURL, supportContact } from "./public-links.js";
import { generator } from "./ulss/generate.js";

const appRoot = new URL("../", import.meta.url).href;
const harmless = /^(?:AbortError|ResizeObserver loop(?: limit exceeded| completed with undelivered notifications)\.?)$/u;
const errorTypes = new Set([
  "Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "InvalidStateError", "NotAllowedError", "SecurityError", "QuotaExceededError",
]);
const publicMessages = new Set([
  "Failed to fetch", "Load failed", "Maximum call stack size exceeded", "Out of memory", "Sample unavailable", "Read permission unavailable",
]);

function browserKind() {
  const agent = navigator.userAgent;
  if (/Edg(?:A|iOS)?\//u.test(agent)) return "Edge";
  if (/OPR\//u.test(agent)) return "Opera";
  if (/(?:Firefox|FxiOS)\//u.test(agent)) return "Firefox";
  if (/(?:Chrome|CriOS|Chromium)\//u.test(agent)) return "Chrome";
  if (/Safari\//u.test(agent)) return "Safari";
  return "Unknown browser";
}

/** Keep only source coordinates from Polytype's own modules. */
function sourceFrames(error) {
  if (typeof error?.stack !== "string") return [];
  const frames = [];
  for (const line of error.stack.split("\n")) {
    const frame = /^(?:\s*at\s+(?:.*?\()?|[^@]*@)(https?:\/\/[^\s)]+):(\d+):(\d+)\)?$/u.exec(line);
    if (!frame || !frame[1].startsWith(appRoot)) continue;
    const path = frame[1].slice(appRoot.length).split(/[?#]/u, 1)[0];
    if (!/^(?:src|vendor)\/(?:[a-z0-9-]+\/)*[a-z0-9.-]+\.m?js$/iu.test(path)) continue;
    frames.push(`${path}:${frame[2]}:${frame[3]}`);
    if (frames.length === 6) break;
  }
  return frames;
}

/** Show that something went wrong. Nothing leaves the browser until the reader sends it. */
export function createProblemReport({ t }) {
  const $ = id => document.getElementById(id);
  const notice = $("problem");
  const dialog = $("problem-dialog");
  const text = $("problem-text");
  const copied = $("problem-copied");
  const seen = new Set();
  let pending;

  function links() {
    const [mail, issue] = [$("problem-mail"), $("problem-issue")];
    const body = encodeURIComponent(text.value.toWellFormed());
    const subject = encodeURIComponent("Polytype: " + t("problemTitle"));
    const address = supportContact();
    mail.hidden = !address;
    mail.href = "mailto:" + address + "?subject=" + subject + "&body=" + body;
    issue.href = issueURL + "?title=" + subject + "&body=" + body;
  }

  function show(error, key = "problemNotice") {
    const message = typeof error === "string" ? error : error?.message;
    if (error?.name === "AbortError" || (typeof message === "string" && harmless.test(message))) return;
    // Browser and parser error messages can contain manuscript text, filenames, and settings.
    const type = errorTypes.has(error?.name) ? error.name : "Error";
    const publicMessage = publicMessages.has(message) ? message : undefined;
    const frames = sourceFrames(error);
    const signature = [type, publicMessage ?? key, ...frames].join("\n");
    if (seen.has(signature) && key === "problemNotice") return;
    seen.add(signature);
    const diagnostic = type + ": " + (publicMessage ?? t(key));
    const details = [diagnostic.slice(0, 200), ...frames].join("\n");
    pending = [generator, browserKind(), document.documentElement.lang, details].join("\n");
    $("problem-message").textContent = t(key);
    notice.hidden = false;
  }

  text.addEventListener("input", () => {
    copied.hidden = true;
    links();
  });
  $("problem-open").addEventListener("click", () => {
    if (!pending) return;
    const prompt = t("problemPrompt");
    text.value = prompt + "\n\n\n---\n" + pending;
    notice.hidden = true;
    copied.hidden = true;
    links();
    dialog.showModal();
    text.setSelectionRange(prompt.length + 1, prompt.length + 1);
    text.focus({ preventScroll: true });
    text.scrollTop = 0;
  });
  $("problem-close").addEventListener("click", () => { notice.hidden = true; });
  $("problem-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      copied.hidden = false;
    } catch { text.select(); }
  });
  addEventListener("error", event => {
    if (event instanceof ErrorEvent) show(event.error ?? event.message);
  });
  addEventListener("unhandledrejection", event => show(event.reason));
  return show;
}
