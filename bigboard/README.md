# Bigboard

[Open the live dashboard](https://town-of-provincetown.github.io/tools/bigboard/) to follow public Town of Provincetown work from an issue or PR to development, staging and production. It needs no sign-in, token, installed dependencies or local script.

## Follow a change

- Choose a repository to see the check, branch tips, publication evidence, last check time and links to GitHub Actions. Select its issue or PR count to see open work.
- Search for a GitHub URL, `pierkeeper#222`, `#817`, a title, a branch or a commit prefix. The initial list groups linked changes under their issue. The most recent link supplies the row's stage results.
- Open an issue and choose a PR or commit to inspect its own timeline. Copy the page address to share that view. Use the filters to find failed deployments, missing links or merges without production evidence.
- A merged PR follows its merge commit. Other PRs follow their current head. Issue links come from PR titles, closing keywords and explicit references such as `Refs #123` in PRs and commits. Other mentions are listed separately. GitHub sidebar links without a text reference can be absent.
- Expand **Activity** for recent events and their timestamps. **Live activity** means this tab has a connection to the Railway receiver and that instance has received a signed GitHub delivery. When deliveries are unavailable the list shows recent workflow runs. The checked time above the board shows the latest complete data read.

## Compare projects in Tools

Select **6 projects** beside **tools** to expand the project list. Choose a row to inspect its checks, promotion PRs, published files and open work. Copy the page address to share the project. The repository totals count each issue and PR once. A project shows open work with a matching title prefix such as `Harbormaster Forecast:` or `[Bigboard]`, an exact project label or a matching branch path segment.

| Project | Release evidence | Files compared with each branch |
| --- | --- | --- |
| Bid Manager and Lex Lean · Alpha | Shared build and promotion jobs | Each project’s own `revision.txt` against its directory ID |
| Harbormaster Forecast · Alpha | Direct Alpha production checks and publish job for the exact production revision | Forecast and Wind and Tide redirect entry pages |
| Water Level · GA | Protected development tests, promotion PRs and production approval | Water Level entry page |
| Bigboard · Alpha | Shared build and promotion jobs with Bid Manager and Lex Lean | Directory ID in `revision.txt`, entry page, scripts and stylesheet |
| Harbor Tools portal | Published from each branch | Entry page and catalog pin |

[Town release policy #5](https://github.com/Town-of-Provincetown/.github/pull/5) covers Forecast and its redirect. The [Direct Alpha workflow](../.github/workflows/pages.yml) preserves existing development and staging previews. Those environments show N/A for the current Forecast release. A branch build, a merge alone or an older promotion cannot verify publication. The production push must pass both the build and publish jobs. Scheduled sync also compares both published entry pages with the production revision.

**Healthy** means all applicable results passed. A failure takes priority over running, differing, skipped or unverified results, in that order. **Differs** can mean publication is still catching up. An HTTP 404 for an expected file is a failure. An unavailable comparison is unverified. **N/A** excludes an inapplicable check or environment from the comparison.

The scheduled sync compares public Pages files with the exact Git trees for the three branch tips. No extra browser requests are required. Until the first snapshot with comparisons arrives, the five managed tools use their workflow records alone. A newer branch or release invalidates the corresponding file comparison until the next sync. Open work, service uptime and the freshness of external feeds do not determine release health.

## How Bigboard identifies a release

| Repository | Evidence |
| --- | --- |
| pierkeeper | Railway deployment statuses per environment and the development health check |
| macmillan | Pages promotion jobs and the revision served by each environment |
| design-system | Workshop tests and the individual Pages verification steps |
| tools | Alpha jobs and successful tool-specific promotion runs matched to the corresponding PRs and source revisions |
| lex | Reader tests and the three Railway deployment jobs, with the Pages reader shown separately |
| data-catalog | Development and staging preview artifacts and the production Pages workflow |

**Deployed** means the exact commit has a successful publication record. **Included** means the commit is an ancestor of a verified revision. Later changes can revert its effects. **By tool** applies only to the selected paths. **Preview** identifies a bundle. **Branch only** confirms commit ancestry without a matching publication record. A dash means there is insufficient evidence.

Bigboard discovers public repositories in the organization. Newly discovered repositories show their branch history until their workflows are mapped in `assets/github.js`. The board considers the 40 most recent Actions runs per repository, selected jobs, additional catalog preview runs and recent deployment records. It fills in older commit history as the request allowance permits. Environment results can refer to different commits. They describe deployment attempts and history. Service uptime requires a separate check.

## Automatic refresh and recovery

The [Sync Bigboard workflow](https://github.com/Town-of-Provincetown/tools/actions/workflows/bigboard-sync.yml) runs on the production branch every ten minutes, even when no browser is open. GitHub can delay scheduled starts. The job reconciles public issues, PRs and release records, including the tool workflows that might otherwise be crowded out by sync runs. It uses the job token, omits raw issue bodies and PR descriptions, and never writes credentials to the snapshot.

Each successful change updates `snapshot.json` on the separate [bigboard-cache branch](https://github.com/Town-of-Provincetown/tools/tree/bigboard-cache). If nothing changes the workflow reconfirms the snapshot hourly. A failed read leaves the previous file intact. Check the workflow run log for errors and use **Run workflow** on production to retry. Cache publication never triggers a Pages deployment.

The browser reads the shared snapshot and applies new signed events in memory. While visible it also checks GitHub Search every two minutes, checks the repository inventory and pushes every six minutes and revisits active releases. Bursts of events trigger a grouped check of the affected repositories. **Refresh** checks all repositories immediately. Hidden tabs reconnect when visible.

Public API limits are shared by network address. The browser saves successful reads locally, indicates delays and retries. If the snapshot is unavailable the browser reads the public GitHub API directly. The last shared cache time appears in **Activity**. GitHub search indexing and the raw file CDN can lag.

## Webhook receiver

The `bigboard` Railway service runs `bigboard/receiver/Dockerfile` with one always-on replica. Deploy that directory as the service root. Keep `BIGBOARD_WEBHOOK_SECRET` in Railway variables and the organization hook only. A changed secret needs to match on both sides. The service does not need a GitHub access token.

Configure an organization webhook with the service HTTPS URL and path `/github`, JSON content, SSL verification enabled, and **Issues**, **Pull requests**, **Pull request reviews**, **Pushes**, **Workflow runs**, **Workflow jobs** and **Deployment statuses**. GitHub's signed ping should return HTTP 202. The `/health` endpoint shows the time of the most recent accepted delivery on this instance. If it is empty after a restart, redeliver the ping or wait for a supported event.

The receiver verifies the HMAC of the exact request bytes, filters out private repositories and unrelated organizations, drops duplicate deliveries, and streams only selected public fields through `/events`. It retains up to 40 summaries in memory for reconnects. The scheduled reconciliation covers restarts and missed deliveries. If the Railway domain changes, update the organization hook, `streamUrl` in `assets/board.js` and the connection policy in `index.html`.

## Maintenance

Push dashboard changes to `development`. The Tools Alpha workflow checks Bigboard and publishes the same entry page, assets and revision marker to development, staging and production in order. It verifies each site before advancing. Pages excludes the receiver, sync command, tests and this README. The Railway receiver has its own deployment.

To trace a protected branch update, open **Promote Alpha** and follow the controller link in the verification step. The Tools release app checks the pending commit against the approved Alpha directories and the matching staging or production check.

If a check links back to itself, look up its `external_id` in the GitHub Checks API. The first part is the publisher run ID and the second is the previous branch commit. A successful check alone does not prove that the branch advanced.

Run `node --test bigboard/tests/*.test.cjs` from the repository root with Node 22 or newer to check evidence mapping, public API pagination, refresh and failure recovery using local fixtures.
