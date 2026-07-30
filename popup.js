async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function isTrainerDbUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname === "trainerdb.com" || u.hostname === "www.trainerdb.com";
  } catch {
    return false;
  }
}

function timeAgo(ts) {
  const diffMs = Date.now() - ts;
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

async function renderSavedList() {
  const { kw_saved = [] } = await chrome.storage.local.get("kw_saved");
  const listEl = document.getElementById("saved-list");
  const emptyEl = document.getElementById("saved-empty");
  const countEl = document.getElementById("saved-count");
  const clearBtn = document.getElementById("clear-saved");

  countEl.textContent = String(kw_saved.length);
  listEl.innerHTML = "";

  if (kw_saved.length === 0) {
    emptyEl.hidden = false;
    clearBtn.hidden = true;
    return;
  }
  emptyEl.hidden = true;
  clearBtn.hidden = false;

  kw_saved.forEach((record, index) => {
    const li = document.createElement("li");

    const main = document.createElement("div");
    main.className = "pop-item-main";

    const titleLink = document.createElement("a");
    titleLink.className = "pop-item-title";
    titleLink.href = record.url;
    titleLink.target = "_blank";
    titleLink.rel = "noopener noreferrer";
    titleLink.textContent = record.title || record.url;

    const urlLine = document.createElement("div");
    urlLine.className = "pop-item-url";
    urlLine.textContent = `${new URL(record.url).pathname} · ${timeAgo(record.savedAt)}`;

    main.appendChild(titleLink);
    main.appendChild(urlLine);

    const removeBtn = document.createElement("button");
    removeBtn.className = "pop-item-remove";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove";
    removeBtn.addEventListener("click", async () => {
      const { kw_saved: current = [] } = await chrome.storage.local.get("kw_saved");
      const next = current.filter((_, i) => i !== index);
      await chrome.storage.local.set({ kw_saved: next });
      renderSavedList();
    });

    li.appendChild(main);
    li.appendChild(removeBtn);
    listEl.appendChild(li);
  });
}

async function init() {
  const tab = await getActiveTab();
  const onSite = tab && tab.url && isTrainerDbUrl(tab.url);

  document.getElementById("on-site").hidden = !onSite;
  document.getElementById("not-on-site").hidden = onSite;

  if (onSite) {
    document.getElementById("open-palette").addEventListener("click", async () => {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "k", ctrlKey: true, shiftKey: true })
          );
        },
      });
      window.close();
    });
  }

  document.getElementById("clear-saved").addEventListener("click", async () => {
    await chrome.storage.local.set({ kw_saved: [] });
    renderSavedList();
  });

  renderSavedList();
}

init();
