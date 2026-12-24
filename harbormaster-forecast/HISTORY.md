# Forecast history (#49)

The History destination uses a separate clock, no live refresh and no simulated data.
Select a UTC capture day, a published edition (Eastern time), a retained valid time
and the atmospheric and wave models. Capture time is the release completion time.
Before the first publication of a UTC day the initial view checks the previous day.
Explicit date selections and pinned links never fall back. Use Show times with
to step through the selected wind or wave model or actual observation times.
The filter narrows the time picker only. The pin retains the chosen time.
Check issuance for each model in the inspector, since one publication may contain
several cycles. An available edition can have no station samples. A prediction
is separate from an observed measurement. Historical coverage does not establish
what a user saw on a given screen.

The selected historical edition is read from the public, read-only archive named
in `archive.mjs`. The approved origin supplies the list of captures. The browser
checks the chosen edition digest and exact byte count and digest of each fetched
object before use. The spatial validator runs against the original publication
clock, preserving the live map's expiration checks. Only exact valid steps at
or after issuance are displayed. The time picker names retained series, and a
given model can still have missing cells or no coverage for the selected point.
Observations are shown for the exact valid instant only, including the retrieval
time, vertical reference, reported quality and any stale-at-capture flag.
A station fetched after publication is identified by its retrieval timestamp.
The map uses today's basemap and overlays and cannot certify past ground conditions.

**Pinned link** opens a standalone historical view for the edition digest, valid
time and model selections, even when launched inside WoodBlock. It requires the
capture to remain listed and readable. It omits a person's sample location, name
and saved map settings. WoodBlock's History route opens the UTC day, with links
to individual frames handled by Forecast. Returning to Live Map restarts the
verified current forecast and station feeds.

## Verification

Serve adjacent Tools, WoodBlock and Design System trees under `/tools/`,
`/woodblock/` and `/design-system/` on a single loopback origin. Use Playwright
Core with Chrome. The browser check intercepts HTTPS and supplies deterministic
spatial and station examples. The last command below reads the public archive.
Choose an actual capture day with GFS coverage.

    node --test tests/*.test.mjs
    node tests/archive-browser.cjs http://127.0.0.1:18949/
    node tests/archive-contract.mjs 2026-12-24

The earlier scalar pilot for Catalog #255 stays offline. Its synthetic-only
panel and six fixture objects are never loaded into the historical map.

    archive=../../data-catalog-250/tests/forecast/fixtures/history/v1
    node tests/history-contract.mjs "$archive"
    node tests/history-browser.cjs "$archive"
