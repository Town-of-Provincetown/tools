# Harbormaster Forecast

The map opens on live guidance at MacMillan Pier. A 15-minute UTC cursor drives the map, timeline and point readings. Eastern labels use America/New_York. The public [spatial pointer](https://town-of-provincetown.github.io/data-catalog/data/forecasts/spatial/latest.json) selects three immutable packs. The client checks the index and pack hashes, model identities, units, coverage and run times before switching editions. It refreshes every five minutes. A failed refresh can retain a labeled verified edition only until expiry. Gaps stay unavailable.

Forecast starts verifying weather before requesting the property index and terrain grids.
The live pier opens even if property search or terrain is unavailable. A link
to a building waits for the local index. On a failed weather read, the retry
requests a fresh pointer and index and repeats the integrity checks.

Use **Open simulator** for the separate fictional storm and flood scenario. Shared views retain the selected mode, cursor, models and inspection point. Legacy `wind-and-tide/` links preserve query and hash.

## Forecast history

[History and pinned links](HISTORY.md) replay verified editions from December 23, 2026 UTC onward, with gaps where model or station coverage is missing. Use **Agency records** for observations and tide predictions retrieved later, from March 1, 2025 through December 23, 2026 UTC. These reconstructed records stay separate from the forecasts as issued.

## Current stations (#47)

The live map and simulator use the [Data Catalog station contract](https://github.com/Town-of-Provincetown/data-catalog/blob/b6eb296e7297da4d489174c1a8ac5d7eeb762023/browser/forecast/stations.mjs)
from release `b6eb296` (#235). The vendored `stations.mjs` matches that file
byte for byte. The shared forecast client differs only by a trailing blank line.

The panel uses wall-clock Eastern time and polls KPVC every five
minutes, USGS and PVHM3 every ten minutes and tide predictions hourly. Visible tabs share responses and retry times through browser
storage and Web Locks where available. Hidden tabs pause station polling.
A rate limit doubles the interval up to eight times the normal interval and
honors a longer readable Retry-After. Reloading keeps the original observation
and retrieval times. Separate browsers may still encounter provider limits.
Failed
sources remain unavailable. The forecast comparison uses the next NOAA
forecast step and the selected local connected-water threshold. The live and simulator maps share a wall-clock station panel. Expand NOAA water levels
to inspect exact hourly MLLW samples on a separate timeline from six hours
before the current hour through eighteen hours ahead. Expired series disappear
and lines stop at gaps. USGS readings stay in NAVD88 outside the MLLW chart.
The forecast comparison always uses the next NOAA step regardless of cursor.
An omitted step leaves a gap when the next reported value falls more than
one native interval ahead (six minutes for tide predictions, one hour for
the forecast). NOAA stage and tide values carry no point-level quality flag.
USGS approval and qualifier stay with the reported station ID.

Run `node harbormaster-forecast/tests/station-panel.browser.cjs "$PREVIEW_URL/"`
from the repository root to check that the scenario and scrubber leave the
station comparison unchanged.

## Shared MapLibre Renderer Pin

Base map rendering uses the zero-build MapLibre GL JS 5.1.0 + PMTiles 4.2.1 client library synced byte-for-byte from `Town-of-Provincetown/data-catalog` (`production` commit `b2b3fe38e69b9f7b4a0541818524dd434a7fee22`, edition `2026-12-16.5`) under `maps/`:

- `maps/coords.mjs`, `maps/resolver.mjs`, `maps/styles.mjs`, `maps/controls.mjs`, `maps/index.mjs`, and `maps/manifest.json` (SHA-256 pinned in `catalog-pin.json` and `FALLBACK_CATALOG_PIN` in `catalog.mjs`).
- `maps/land-mask.mjs` provides a catalog-derived regional land/water mask (`basemap.global` `2026-12-16.1`, Natural Earth v5.1.2 `ne_50m_land.geojson`, Public Domain) for synchronous wave-crest masking and offline 2D vector fallback when external map CDNs or imagery providers are unreachable.
- Switch between Forecast (default), Nautical (with `Not for navigation` notice and `ft`/`m` depth toggle), Satellite (with automatic vector fallback on upstream 503/offline), and Terrain (`NAVD88`) styles while preserving camera, weather layers, and time cursor.

## Operational Forecast Data View

Open **View forecast data** (`models.html`) for MacMillan Pier. The view uses the harbor subsets for four wind models, four pressure models, and three wave models, NOAA PVHM3 gauge and forecast, and CO-OPS 8446121 tide predictions. The reference client is copied from `Town-of-Provincetown/data-catalog` at `e7a9193`, `browser/forecast/forecast-client.mjs`. Keep its UTC interpolation and datum tests in sync when updating it.

Forecast Data checks the catalog every five minutes while visible and recalculates expiration every 30 seconds. The model readings load independently of NOAA. PVHM3 and CO-OPS use the same polling schedule as the map. It verifies the catalog run identity and subset checksum before showing values. Expired, missing, and out-of-range readings stay unavailable.

## Verification & Rollback

Serve the tools repository root over a local HTTP preview URL (`PREVIEW_URL`), then run these checks from the repository root with Chrome and `playwright-core` available:

```sh
node --check harbormaster-forecast/catalog.mjs
node harbormaster-forecast/tests/startup.cjs "$PREVIEW_URL/"
node harbormaster-forecast/tests/station-rate.browser.cjs "$PREVIEW_URL/"
node --test harbormaster-forecast/tests/*.test.mjs
node scripts/check-tool.cjs "$PREVIEW_URL/" harbormaster-forecast
node harbormaster-forecast/tests/browser.cjs "$PREVIEW_URL/"
node harbormaster-forecast/tests/grid-browser.cjs "$PREVIEW_URL/"
node harbormaster-forecast/tests/refresh.cjs "$PREVIEW_URL/" /path/to/baseline /path/to/newer
```

For the refresh check, supply two forecast directories containing `index.json` and `runs/` where the newer one includes unexpired GFS wind, GFS pressure, and GFS-Wave cycles with a different GFS run time.

Forecast and its redirect use the checked direct Alpha production PR route. Follow the repository README and ROLLBACK.md for deployment, hold and recovery. Confirm the live revision, model hashes, cursor and a signed-out Chrome journey after release.

## Catalog overlay coverage (#45)

Open **Map overlays & sources** to inspect the active style's layers. Check a layer to show it, adjust opacity relative to its original style, or expand a source for its attribution. Use **Inspect map center** after panning with the keyboard. Address search also opens building details. **Share view** includes the overlay preferences, including choices temporarily unavailable in another style.

The pinned map manifest has 21 assets (edition `2026-12-16.8`). The four styles use the shared client. Their local layers cover Provincetown only. The displayed zoom range describes the group, and individual features and labels may appear later. Zooming beyond native resolution does not add survey detail.

| Style | Additional controls |
| --- | --- |
| Forecast | MassDEP eelgrass and historical Long Point shoreline epochs (1933, 1994 and 2018) |
| Nautical | Eelgrass and NOAA chart bathymetry, with regional shoals below z10 and ENC detail from z10. Not for navigation. |
| Satellite | NASA and EOX regional imagery, plus MassGIS spring 2023 aerial imagery at z14–18. Roads may be obscured by opaque imagery. |
| Terrain | Hillshade and DEM relief in NAVD88, z10–15 |

All four support local roads, MacMillan Pier, buildings and navigation aids. Path and structure coverage varies by style. Parcel linkage uses the public LOC_ID on matched footprints. There is no separate parcel boundary layer. The address index supports lookup. The numeric harbor depth grid is distinct from chart soundings and has no rendered layer in these styles. The three model packs and four flood grids are outside this panel. Without WebGL the basic geographic canvas and address search remain available. Direct imagery depends on upstream availability.

Run `node harbormaster-forecast/tests/overlays.browser.cjs "$PREVIEW_URL/"` with Chrome, playwright-core and access to the pinned map libraries. This exercises keyboard and touch controls, delayed tiles, style changes, view links and blocked WebGL library fallback.

## WoodBlock workspace

See [presets, saved views and sharing](PUBLIC-VIEWS.md).

Forecast uses the kit v1 heading, action and row components. The shell owns section navigation. The map uses a right inspector in place of the kit's left navigation rail. Below 881 CSS pixels the inspector becomes a scrollable inline bottom sheet. The toolbar rows scroll horizontally to accommodate all geographic scopes and layer options. Native buttons and range controls remain in the keyboard order.

The sticky time control mirrors the comparison chart cursor. Only the original slider updates Forecast time, so UTC, Eastern time, simulation and shared links use the same conversion. Collapsing the chart keeps the map, selection and timeline mounted. Closing a reading with Escape returns focus to the disclosure, except inside editable controls. The timeline, map legends and scale stay local to Forecast.

For the workspace smoke test, serve the Tools production tree under `/tools/`, the Design System under `/design-system/` and the WoodBlock site under `/woodblock/` on one loopback origin. Run `node tests/workspace.cjs http://127.0.0.1:8736/ /tmp` with Playwright Core and Chrome available. The optional second argument is an existing screenshot directory. These screenshots use deterministic weather fixtures and are unsuitable for operational guidance.

## Verify a public spatial update

Read the [spatial pointer](https://town-of-provincetown.github.io/data-catalog/data/forecasts/spatial/latest.json)
and record its SHA-256, previous digest and the successful Catalog Pages run.
From this folder, with Chrome and Playwright Core installed, run
`node tests/production-pier.cjs "$SHA256" "$UTC"`. Choose an exact UTC
quarter hour in the next 48 hours, such as `2026-12-24T12:00:00Z` for
the December 24 verification. The check opens clean Forecast, WoodBlock
and Forecast Data pages and compares MacMillan Pier wind, pressure and waves
at the same valid instant. It checks the displayed precision of each map value.
A failure at a quarter-hour boundary warrants a fresh read of all three pages.

Repeat at the same UTC instant after the next automatic advance. The second
pointer must identify the first digest as its predecessor. Confirm the scheduled
publisher requested each run. A redeploy of the same grids does not count.
