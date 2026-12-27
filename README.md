# tools

Small static web tools for the Provincetown Harbormaster office. GitHub Pages publishes the production site at the root and previews under `/development/` and `/staging/`.

- `weather-station/` shows live wind, weather and history from the Harbormaster Office station, read from the Town Data Catalog. Static page. No build step, no server.
- `agents/` shows people how to connect an AI assistant to the Town Data Catalog, and gives agents the instructions to use it. Static page. No build step, no server.
- `water-level/` Provincetown Harbor water level and surge forecast (NOAA NWPS gauge PVHM3) in Eastern Time. Static page; the browser fetches live data from `api.water.noaa.gov` and refreshes every 10 minutes. No build step, no server.

## Retired tools

Harbormaster Forecast was retired on December 27, 2026. `harbormaster-forecast/` and `wind-and-tide/` hold notices that link to Weather Station and Water Level. All three environments show the production notices. Follow [Retiring a tool](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md#retiring-a-tool) for the next one.

## Landing page

When the selected Alpha revision contains `public-code/landing-page`, Pages serves the same Public Code document at the environment root and at `public-code/`. The publisher adjusts asset paths for the root. Edit the page once in `public-code/index.html`. The original Harbor Tools portal stays in the repository’s `index.html` and is published unchanged at `harbor-tools.html` beside its catalog pin. Older releases retain the old root.

## Alpha promotion

For Bid Manager, Lex Lean, Bigboard, Public Code, Weather Station, Agents and the notices for retired tools, start an `alpha/<topic>` branch at current production. Push it and open a production PR. Require **Tools verified production**. Rebase on production if the target moves. Check the live **Direct Alpha** publication after merging.

Only regular files under `bid-manager/`, `lex-lean/`, `bigboard/`, `public-code/`, `harbormaster-forecast/`, `wind-and-tide/`, `weather-station/` and `agents/` qualify. Split mixed changes. The publisher preserves the checked previews and protected tool versions. It verifies the previous and new tool revisions and protected entry points, and holds failed releases for review. Use a checked PR for code recovery after reconciling any hold. Run `bash scripts/test-direct-scope.sh` to test path isolation.

## Release notes

Put one line per affected tool in the body of each production PR. WoodBlock publishes it under Recent updates within about an hour of a verified release. Use the tool ID from [tools.json](https://github.com/Town-of-Provincetown/woodblock/blob/production/tools.json). The Water Level promotion command requires the line.

```text
Release note (weather-station): Compare wind forecasts in one chart.
No public impact: Only test coverage changed.
```

## Configuration

- GitHub Actions stores `WINDY_MAP_KEY` in the repository secrets.
- During deployment, `.github/workflows/pages.yml` generates `config.js` and exposes `window.PTOWN_TOOLS_CONFIG.windyMapKey`.
- A tool page loads the config with `<script src="../config.js"></script>` (or `<script src="./config.js"></script>` at the repository root).
- For local work, copy `config.example.js` to `config.js`. Git ignores `config.js`.
- See [docs/windy-and-secrets.md](docs/windy-and-secrets.md) for Windy API options, secret rules, and how to add new keys.


## Water Level (GA)

Push to development. The development checks run for Water Level. Promote it through staging. Run the following from the repository root with a signed-in GitHub CLI, waiting for the staging run to pass before starting production.

```sh
bash scripts/promote-tool.sh water-level staging
bash scripts/promote-tool.sh water-level production \
  'Release note (water-level): Compare observed water levels with the forecast made a day earlier.'
```

The command builds a PR with just the selected paths from the source branch and starts **Release protected tools** on production. It uses your GitHub identity for PR creation. GitHub Actions validates the exact PR tree and source revision, checks the source site in Chrome, publishes the selected paths and verifies the destination before merging. Staging and production require different release checks. A changed source or target invalidates a pending promotion. Close stale PRs and run the command again.

Only Water Level production waits for **water-level-production** review. Inspect the PR, candidate SHA, staging checks and [recovery instructions](ROLLBACK.md) before approving. A rejected review leaves production untouched. An unavailable NOAA feed stops Water Level promotion. Use a fresh run after service returns.

The publisher serializes writes with Alpha. The alpha-development and checked-development tags identify the last published development sources. Do not use them as permanent version tags. For a fresh development run, dispatch **Release protected tools** on production with both and development. Run bash scripts/test-tool-release.sh for the mixed-PR and recovery tests.

## Branch enforcement

Follow the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md). Staging and production require a pull request and the matching Tools verified check. The [Town controller](https://github.com/Town-of-Provincetown/.github/tree/production/release) lets the Tools release app advance the original Alpha directories after checking the pending commit, target and verification result. Run `bash scripts/test-alpha-check.sh` against a disposable remote. Verify the live deployment separately.

Bid Manager, Lex Lean and Public Code are Alpha experiments. Public Code is a static pilot directory. Each linked service remains available independently. BigBoard is a page in WoodBlock. `bigboard/` holds the script and sync job that supply it, and the notice at its old address. The notices for retired tools use checked direct Alpha PRs. Water Level is GA because operational decisions depend on its readings. Only a human changes those levels. Maintenance must preserve the shared Pages lock and the production check. Never mix publisher edits into a tool promotion.

Branch from current production under maintenance/ for release scripts, workflows or release documentation. Open a PR to production. The maintenance workflow rejects application changes, runs the isolation and recovery drills and requires tools-release-maintenance review for the tested commit. Rebase after any production change. Wait for pending tool releases to finish before merging. Application promotions use their own workflows.
