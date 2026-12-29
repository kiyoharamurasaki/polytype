const repository = "https://github.com/kiyoharamurasaki/polytype";
const coffee = "https://ko-fi.com/kiyoharamurasaki";
const submission = "";
// The public Notion page. While this is empty, the footer link stays hidden.
const roadmap = "";
// The owner has confirmed receipt at this support address.
const supportMailbox = "info";
const supportDomain = "polytype.ink";

export function supportContact() {
  return supportMailbox && supportDomain ? supportMailbox + "@" + supportDomain : "";
}

export function showPublicLinks() {
  const urls = { repository, roadmap, coffee: supportContact() && coffee, submission: submission || (repository && repository + "/issues/new") };
  for (const link of document.querySelectorAll("[data-public-link]")) {
    const href = urls[link.dataset.publicLink];
    if (!href) continue;
    link.href = href;
    link.hidden = false;
  }
}
