import MarkdownIt from "../vendor/markdown-it/markdown-it.mjs";
import { deflist } from "../vendor/markdown-it/plugins.mjs";
import { loadSession, saveSession } from "./storage.js";
import { languageFonts } from "./settings.js";
import { languages, translate } from "./strings.js";
import { mountHeaderPreferences } from "./header-preferences.js";
import { contactKey, publicURL, showPublicLinks, supportContact } from "./public-links.js";

// The release script turns this on, so the changelog link appears with v0.1.0.
const released = false;

const parser = new MarkdownIt({ html: false }).use(deflist);
const article = document.querySelector("[data-info-page]");
const kind = article.dataset.infoPage;
const contactForm = document.getElementById("contact-form");
contactForm?.addEventListener("formdata", ({ formData }) => {
  if (!formData.get("email")) formData.delete("email");
});
const session = loadSession();
let language = Object.hasOwn(languages, session.language) ? session.language : "ja";
let theme = session.theme === "light" ? "light" : "dark";
let revision = 0;

const showHeader = mountHeaderPreferences(document.getElementById("header-preferences"), {
  changeTheme() {
    theme = theme === "dark" ? "light" : "dark";
    saveSession({ ...loadSession(), theme });
    showHeader(language, theme);
  },
  changeLanguage(chosen) {
    if (language === chosen) return;
    language = chosen;
    const current = loadSession();
    saveSession({ ...current, language, settings: { ...current.settings, font: languageFonts[language], weight: "400" } });
    void show();
  },
});

function replaceWithText(anchor, className) {
  const span = document.createElement("span");
  if (className) span.className = className;
  span.append(...anchor.childNodes);
  anchor.replaceWith(span);
}

function decorateAbout() {
  const heading = article.querySelector("h1");
  const end = heading?.lastChild;
  if (end?.nodeType === 3 && end.data.endsWith(".")) {
    end.deleteData(end.length - 1, 1);
    const period = document.createElement("span");
    period.textContent = ".";
    heading.append(period);
  }
  const subtitle = article.querySelector("h1 + p");
  subtitle?.classList.add("about-subtitle");
  document.title = subtitle?.textContent ?? heading?.textContent ?? "Polytype";
  const disclosure = article.querySelector('a[href="./legal.html"]');
  if (disclosure) {
    const small = document.createElement("small");
    disclosure.replaceWith(small);
    small.append(disclosure);
  }
  for (const [anchor, key] of [["#roadmap", "roadmap"], ["#notebook", "notebook"], ["#changelog", "changelog"], ["#source", "repository"], ["#contact", "contact"]]) {
    const link = article.querySelector(`a[href="${anchor}"]`);
    if (!link) continue;
    if (!publicURL(key) || (key === "changelog" && !released)) {
      (link.closest("li") ?? link).remove();
      continue;
    }
    link.dataset.publicLink = key;
    link.removeAttribute("href");
  }
  const coffee = article.querySelector('a[href="#coffee"]');
  if (!coffee) return null;
  coffee.closest("p")?.classList.add("about-coffee");
  coffee.dataset.publicLink = "coffee";
  coffee.removeAttribute("href");
  return coffee;
}

/** Fold each question and its answer, so the list of questions stays short. */
function foldSections() {
  for (const heading of article.querySelectorAll(":scope > h2")) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    heading.before(details);
    summary.append(heading);
    details.append(summary);
    while (details.nextElementSibling && !details.nextElementSibling.matches("h2")) {
      details.append(details.nextElementSibling);
    }
  }
}

function decorateLegal() {
  document.title = article.querySelector("h1")?.textContent ?? "Polytype";
  const contact = article.querySelector('a[href="#contact"]');
  if (!contact) return;
  const address = supportContact();
  if (!address) {
    replaceWithText(contact);
    return;
  }
  contact.href = "mailto:" + address;
  contact.textContent = address;
}

/** Fill in the hidden fields. After sending, Web3Forms returns here with "?sent". */
function decorateContact() {
  document.title = article.querySelector("h1").textContent + " · Polytype";
  if (new URLSearchParams(location.search).has("sent")) {
    article.querySelector("h1 + p").textContent = translate(language, "contactSent");
    contactForm.hidden = true;
    return;
  }
  contactForm.elements.access_key.value = contactKey;
  contactForm.elements.subject.value = "Polytype (" + language + ")";
  contactForm.elements.redirect.value = new URL("./contact.html?sent", location.href).href;
  contactForm.hidden = !contactKey;
}

async function show() {
  const request = ++revision;
  showHeader(language, theme);
  document.getElementById("about-footer-privacy").textContent = translate(language, "privacy");
  for (const label of document.querySelectorAll("[data-text]")) label.textContent = translate(language, label.dataset.text);
  article.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(new URL("../docs/site/" + kind + "." + language + ".md", import.meta.url));
    if (!response.ok) throw new Error("Page copy unavailable");
    const text = await response.text();
    if (request !== revision) return;
    article.innerHTML = parser.render(text);
    const coffee = kind === "about" ? decorateAbout() : null;
    if (kind === "legal") decorateLegal();
    if (kind === "contact") decorateContact();
    if (kind === "layout") foldSections();
    if (kind === "changelog" || kind === "layout") document.title = translate(language, kind) + " · Polytype";
    showPublicLinks();
    if (coffee && !coffee.hasAttribute("href")) replaceWithText(coffee, "coffee-word");
  } catch {
    if (request === revision) article.textContent = translate(language, "documentError");
  } finally {
    if (request === revision) article.removeAttribute("aria-busy");
  }
}

void show();
