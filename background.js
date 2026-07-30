// Knight Watch — background service worker.
// Keeps the toolbar badge in sync with the number of saved TrainerDB pages.

async function updateBadge() {
  const { kw_saved = [] } = await chrome.storage.local.get("kw_saved");
  const count = kw_saved.length;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#10b981" });
}

chrome.runtime.onInstalled.addListener(updateBadge);
chrome.runtime.onStartup.addListener(updateBadge);

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === "kw_saved_changed") {
    updateBadge();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.kw_saved) {
    updateBadge();
  }
});
