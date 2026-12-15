# Harbor Tools Index & Embedded Views (`embeds`, `#70`)

This document describes how the Harbor Tools portal (`index.html`) and its embedded views resolve pinned `data-catalog` `v1.0.0` (`2026-12-14.1`) metadata while preserving all existing public URLs, desktop/mobile layout, signed-out loads, and third-party embed boundaries.

## Pinned Catalog Release

- **Catalog Release:** [`v1.0.0`](https://github.com/Town-of-Provincetown/data-catalog/releases/tag/v1.0.0) (`2026-12-14.1`)
- **Pin Manifest:** [`catalog-pin.json`](../catalog-pin.json)
- **Catalog Reads:**
  - `water.station-pvhm3` (`2026-12-14.1`, SHA-256 `c97ef83574669a3895479dacd537199f0918ad90e51d61ec125afc7d74e5a863`)
  - `views.waterfront` (`2026-12-14.1`, reference record)
  - `views.harbor` (`2026-12-14.1`, SHA-256 `6e5e5bb774e593c6f9126624d16ae6df78e25b969034ee256c2b888732faa311`)

## Before / After Summary

| Aspect | Before (`bc2b439`) | After (`#70`) |
| --- | --- | --- |
| Root portal (`index.html`) | Hardcoded single `<li><a href="water-level/">...</a></li>` | Resolves `launch_links` and `saved_views` from `catalog-pin.json` with inline fallback (`FALLBACK_CATALOG_PIN`) |
| Public URLs | `https://town-of-provincetown.github.io/tools/` and `water-level/` | Preserved identically; all existing links and routes unchanged |
| Saved views | Not surfaced on root index | Surfaces approved `views.waterfront` (`?map=2d`, `?mode=board`) and third-party `embed.windy.com` |
| Signed-out & offline resilience | Static HTML only | Static HTML fallback + inline JS fallback when `catalog-pin.json` is missing, offline, or stale |
| Secrets & auth | No secrets in `index.html` | Unchanged: zero secrets or auth required; `config.js` stays deploy-time only |

## Launch URLs & Migrated Target Cross-References

| Surface / Tool | Route / Public URL | Linked from Root | V2 Issue | Notes |
| --- | --- | --- | --- | --- |
| Harbor Tools Index | `https://town-of-provincetown.github.io/tools/` | Yes (root) | `#70` | Portal landing page (`index.html`) |
| Water Level (`water`) | `water-level/` (`https://town-of-provincetown.github.io/tools/water-level/`) | Yes | `#39` | Embeddable NOAA NWPS `PVHM3` / CO-OPS `8446121` hydrograph |
| Harbormaster Forecast (`wind`) | `harbormaster-forecast/` (`https://town-of-provincetown.github.io/tools/harbormaster-forecast/`) | Yes | `#40` | Simulated 48h forecast. The old `wind-and-tide/` URL redirects here. |
| Lex Lean (`lean`) | `lex-lean/` (`https://town-of-provincetown.github.io/tools/lex-lean/`) | No | `#42` | Retained unlinked Lean 4 shellfish verification pilot |
| MacMillan Digital Twin (`pack`) | `https://town-of-provincetown.github.io/macmillan/` | Saved views | `#68` | Shareable public 2D/board/view URLs (`views.waterfront`) |

## Approved Saved Views & Embed Settings

- **MacMillan Waterfront 2D Map:** `https://town-of-provincetown.github.io/macmillan/?map=2d` (`views.waterfront`)
- **MacMillan Board Presentation View:** `https://town-of-provincetown.github.io/macmillan/?mode=board` (`views.waterfront`)
- **Water Level Embed:** `https://town-of-provincetown.github.io/tools/water-level/` — supports `<iframe>` and Notion `/embed` with responsive height (`--h:clamp(340px,52vh,620px)`), `color-scheme: light dark`, `:root[data-theme=light|dark]`, and 10-minute client polling.
- **Harbor Tools Portal (`index.html`):**
  - **Desktop & Mobile:** `<meta name="viewport" content="width=device-width,initial-scale=1">`, `max-width: 560px`, and `@media (max-width: 520px)` compact margin.
  - **Iframe / Notion:** Supports `color-scheme: light dark`, signed-out loading (no cookies or auth tokens required), and static HTML fallback before script execution.

## Third-Party Dependencies & Secret Boundaries

- **Windy Embed Widget (`https://embed.windy.com`):** Independent third-party `<iframe>` weather map widget. Requires no API key and works in Notion `/embed`.
- **Windy Map Forecast API:** Browser key `WINDY_MAP_KEY` is injected at deploy time into gitignored `config.js` by `.github/workflows/pages.yml` and restricted to the GitHub Pages origin.
- **Windy Point Forecast API & Webcams API:** Server-side secrets only; never placed in `config.js`, `catalog-pin.json`, or browser JavaScript. See [`docs/windy-and-secrets.md`](windy-and-secrets.md).
- **Windy Plugins (`docs.windy-plugins.com`):** Run inside `windy.com` only; cannot be embedded on GitHub Pages or Notion.

## Retained Local Sources

- Unlinked sibling directories (`bid-manager/`, `lex-lean/`) remain in `Town-of-Provincetown/tools` without root launch links, matching `views.harbor` (`harbor-views.csv`).
- Local `config.js` (copied from `config.example.js`) and `.env` files remain gitignored and excluded from `catalog-pin.json` and `data-catalog`.

## Rollback Procedure

1. Revert the `#70` merge commit on `main` (or restore `index.html` to `ef8e61d:index.html` and remove `catalog-pin.json`, `docs/embed-views.md`, and `tests/embeds-catalog-pin.test.mjs`).
2. Fast-forward `prod` to the reverted `main` (`git push origin main:prod`) and allow `.github/workflows/pages.yml` to redeploy GitHub Pages.
3. The immutable `data-catalog` `v1.0.0` release and its `2026-12-14.1` records remain untouched.
