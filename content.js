/**
 * Knight Watch — content script
 * Runs on trainerdb.com. Adds:
 *  1. Dead-link guard for known-broken routes (/browse-jobs, /support)
 *  2. A command palette (Ctrl+Shift+K) built from the page's own live nav links
 *  3. A persistent profile-completion tracker widget (trainer dashboard)
 *  4. A "save this page" bookmarking tool (jobs, profiles, anything worth returning to)
 *
 * Because TrainerDB is a client-rendered Next.js app, most of this re-scans the
 * DOM on a MutationObserver rather than only on page load, since navigating
 * between routes does not trigger a full document reload.
 */

(function () {
  const KNOWN_DEAD_ROUTES = ["/browse-jobs", "/support"];

  const state = {
    savedCount: 0,
  };

  /* ---------- tiny toast helper ---------- */
  function toast(message) {
    const existing = document.querySelector(".kw-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.className = "kw-toast";
    el.textContent = message;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("kw-toast--show"));
    setTimeout(() => {
      el.classList.remove("kw-toast--show");
      setTimeout(() => el.remove(), 250);
    }, 3200);
  }

  /* ---------- 1. Dead-link guard ---------- */
  function isKnownDeadHref(href) {
    try {
      const url = new URL(href, location.href);
      if (url.hostname !== location.hostname) return false;
      return KNOWN_DEAD_ROUTES.some(
        (route) => url.pathname === route || url.pathname === route + "/"
      );
    } catch {
      return false;
    }
  }

  document.addEventListener(
    "click",
    (e) => {
      const anchor = e.target.closest && e.target.closest("a[href]");
      if (!anchor) return;
      if (isKnownDeadHref(anchor.getAttribute("href"))) {
        e.preventDefault();
        e.stopPropagation();
        toast("Knight Watch: that link is a known dead end on TrainerDB — sending you home instead.");
        setTimeout(() => {
          location.href = "/";
        }, 900);
      }
    },
    true
  );

  /* ---------- 2. Command palette ---------- */
  function collectLiveNavLinks() {
    const seen = new Map();
    const candidates = document.querySelectorAll(
      "header a[href], nav a[href], footer a[href]"
    );
    candidates.forEach((a) => {
      const text = (a.textContent || "").trim();
      const href = a.getAttribute("href");
      if (!text || !href) return;
      if (href.startsWith("#")) return;
      if (isKnownDeadHref(href)) return; // don't offer dead ends in the palette
      if (/^https?:\/\//i.test(href) && !href.includes(location.hostname)) return;
      if (!seen.has(text)) seen.set(text, href);
    });
    return Array.from(seen.entries()).map(([label, href]) => ({ label, href }));
  }

  function buildPalette() {
    if (document.querySelector(".kw-palette-overlay")) return;
    const links = collectLiveNavLinks();

    const overlay = document.createElement("div");
    overlay.className = "kw-palette-overlay";

    const box = document.createElement("div");
    box.className = "kw-palette";
    box.innerHTML = `
      <div class="kw-palette-header">
        <span class="kw-palette-title">♞ Knight Watch — Quick Nav</span>
        <span class="kw-palette-hint">Esc to close</span>
      </div>
      <input class="kw-palette-input" type="text" placeholder="Type to jump anywhere on TrainerDB…" />
      <div class="kw-palette-list"></div>
    `;
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const listEl = box.querySelector(".kw-palette-list");
    const inputEl = box.querySelector(".kw-palette-input");

    function render(filter) {
      const f = (filter || "").toLowerCase();
      listEl.innerHTML = "";
      const filtered = links.filter((l) => l.label.toLowerCase().includes(f));
      if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "kw-palette-empty";
        empty.textContent = "No matching links found on this page.";
        listEl.appendChild(empty);
        return;
      }
      filtered.forEach((l) => {
        const item = document.createElement("a");
        item.className = "kw-palette-item";
        item.href = l.href;
        item.textContent = l.label;
        item.addEventListener("click", () => overlay.remove());
        listEl.appendChild(item);
      });
    }

    render("");
    inputEl.addEventListener("input", () => render(inputEl.value));
    inputEl.focus();

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.remove();
    });
    document.addEventListener("keydown", function escHandler(e) {
      if (e.key === "Escape") {
        overlay.remove();
        document.removeEventListener("keydown", escHandler);
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      buildPalette();
    }
  });

  /* ---------- 3. Profile completion tracker ---------- */
  function findProfileCompletion() {
    const all = document.querySelectorAll("body *");
    let headingEl = null;
    for (const el of all) {
      if (el.children.length === 0 && /profile completion/i.test(el.textContent || "")) {
        headingEl = el;
        break;
      }
    }
    if (!headingEl) return null;

    // Look within the same card/container for a percentage and subsection rows
    const container =
      headingEl.closest("[class]") && headingEl.closest("[class]").parentElement
        ? headingEl.closest("[class]").parentElement
        : headingEl.parentElement;
    if (!container) return null;

    const text = container.textContent || "";
    const overallMatch = text.match(/(\d{1,3})\s?%/);
    const overall = overallMatch ? parseInt(overallMatch[1], 10) : null;

    const subsectionNames = [
      "Basic information",
      "Chess experience",
      "Coaching portfolio",
      "Chess certifications",
    ];
    const subsections = [];
    subsectionNames.forEach((name) => {
      const re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^\\d%]*(\\d{1,3})\\s?%");
      const m = text.match(re);
      subsections.push({ name, pct: m ? parseInt(m[1], 10) : null });
    });

    return { overall, subsections };
  }

  function renderProfileWidget() {
    const data = findProfileCompletion();
    const existing = document.querySelector(".kw-profile-widget");

    if (!data || data.overall === null) {
      if (existing) existing.remove();
      return;
    }

    let widget = existing;
    if (!widget) {
      widget = document.createElement("div");
      widget.className = "kw-profile-widget";
      document.body.appendChild(widget);
    }

    const incomplete = data.subsections.filter((s) => s.pct !== null && s.pct < 100);
    const rows = data.subsections
      .map((s) => {
        const pct = s.pct === null ? "—" : s.pct + "%";
        const cls = s.pct !== null && s.pct >= 100 ? "kw-row-done" : "kw-row-todo";
        return `<div class="kw-profile-row ${cls}"><span>${s.name}</span><span>${pct}</span></div>`;
      })
      .join("");

    widget.innerHTML = `
      <div class="kw-profile-header">
        <span>♟ Profile: ${data.overall}%</span>
        <button class="kw-profile-close" title="Hide">×</button>
      </div>
      <div class="kw-profile-bar-track"><div class="kw-profile-bar-fill" style="width:${data.overall}%"></div></div>
      <div class="kw-profile-body">${rows}</div>
      ${
        incomplete.length
          ? `<div class="kw-profile-tip">Next up: ${incomplete[0].name}</div>`
          : `<div class="kw-profile-tip">Profile complete — nice work.</div>`
      }
    `;

    widget.querySelector(".kw-profile-close").addEventListener("click", () => {
      widget.classList.add("kw-profile-widget--collapsed");
    });
  }

  /* ---------- 4. Save-this-page bookmarking ---------- */
  function currentPageRecord() {
    return {
      title: document.title || location.pathname,
      url: location.href,
      savedAt: Date.now(),
    };
  }

  function isSavablePage() {
    // Skip saving the homepage/auth/dashboard chrome itself; encourage saving
    // job posts, trainer profiles, and other content pages.
    const p = location.pathname;
    return !["/", "/auth/login", "/auth/register"].includes(p);
  }

  async function refreshSaveButton() {
    const btn = document.querySelector(".kw-save-fab");
    if (!btn) return;
    const { kw_saved = [] } = await chrome.storage.local.get("kw_saved");
    const already = kw_saved.some((r) => r.url === location.href);
    btn.classList.toggle("kw-save-fab--saved", already);
    btn.textContent = already ? "★ Saved" : "☆ Save this page";
  }

  function buildSaveFab() {
    if (document.querySelector(".kw-save-fab")) return;
    if (!isSavablePage()) return;
    const btn = document.createElement("button");
    btn.className = "kw-save-fab";
    btn.textContent = "☆ Save this page";
    btn.addEventListener("click", async () => {
      const { kw_saved = [] } = await chrome.storage.local.get("kw_saved");
      const already = kw_saved.findIndex((r) => r.url === location.href);
      let next;
      if (already >= 0) {
        next = kw_saved.filter((_, i) => i !== already);
        toast("Removed from Knight Watch saved list.");
      } else {
        next = [currentPageRecord(), ...kw_saved].slice(0, 200);
        toast("Saved. Open the Knight Watch popup to see your list.");
      }
      await chrome.storage.local.set({ kw_saved: next });
      chrome.runtime.sendMessage({ type: "kw_saved_changed", count: next.length });
      refreshSaveButton();
    });
    document.body.appendChild(btn);
    refreshSaveButton();
  }

  /* ---------- SPA-aware refresh loop ---------- */
  function refreshAll() {
    renderProfileWidget();
    buildSaveFab();
    refreshSaveButton();
  }

  let lastPath = location.pathname;
  const observer = new MutationObserver(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      // route changed client-side; remove stale fab if page no longer savable
      const fab = document.querySelector(".kw-save-fab");
      if (fab && !isSavablePage()) fab.remove();
    }
    refreshAll();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  refreshAll();
})();
