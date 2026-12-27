# Working on Town Tools

Before choosing a branch or editing, read the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md) on `production`. State the standard revision, applicable level and release route. Recheck before pushing or merging. Stop the release if the standard is unavailable or conflicts with local instructions.

Use the [Tools release instructions](README.md) and [recovery procedure](ROLLBACK.md). For the seven Alpha tools, including Agents, Weather Station and Harbormaster Forecast with its Wind and Tide redirect, branch from production under `alpha/`, push to that branch and open a production PR. Require Tools verified production. Verify Direct Alpha after merge. Never send application changes to staging or production in a maintenance PR. Keep other tools at their approved revisions.
