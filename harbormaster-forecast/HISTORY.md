# Playback prototype for #49

This local timeline targets the offline fixture from [Catalog #255](https://github.com/Town-of-Provincetown/data-catalog/pull/255). Neither Forecast nor WoodBlock loads it. No public archive is available.

The UTC date selects a half-open day. The valid-time menu lists retained instants in Eastern time including EDT or EST. Select an original GFS issuance separately. Each frame reads only the selected forecast and exact-time observation and checks their raw bytes against the pinned index. Missing times stay empty. Changing selections and returning to live cancel pending reads. The component emits a live event for its host to resume checked guidance.

The fixture reader requires a supplied transport and always marks frames as fixtures. The operational reader also requires an injected transport and rejects synthetic records. An expected index digest must match exactly. Before enabling production, align allowed source IDs, quality rules and metadata with the approved archive. Add immutable revision lookup for saved history links. Never use the scalar wind fixture as a map grid.

## Local checks

Run from this folder with the sibling Catalog #250 worktree. Browser tests use Chrome with Playwright Core and intercept all requests locally.

    archive=../../data-catalog-250/tests/forecast/fixtures/history/v1
    node --test tests/*.test.mjs
    node tests/history-contract.mjs "$archive"
    node tests/history-browser.cjs "$archive"

Remaining work requires approved retention and actual issued grid data, including extent and coverage. Suspend live polling and hide current readings while in History. Connect the map and station inspector to one frame. Resume the verified live provider on exit. Register History and pinned links in both contexts only after the integrated journey passes.
