# Harbormaster Forecast

The storm map is a simulation. The pinned MacMillan reach grids (`local-data.js`), property overlap calculation, and fictional water curves stay separate from the operational forecast data view (`models.html`). Legacy `wind-and-tide/` URLs redirect here with query and hash preserved.

## Station panel preview (#47)

The local preview vendors `stations.mjs` from the draft Data Catalog station
contract at `fa068e0` (#235). Reconcile it with the accepted revision before
release. The panel uses wall-clock Eastern time and polls KPVC every five
minutes, USGS and PVHM3 every ten minutes and tide predictions hourly. Failed
sources remain unavailable. The forecast comparison uses the next NOAA
forecast step and the selected local connected-water threshold. The map,
extra-water scenario and storm chart remain simulated. Expand NOAA water levels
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

The operational view rechecks the catalog and NOAA every five minutes and recalculates expiration every 30 seconds. It verifies the catalog run identity and subset checksum before showing values. Expired, missing, and out-of-range readings stay unavailable.

## Verification & Rollback

Serve the tools repository root over a local HTTP preview URL (`PREVIEW_URL`), then run these checks from the repository root with Chrome and `playwright-core` available:

```sh
node --check harbormaster-forecast/catalog.mjs
node --test harbormaster-forecast/tests/*.test.mjs
node scripts/check-tool.cjs "$PREVIEW_URL/" harbormaster-forecast
node harbormaster-forecast/tests/browser.cjs "$PREVIEW_URL/"
node harbormaster-forecast/tests/refresh.cjs "$PREVIEW_URL/" /path/to/baseline /path/to/newer
```

For the refresh check, supply two forecast directories containing `index.json` and `runs/` where the newer one includes unexpired GFS wind, GFS pressure, and GFS-Wave cycles with a different GFS run time.

To roll back `harbormaster-forecast/` to the previous verified renderer without force-pushing, follow `ROLLBACK.md`: revert the `harbormaster-forecast/` commit on `development`, confirm `Check development tools` and `Release protected tools` pass, and promote the restored build through `staging` and `production` via `bash scripts/promote-tool.sh harbormaster-forecast staging` and `bash scripts/promote-tool.sh harbormaster-forecast production`.
