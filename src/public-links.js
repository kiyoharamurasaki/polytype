const repository = "https://github.com/kiyoharamurasaki/polytype";
export const issueURL = repository + "/issues/new";
const coffee = "https://ko-fi.com/kiyoharamurasaki";
const submission = "";
// The public key of the contact form on Web3Forms. While this is empty, the form and its link stay hidden.
export const contactKey = "89856603-4284-43e8-bfcb-e06520f801f2";
const contact = contactKey && "./contact.html";
// The public changelog on Notion, with all three languages on one page.
const changelog = "https://inky-handspring-9ed.notion.site/Polytype-Changelog-nderungen-4459dc1d3d0c814f98afc3bca3308c71";
// The layout rules as a Gemini notebook, for asking questions. Google asks readers to sign in.
const notebook = "https://notebook.google.com/notebook/f115ab05-688f-455a-a7d3-5678c2ee5862";
// The public Notion pages, one for each language.
const roadmap = {
  ja: "https://app.notion.com/p/Polytype-4459dc1d3d0c8105a85cf94f56156776",
  en: "https://app.notion.com/p/4459dc1d3d0c8181bfbfd168f933ccdf",
  de: "https://app.notion.com/p/4459dc1d3d0c81ed9b09d53d83d7edb0",
};
// The owner has confirmed receipt at this support address.
const supportMailbox = "info";
const supportDomain = "polytype.ink";

export function supportContact() {
  return supportMailbox && supportDomain ? supportMailbox + "@" + supportDomain : "";
}

/** The address behind a link name, in the language of the page. Empty when there is none yet. */
export function publicURL(name) {
  return {
    repository,
    roadmap: roadmap[document.documentElement.lang] ?? roadmap.en,
    changelog,
    notebook,
    contact,
    coffee: supportContact() && coffee,
    submission: submission || issueURL,
  }[name];
}

export function showPublicLinks() {
  for (const link of document.querySelectorAll("[data-public-link]")) {
    const href = publicURL(link.dataset.publicLink);
    if (!href) continue;
    link.href = href;
    link.hidden = false;
  }
}
