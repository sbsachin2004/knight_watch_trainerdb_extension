# ♞ Knight Watch — a TrainerDB companion extension

A Chrome extension for [trainerdb.com](https://trainerdb.com) that fixes a couple of
its rougher edges and adds a few things trainers and academies would probably want
day-to-day: a quick-nav command palette, a floating profile-completion tracker, a
save-for-later list for job posts and profiles, and a guard against two known dead
links on the site.

## Why I built this

Before writing any code I spent an hour actually using TrainerDB (homepage, the
`/browse-jobs` 404, login, and a logged-in trainer dashboard) with DevTools open —
see `trainerdb-exploration-notes.pdf` in this repo for the full write-up. Three
findings from that pass shaped what the extension does:

1. **Two dead links exist sitewide.** `/browse-jobs` and `/support` both 404 —
   `/browse-jobs` fires as a silent background prefetch on *every* page, and
   `/support` is the "Contact support" link on TrainerDB's own 404 page (so the
   page whose whole job is catching lost users has a broken recovery link).
   Knight Watch can't fix TrainerDB's server, but it can stop a real click on
   either link from dead-ending a user — it intercepts the click and routes home
   with a toast instead.
2. **The dashboard's profile-completion card is easy to lose track of.** It's a
   good onboarding nudge, but it only exists on one page and scrolls out of view.
   A trainer bouncing between "Find Jobs" and their profile has no persistent
   reminder of what's left to finish.
3. **There's no way to shortlist listings.** The site (as explored) has no
   bookmarking, and job listings/trainer profiles are exactly the kind of content
   people want to compare across tabs and sessions.

## What it does

| Feature | Where | Details |
|---|---|---|
| **Dead-link guard** | every page | Clicking a link to `/browse-jobs` or `/support` is intercepted; you get a toast explaining it's a known issue and are sent home instead of hitting a 404. |
| **Quick-nav command palette** | every page | `Ctrl+Shift+K` (or the popup button) opens a searchable palette. It's built live from the header/nav/footer links **actually present on the page you're on** — not a hardcoded sitemap — so it stays correct if TrainerDB reorganizes its nav. |
| **Profile completion tracker** | trainer dashboard | Finds the "Profile completion" card by its text content (robust to TrainerDB's client-rendered, class-name-shuffling React build) and mirrors it in a small floating widget that stays visible while you navigate, with a "next up" nudge for the lowest-complete section. Dismissible. |
| **Save this page** | any content page (jobs, profiles, etc.) | A floating "☆ Save this page" button stores the title + URL locally. The toolbar badge shows your saved count; the popup lists everything saved with one-click open/remove. |

All of this is scoped to `trainerdb.com` only — the extension does nothing on any
other site.

## Installation

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this project's folder.
5. Visit `https://trainerdb.com`. You should see the "☆ Save this page" button
   (on non-homepage routes) and can press `Ctrl+Shift+K` to try the quick nav.

No build step, no dependencies — it's plain HTML/CSS/JS (Manifest V3).

## Project structure

```
knight-watch/
├── manifest.json     # MV3 manifest, permissions scoped to trainerdb.com
├── content.js         # injected UI + behavior (palette, tracker, save button, link guard)
├── content.css         # styles for the injected UI, all classes prefixed .kw- to avoid collisions
├── background.js       # service worker — keeps the toolbar badge count in sync
├── popup.html/.css/.js # toolbar popup — saved list + quick-nav launcher
└── icons/               # 16/48/128 px icons
```

## Assumptions & limitations

- **The profile-completion tracker only activates if it finds text matching
  "Profile completion" plus a `NN%` on the page.** I only had a screenshot of the
  trainer dashboard to go on (see the linked exploration notes), not the live DOM,
  so the parser matches on visible text rather than CSS selectors/classes, which
  should be more resilient to TrainerDB's build hashes changing but could still
  miss it if the wording changes.
- **The dead-link guard only covers the two routes actually confirmed broken**
  (`/browse-jobs`, `/support`). It deliberately does *not* try to guess a "correct"
  destination for those routes, since I don't know what TrainerDB intends them to
  be — it just avoids stranding the user on a 404.
- **The command palette reads whatever links are on the current page**, so its
  contents will vary by page (e.g., it can't offer a link to a page whose only
  link lives somewhere you haven't visited yet).
- **"Save this page" is intentionally generic** rather than scraping structured
  job/profile data, since the job-detail and trainer-profile page markup wasn't
  something I could inspect directly in the one-hour window — it stores
  title + URL, which works regardless of page type.
- Not tested against the Academy/recruiter-side dashboard or the registration
  flow, since those weren't part of the explored surface area either.
- This is an unofficial, community-built tool and isn't affiliated with or
  endorsed by TrainerDB.

## Possible next steps

- Once the job-listing DOM structure is confirmed, parse structured fields
  (role, location, pay) into the saved list instead of just title/URL.
- Extend the palette with fuzzy matching instead of substring filtering.
- Add an options page to let users toggle individual features off.
