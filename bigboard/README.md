# Bigboard

[Open the live dashboard](https://town-of-provincetown.github.io/tools/bigboard/) to follow public Town of Provincetown work from an issue or PR to development, staging and production. The page runs entirely in your browser. It needs no sign-in, token, installed dependencies or local script.

## Follow a change

- Choose a repository to see the check, branch tips, publication evidence, last check time and links to GitHub Actions. Select its issue or PR count to see open work.
- Search for a GitHub URL, `pierkeeper#222`, `#817`, a title, a branch or a commit prefix. The initial list groups linked changes under their issue. The most recent link supplies the row's stage results.
- Open an issue and choose a PR or commit to inspect its own timeline. Copy the page address to share that view. Use the filters to find failed deployments, missing links or merges without production evidence.
- A merged PR follows its merge commit. Other PRs follow their current head. Issue links come from PR titles, closing keywords and explicit references such as `Refs #123` in PRs and commits. Other mentions are listed separately. GitHub sidebar links without a text reference can be absent.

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

## Automatic refresh

While the page is visible, Bigboard checks GitHub Search every two minutes for issue and PR changes. It checks the repository inventory and pushes every six minutes, revisits active releases each cycle and rotates through quieter repositories as requests permit. It reconciles the full work list daily. **Refresh** checks all repositories immediately. A hidden tab resumes when visible.

The page reads public GitHub REST endpoints and MacMillan's published revision files. It stores the last successful results in local browser storage when available. Public GitHub limits are shared by network address and search indexing can lag. The page shows delays, retains cached evidence and retries automatically. Search can continue when other GitHub requests are limited.

## Maintenance

The existing Pages publisher includes `bigboard/index.html` and `bigboard/assets/` from the corresponding branch for each environment. It excludes tests and this README. Updating live data does not trigger a Pages build or any repository writes.

Run `node --test bigboard/tests/*.test.cjs` from the repository root with Node 22 or newer to check evidence mapping, public API pagination, refresh and failure recovery using local fixtures.
