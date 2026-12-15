# Harbormaster Forecast

The storm map is a simulation. The pinned MacMillan snapshot, property overlap calculation and fictional water curves stay separate from the forecast data view. Wind & Tide URLs still redirect here.

Open **View forecast data** for MacMillan Pier. The view uses the harbor subsets for four wind models, four pressure models and three wave models, NOAA PVHM3 gauge and forecast, and CO-OPS 8446121 tide predictions. The reference client is copied from Town-of-Provincetown/data-catalog at e7a9193, browser/forecast/forecast-client.mjs. Keep its UTC interpolation and datum tests in sync when updating it.

The app rechecks the catalog and NOAA every five minutes and recalculates expiration every 30 seconds. It verifies the catalog run identity and subset checksum before showing values. Expired, missing and out-of-range readings stay unavailable. The five-minute poll does not control the separate hourly forecast producer.

## Verification

Serve the tools repository root over localhost, then run these from the repository root with Chrome and playwright-core available.

```sh
node --test harbormaster-forecast/tests/*.test.mjs
node scripts/check-tool.cjs http://127.0.0.1:8186/ harbormaster-forecast
node harbormaster-forecast/tests/browser.cjs http://127.0.0.1:8186/
node harbormaster-forecast/tests/refresh.cjs http://127.0.0.1:8186/ /path/to/baseline /path/to/newer
```

For the refresh check, use two forecast directories containing index.json and runs/. The newer one must include unexpired GFS wind, GFS pressure and GFS-Wave cycles with a different GFS run time. The test advances Chrome's clock twice, first serving the newer runs and then simulating an outage.
