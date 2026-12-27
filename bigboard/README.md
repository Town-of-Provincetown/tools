# Bigboard

[Open the live dashboard](https://town-of-provincetown.github.io/tools/bigboard/) to follow public Town of Provincetown work from an issue or PR to development, staging and production. It needs no sign-in, token, installed dependencies or local script.

## Follow a change

- Choose a repository to see the check, branch tips, publication evidence, last check time and links to GitHub Actions. Select its issue or PR count to see open work.
- Search for a GitHub URL, `pierkeeper#222`, `#817`, a title, a branch or a commit prefix. The initial list groups linked changes under their issue. The most recent link supplies the row's stage results.
- Open an issue and choose a PR or commit to inspect its own timeline. Copy the page address to share that view. Use the filters to find failed deployments, missing links or merges without production evidence.
- A merged PR follows its merge commit. Other PRs follow their current head. Issue links come from PR titles, closing keywords and explicit references such as `Refs #123` in PRs and commits. Other mentions are listed separately. GitHub sidebar links without a text reference can be absent.
- Expand **Activity** for recent events and their timestamps. **Live activity** means this tab has a connection to the Railway receiver and that instance has received a signed GitHub delivery. When deliveries are unavailable the list shows recent workflow runs. The checked time above the board shows the latest complete data read.

## Compare projects in Tools

Select **8 projects** beside **tools** to expand the project list. Choose a row to inspect its checks, promotion PRs, published files and open work. Copy the page address to share the project. The repository totals count each issue and PR once. A project shows open work with a matching title prefix such as `Harbormaster Forecast:` or `[Bigboard]`, an exact project label or a matching branch path segment.

| Project | Release evidence | Files compared with production |
| --- | --- | --- |
| Bid Manager, Lex Lean and Public Code · Alpha | Direct Alpha checks and publish job | Each project's own `revision.txt` against its directory ID |
| Harbormaster Forecast · Alpha | Direct Alpha checks and publish job | Forecast and Wind and Tide redirect entry pages |
| Weather Station and Agents · Alpha | Direct Alpha checks and publish job | Entry page and main script |
| Bigboard · Alpha | Direct Alpha checks and publish job | Directory ID in `revision.txt`, entry page, scripts and stylesheet |
| Water Level · GA | Protected development tests, promotion PRs and production approval | Water Level entry page, on all three branches |

The [Direct Alpha workflow](../.github/workflows/pages.yml) runs for every production change to an Alpha tool, and its publish job checks the live site. Bigboard uses the newest production run that is in the history of the branch. A later Water Level promotion or maintenance change does not remove that proof. Development and staging show N/A for Alpha tools. A branch build or a merge alone cannot verify publication.

**Healthy** means all applicable results passed. A failure takes priority over running, differing, skipped or unverified results, in that order. **Differs** can mean publication is still catching up. An HTTP 404 for an expected file is a failure. An unavailable comparison is unverified. **N/A** excludes an inapplicable check or environment from the comparison.

The scheduled sync compares public Pages files with the exact Git trees for the three branch tips. No extra browser requests are required. A newer branch or release invalidates the corresponding file comparison. Until the next sync, each tool uses its release job alone, because that job checks the live files. Open work, service uptime and the freshness of external feeds do not determine release health.

## How Bigboard identifies a release

| Repository | Evidence |
| --- | --- |
| pierkeeper | Railway deployment statuses per environment and the development health check. When Railway skips a commit, the changed files must all be documentation or workflows |
| macmillan | The revision served by each environment |
| design-system | Workshop checks and the production publish job. Development and staging keep their earlier Pages verification steps |
| woodblock | Checks on the merged pull request and the production publish job |
| .github | Procedure checks. It has nothing to publish, so its environments show N/A |
| tools | The Direct Alpha publish job, and successful Water Level promotion runs matched to the corresponding PRs and source revisions |
| lex | Checks and the Railway deployment jobs, with the Pages reader shown separately |
| data-catalog | Development and staging preview artifacts and the production Pages workflow |

**Deployed** means the exact commit has a successful publication record. **Included** means the commit is an ancestor of a verified revision. Later changes can revert its effects. **By tool** applies only to the selected paths. **Preview** identifies a bundle. **Branch only** confirms commit ancestry without a matching publication record. A dash means there is insufficient evidence.

Bigboard discovers public repositories in the organization. The board first shows the finished public tools listed in `shown` in `assets/github.js`. **Show more repositories** below the list adds the rest, including new repositories and the old Harbor Tools portal. Search covers every public repository, and the failed step count includes them. To add a new tool to the first view, map its workflow and add its name to `shown`. Until its workflow is mapped, a repository shows its branch history. Hiding a row does not change who can see the repository on GitHub. The board considers the 40 most recent Actions runs per repository, selected jobs, additional catalog preview runs and recent deployment records. It fills in older commit history as the request allowance permits. Environment results can refer to different commits. They describe deployment attempts and history. Service uptime requires a separate check.

## Automatic refresh and recovery

The [Sync Bigboard workflow](https://github.com/Town-of-Provincetown/tools/actions/workflows/bigboard-sync.yml) runs on the production branch on a schedule and after each Tools release, even when no browser is open. The schedule asks for a run every ten minutes. GitHub often starts these runs hours apart. The job reconciles public issues, PRs and release records, including the tool workflows that might otherwise be crowded out by sync runs. It uses the job token, omits raw issue bodies and PR descriptions, and never writes credentials to the snapshot.

Each successful change updates `snapshot.json` on the separate [bigboard-cache branch](https://github.com/Town-of-Provincetown/tools/tree/bigboard-cache). If nothing changes the workflow reconfirms the snapshot hourly. A failed read leaves the previous file intact. Check the workflow run log for errors and use **Run workflow** on production to retry. Cache publication never triggers a Pages deployment.

The browser reads the shared snapshot and applies new signed events in memory. While visible it also checks GitHub Search every two minutes, checks the repository inventory and pushes every six minutes and revisits active releases. Bursts of events trigger a grouped check of the affected repositories. **Refresh** checks all repositories immediately. Hidden tabs reconnect when visible.

Public API limits are shared by network address. The browser saves successful reads locally, indicates delays and retries. If the snapshot is unavailable the browser reads the public GitHub API directly. The last shared cache time appears in **Activity**. GitHub search indexing and the raw file CDN can lag.

## Webhook receiver

The `bigboard` Railway service runs `bigboard/receiver/Dockerfile` with one always-on replica. Deploy that directory as the service root. Keep `BIGBOARD_WEBHOOK_SECRET` in Railway variables and the organization hook only. A changed secret needs to match on both sides. The service does not need a GitHub access token.

Configure an organization webhook with the service HTTPS URL and path `/github`, JSON content, SSL verification enabled, and **Issues**, **Pull requests**, **Pull request reviews**, **Pushes**, **Workflow runs**, **Workflow jobs** and **Deployment statuses**. GitHub's signed ping should return HTTP 202. The `/health` endpoint shows the time of the most recent accepted delivery on this instance. If it is empty after a restart, redeliver the ping or wait for a supported event.

The receiver verifies the HMAC of the exact request bytes, filters out private repositories and unrelated organizations, drops duplicate deliveries, and streams only selected public fields through `/events`. It retains up to 40 summaries in memory for reconnects. The scheduled reconciliation covers restarts and missed deliveries. If the Railway domain changes, update the organization hook, `streamUrl` in `assets/board.js` and the connection policy in `index.html`.

## Maintenance

Start an `alpha/<topic>` branch from production and open a production PR. After the merge, Direct Alpha checks Bigboard and publishes the entry page, assets and revision marker to production. Pages excludes the receiver, sync command, tests and this README. The Railway receiver has its own deployment.

Run `node --test bigboard/tests/*.test.cjs` from the repository root with Node 22 or newer to check evidence mapping, public API pagination, refresh and failure recovery using local fixtures.
