const repository = "https://github.com/kiyoharamurasaki/polytype";
export const issueURL = repository + "/issues/new";
const coffee = "https://ko-fi.com/kiyoharamurasaki";
const submission = "";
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

export function showPublicLinks() {
  const urls = {
    repository,
    roadmap: roadmap[document.documentElement.lang] ?? roadmap.en,
    coffee: supportContact() && coffee,
    submission: submission || issueURL,
  };
  for (const link of document.querySelectorAll("[data-public-link]")) {
    const href = urls[link.dataset.publicLink];
    if (!href) continue;
    link.href = href;
    link.hidden = false;
  }
}
