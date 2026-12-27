# Pages recovery

Each deployment publishes all environments. Immediately before production the workflow checks the live production revision and HTTP response in this run's staging publication. The exact pages-staging archive is the recovery copy. It has no server-side database. Only the matching failed publication may be replaced. A previous publication still live is checked in place. Unknown markers or unexpected branch changes stop recovery.

The production hold blocks competing publications. For an interrupted Alpha release, run **Build Alpha tools** on the unchanged development commit. If the held release is still live, the publisher checks the failed run, latest deployment, staging, production and protected files. It completes the missing branch update through the normal controller and clears only the matching hold. No Pages deployment runs during forward recovery. The failed run stays failed.

If the prior site was restored, verify it, review the incident and reconcile any recovery commit before clearing the matching hold. If evidence conflicts, leave the hold in place. Never rerun an isolated production job.

The prior production copy must pass the Alpha revision checks and file comparisons for Bigboard and Public Code when present in the prior revision before publication and after a restore. For revisions with `public-code/landing-page`, verify the rendered root and original Harbor Tools portal. Earlier releases verify the original root directly. Run `bash scripts/test-pages-recovery.sh` for simulated failures against a disposable Git remote.

## Forecast and its legacy redirect

Direct Alpha preserves the previous production Forecast tree and redirect in the prior Pages package. Verify both entry points and the application modules against that archive on recovery. Resolve a production hold before another release. Use a scoped Alpha PR from current production to revert a released change.

## Weather Station

Direct Alpha keeps the previous production Weather Station in the prior Pages package and compares its page and data module on recovery. The archive before its first release does not contain the page. The page reads the Town Data Catalog and writes nothing.

## Agents

Direct Alpha keeps the previous production Agents page in the prior Pages package and compares its files on recovery. The archive before its first release does not contain the page. The page is static and writes nothing. The Data Catalog server it describes is released separately.

## Water Level

The approved job rechecks the live files and browser journey after an interrupted publication. If the merge response is lost, it confirms the same PR, parents, tree, live site and hold without repeating the merge. Both tools are static sites. Neither writes a database. NOAA is a read-only upstream dependency. Before production, compare the prior site against its Git source and run its browser journey. Upload the prior site as verified-previous. The production job sets production-hold before switching traffic. Only the same run's failed publication, unchanged production branch and matching hold permit restoration. A prior site still serving gets verified in place. The recovery steps run inside the publisher without another approval. Verify restored files and repeat the journey. A failed release stays red and the hold remains until reviewed.

Check the Actions log, production branch, live publication.txt marker and affected site before removing a hold. If the PR already merged, the marker is unknown, or an upstream outage prevents verification, reconcile manually. Never clear another run's hold.
