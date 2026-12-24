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

## Agency records

Open **Agency records** in History for March 1, 2025 through December 23, 2026 UTC.
Choose a month and then a record day. The selected date is UTC. An early
UTC sample may display on the previous evening in Eastern time.
The separate date selector includes days without any published forecast edition.
Pick a series to filter the list of times, then read exact samples for all stations
at the selected Eastern instant. The USGS pier gauge switched from 15-minute to six-minute
reports in October 2026. Use the series selector to see its exact timestamps. The pier gauge has no samples on March 15–16, 2025 or January 26–28, 2026. A missing sample remains a gap. Use the datum printed with each
reading. Tide predictions and forecast steps are separate from observations.

In this archive KPVC wind starts on December 17, 2026 at 02:56 UTC. A series with no usable
readings that day is disabled. PVHM3 observations start November 24, 2026
at 03:42 UTC and have gaps on December 17.
The agency response provided no PVHM3 forecast steps before December 21, 2026.

Sources were retrieved later and may include agency revisions. This record cannot
show what was published or known at an earlier time. The dialog does not change
the historical map, edition, valid time or pinned link. Close it to resume playback.

The [Catalog backfill](https://github.com/Town-of-Provincetown/data-catalog/pull/267)
has a distinct SHA-256 index pinned in archive.mjs. Only verified daily bytes from
that index are used. New dates require a reviewed pin update. Test via
`node tests/agency-browser.cjs http://127.0.0.1:18949/ /path/to/approved-objects`,
where each file is named by its digest. Omit the directory for live archive reads.
