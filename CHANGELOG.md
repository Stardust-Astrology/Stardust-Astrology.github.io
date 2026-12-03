# Stardust Astrology — Deployment & Engineering Changelog

Maintained in-line alongside `/Gemini/CHANGELOG.md` on Google Drive.

## [2026-12-03] — Unified Public Navigation, Untethered Creator Satellites & QR Target
- **Standardized Public Navigation & Headers:** Replaced legacy `./journal.html` links in public navbars with **Books** (`./book.html`) and **Musings** (`./musings.html`), upgraded `book.html`, `stardustEA.html`, `voxlumina.html`, `workbook.html`, and `musings.html` to the unified `.site-header` and `.site-footer`, and synchronized active nav rendering in `assets/js/site-config.js` and `assets/js/common.js`.
- **Untethered Creator Satellites:** Removed `assets/js/desk-link.js` and stripped all links/references to `desk.html`, `author.html`, `studio.html`, and `journal.html` from public pages and scripts so creator tools remain unlinked satellites gated by Cloudflare Zero Trust.
- **Books Hub & Label Alignment:** Converted `book.html` into the central **Books & Readers** hub linking *The Sovereign Luminary Companion* (`./companion.html`), *Stardust: Encyclopedia Arcana* (`./stardustEA.html`), *Vox Lumina* (`./voxlumina.html`), and *The Workbook* (`./workbook.html`). Updated `index.html` to label `./musings.html` consistently as **Musings**.
- **Production Domain & QR Target:** Set `productionUrl: 'https://stardustastrology.net/'` in `assets/js/site-config.js` and standardized `downloads.html` (`https://stardustastrology.net/downloads`) as the target landing page for the deck's QR code.

## [2026-12-03] — Zoho Domain Email (`stardustastrology.net`) & Creator Desk Mail Card
- **Configured Zoho Mail Forever Free:** Verified `stardustastrology.net` via Cloudflare Domain Connect (MX, SPF, DKIM active) and created mailboxes (`seth@stardustastrology.net` and `janie@stardustastrology.net`).
- **Updated `desk.html` (`8030354`):** Added the **Stardust Mail** launch card (`https://mail.zoho.com/`, `target="_blank"`) in a balanced 2×2 workspace grid alongside **Author Desk**, **Live Draw Studio**, and **Private Sanctuary Journal**.

## [2026-12-03] — Unified Creator Desk (`/desk`) & Inline Changelog Workflow
- **Added `desk.html` (`bf2d9f2`):** Unified Creator Desk workspace hub displaying live Google sign-in status, entry/passage/draft counts from `STARDUST_VAULT`, one-tap cards for **Author Desk** (`/author`), **Live Draw Studio** (`/studio`), and **Private Sanctuary Journal** (`/journal`), plus quick preview links to live public pages (`musings.html`, `voxlumina.html`, `workbook.html`, `book.html`).
- **Established `CHANGELOG.md` (`c90194f`):** Created `/Gemini/CHANGELOG.md` on Google Drive and `CHANGELOG.md` in the repository, wired in-line into `/Gemini/SOP.md`.

## [2026-12-03] — Live Public Readers Connected to `STARDUST_VAULT`
- **Updated `worker.js` (`d337f80`):** Added read-only `/api/public/vox` and `/api/public/workbook` endpoints alongside `/api/public/musings`, filtering out `Private Entry` and unpublished items.
- **Created `musings.html` (`d337f80`):** Live reader for published `Reflections`, `Public Journal`, and `Affirmations` with section filters and search.
- **Updated `voxlumina.html` & `workbook.html` (`7ec3f1a`):** Wired *Vox Lumina* chapters and *The Workbook* illustrated spread lessons + YouTube embeds directly to `/api/public/vox` and `/api/public/workbook`.

## [2026-12-03] — Zero-Knowledge Encrypted Private Journal (`/journal`)
- **Updated `worker.js` & `journal.html` (`101f87d`, `f73c8ed`):** Implemented browser-side `PBKDF2` + `AES-GCM-256` passphrase encryption, single-owner email binding (`journal:owner`), and tamper-evident append-only audit logging (`journal:audit`) with visual alert banners on unauthorized or failed unlock attempts.

## [2026-12-03] — Cloudflare Workers KV Backend & Multi-Session Studio
- **Added `wrangler.jsonc` & `worker.js` (`5e7abe8`):** Configured Cloudflare Workers Static Assets with `STARDUST_VAULT` KV binding and authenticated `/api/vault/:collection` routes verified via `Cf-Access-Authenticated-User-Email`.
- **Connected `author.html` & `studio.html` (`41459b3`, `8f1c99c`):** Replaced local-only storage with live KV sync, automatic local-to-cloud migration, and a multi-session **Saved Readings & Drafts** shelf in Studio.

## [2026-12-03] — Standalone Reader & Creator Pages
- **Added `book.html`, `voxlumina.html`, `stardustEA.html`, `workbook.html`, `studio.html`, `author.html` (`7532867`–`d31d57b`):** Built standalone virtual reader and creator studio pages on `Stardust-Astrology/Stardust-Astrology.github.io` (`main`).
