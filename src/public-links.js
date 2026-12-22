// Set these URLs when the public repository and support page are ready.
const repository = "";
const coffee = "";
const submission = "";
// The owner has confirmed receipt at this support address.
const supportMailbox = "info";
const supportDomain = "polytype.ink";

export function supportContact() {
  return supportMailbox && supportDomain ? supportMailbox + "@" + supportDomain : "";
}

export function showPublicLinks() {
  const urls = { repository, coffee: supportContact() && coffee, submission: submission || (repository && repository + "/issues/new") };
  for (const link of document.querySelectorAll("[data-public-link]")) {
    const href = urls[link.dataset.publicLink];
    if (!href) continue;
    link.href = href;
    link.hidden = false;
  }
}
