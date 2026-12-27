# tools

Small static web tools for the Provincetown Harbormaster office. GitHub Pages publishes the production site at the root and previews under `/development/` and `/staging/`.

- [Harbormaster Forecast](harbormaster-forecast/) simulates wind and water levels in Provincetown Harbor. The previous `wind-and-tide/` address redirects here.
- `water-level/` Provincetown Harbor water level and surge forecast (NOAA NWPS gauge PVHM3) in Eastern Time. Static page; the browser fetches live data from `api.water.noaa.gov` and refreshes every 10 minutes. No build step, no server. A faint line shows the newest forecast issued at least 24 hours before each observed reading, read from the Data Catalog forecast archive (`water-level/past-forecasts.mjs`). If the archive is down, the rest of the page still works. The page opens on **Now**. **Every forecast run** uses the same chart, navigator and zoom (`water-level/runs-view.mjs`). It shows each stored forecast run since June 2017 beside the USGS pier gauge, with each run's miss at the chosen high tide. A line is pale where it looked 3 days ahead and dark where it looked a few hours ahead. A link that ends in `#runs` opens this view. It reads the Data Catalog observation service (`water-level/forecast-runs.mjs`). The same service supplies the **Provincetown-tuned forecast (beta)** line, which shows only when it was worked out from the forecast now on the page. The method is in the Data Catalog's `docs/observations/water-forecast.md`.

## Landing page

When the selected Alpha revision contains `public-code/landing-page`, Pages serves the same Public Code document at the environment root and at `public-code/`. The publisher adjusts asset paths for the root. Edit the page once in `public-code/index.html`. The original Harbor Tools portal stays in the repository’s `index.html` and is published unchanged at `harbor-tools.html` beside its catalog pin. Older releases retain the old root.

## Alpha promotion

Push Bid Manager, Lex Lean, [Bigboard](bigboard/) and [Public Code](public-code/) changes to `development`. The build packages each source tree once.
The production workflow publishes development, staging and production in sequence.
Before advancing, it checks each tool’s `revision.txt` against its Git directory ID and compares the Bigboard and Public Code files byte for byte.
Only `bid-manager/`, `lex-lean/`, `bigboard/` and `public-code/` advance. The publisher records those directories on each target branch.
One development push starts the entire sequence. Stop if a check fails and inspect the run before retrying.
Harbormaster Forecast and the Wind and Tide redirect are Beta. Water Level is GA.
The portal and those tools retain their target branch versions. Changes to classifications require human approval.
Run `scripts/test-alpha.sh` to check a mixed change. Run **Build Alpha tools** on development to retry. A matching hold triggers [forward recovery](ROLLBACK.md) without publishing again.

## Configuration

- GitHub Actions stores `WINDY_MAP_KEY` in the repository secrets.
- During deployment, `.github/workflows/pages.yml` generates `config.js` and exposes `window.PTOWN_TOOLS_CONFIG.windyMapKey`.
- A tool page loads the config with `<script src="../config.js"></script>` (or `<script src="./config.js"></script>` at the repository root).
- For local work, copy `config.example.js` to `config.js`. Git ignores `config.js`.
- See [docs/windy-and-secrets.md](docs/windy-and-secrets.md) for Windy API options, secret rules, and how to add new keys.


## Forecast (Beta) and Water Level (GA)

Push to development. The development checks run for Forecast, its legacy redirect and Water Level. Their Pages preview is published together after both pass. The two releases advance independently from there. Run the following from the repository root with a signed-in GitHub CLI, waiting for the staging run to pass before starting production.

```sh
bash scripts/promote-tool.sh harbormaster-forecast staging
bash scripts/promote-tool.sh harbormaster-forecast production

bash scripts/promote-tool.sh water-level staging
bash scripts/promote-tool.sh water-level production
```

The command builds a PR with just the selected paths from the source branch and starts **Release protected tools** on production. It uses your GitHub identity for PR creation. GitHub Actions validates the exact PR tree and source revision, checks the source site in Chrome, publishes the selected paths and verifies the destination before merging. Staging and production require different release checks. A changed source or target invalidates a pending promotion. Close stale PRs and run the command again.

Only Water Level production waits for **water-level-production** review. Inspect the PR, candidate SHA, staging checks and [recovery instructions](ROLLBACK.md) before approving. A rejected review leaves production untouched. An unavailable NOAA feed stops Water Level promotion. Use a fresh run after service returns.

The publisher serializes writes with Alpha. The alpha-development and checked-development tags identify the last published development sources. Do not use them as permanent version tags. For a fresh development run, dispatch **Release protected tools** on production with both and development. Run bash scripts/test-tool-release.sh for the mixed-PR and recovery tests.

## Branch enforcement

Follow the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md). Staging and production require a pull request and the matching Tools verified check. The [Town controller](https://github.com/Town-of-Provincetown/.github/tree/production/release) lets the Tools release app advance the four Alpha directories after checking the pending commit, target and verification result. Run `bash scripts/test-alpha-check.sh` against a disposable remote. Verify the live deployment separately.

Bid Manager, Lex Lean, Bigboard and Public Code are Alpha experiments. Public Code is a static pilot directory. Each linked service remains available independently. Bigboard is a read-only tracker and GitHub remains available if the dashboard fails. Forecast and its Wind and Tide redirect are Beta because the operator can validate the scoped change on staging. Water Level is GA because operational decisions depend on its readings. Only a human changes those levels. Maintenance must preserve the shared Pages lock and the production check. Never mix publisher edits into a tool promotion.

Branch from current production under maintenance/ for release scripts, workflows or release documentation. Open a PR to production. The maintenance workflow rejects application changes, runs the isolation and recovery drills and requires tools-release-maintenance review for the tested commit. Rebase after any production change. Wait for pending tool releases to finish before merging. Application promotions use their own workflows.
