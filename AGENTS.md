# Working on Town Tools

Before choosing a branch or editing, read the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md) on `production`. State the standard revision, applicable level and release route. Recheck before pushing or merging. Stop the release if the standard is unavailable or conflicts with local instructions.

Use the [Tools release instructions](README.md) and [recovery procedure](ROLLBACK.md). For Alpha applications, including Bigboard, push to `development` and watch **Build Alpha tools** and **Promote Alpha** verify all three sites. Never send application changes to staging or production in a maintenance PR. Keep other tools at their approved revisions.
