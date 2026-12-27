# BigBoard data

BigBoard is a page in WoodBlock: [open BigBoard](https://town-of-provincetown.github.io/woodblock/#/bigboard). The page is in the [WoodBlock repository](https://github.com/Town-of-Provincetown/woodblock) in `site/bigboard.js`. This folder supplies its data and holds the notice at the old address.

| File | Use |
| --- | --- |
| `index.html` | A static notice. The standalone page was retired on December 27, 2026 |
| `assets/github.js` | Reads GitHub's public records and works out each status. WoodBlock loads it from `/tools/bigboard/assets/github.js`. Do not move or delete it |
| `sync.cjs` | Writes the shared snapshot in the scheduled job |

The last version with the standalone page and its Railway receiver is commit [`0eb12d2`](https://github.com/Town-of-Provincetown/tools/tree/0eb12d2486505c392d852c6213b782873995d533/bigboard). To bring them back, restore the files from that commit.

## Which rows the page shows

The page first shows the finished public tools listed in `shown` in `assets/github.js`. To add a repository, map its workflow and add its name there. To add a tool from this repository, add it to `projects` with the files to compare. Hiding a row does not change who can see the repository on GitHub.

## How a release is identified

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

Direct Alpha tools share one check and one publish job. The scheduled sync also compares each tool's public files with the exact Git tree. A newer release makes that comparison out of date until the next sync. Until then, the release job is the evidence, because it checks the live files.

A failure takes priority over running, differing, skipped or unverified results, in that order. A missing file is a failure. A file that cannot be read is unverified. A merge alone cannot verify a publication. Service uptime and the freshness of external feeds are not part of a status.

## Automatic sync

The [Sync Bigboard workflow](https://github.com/Town-of-Provincetown/tools/actions/workflows/bigboard-sync.yml) runs on the production branch on a schedule and after each Tools release. The schedule asks for a run every ten minutes. GitHub often starts these runs hours apart. The job uses the job token, omits raw issue bodies and PR descriptions, and never writes credentials to the snapshot.

Each change updates `snapshot.json` on the separate [bigboard-cache branch](https://github.com/Town-of-Provincetown/tools/tree/bigboard-cache). If nothing changes, the workflow confirms the snapshot again each hour. A failed read leaves the previous file in place. Read the run log for errors and use **Run workflow** on production to retry. The page also reads the public GitHub API, which limits requests for each network address.

## Maintenance

Start an `alpha/<topic>` branch from production and open a production PR. After the merge, Direct Alpha publishes the notice, `assets/` and a revision marker.

Run `node --test bigboard/tests/*.test.cjs` from the repository root with Node 22 or newer.
