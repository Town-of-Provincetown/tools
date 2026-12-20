# Pages recovery

Each deployment publishes all environments. Immediately before production the workflow checks the live production revision and HTTP response in this run's staging publication. The exact pages-staging archive is the recovery copy. It has no server-side database. Only the matching failed publication may be replaced. A previous publication still live is checked in place. Unknown markers or unexpected branch changes stop recovery.

The production-hold tag blocks later publications while recovery is unresolved. Actions reports the failed run even after a successful restore. Review the failed run, reconcile any recovery commit into development, verify the restored site and remove only the reviewed hold tag before resuming. Start a fresh development build. Do not rerun isolated production jobs.

The prior production copy must pass the Alpha revision checks and file comparisons for Bigboard and Public Code when present in the prior revision before publication and after a restore. Run `bash scripts/test-pages-recovery.sh` for simulated failures against a disposable Git remote.

## Forecast and Water Level

Both tools are static sites. Neither writes a database. NOAA is a read-only upstream dependency. Before production, compare the prior site against its Git source and run its browser journey. Upload the prior site as verified-previous. The production job sets production-hold before switching traffic. Only the same run's failed publication, unchanged production branch and matching hold permit restoration. A prior site still serving gets verified in place. The recovery steps run inside the publisher without another approval. Verify restored files and repeat the journey. A failed release stays red and the hold remains until reviewed.

Check the Actions log, production branch, live publication.txt marker and affected site before removing a hold. If the PR already merged, the marker is unknown, or an upstream outage prevents verification, reconcile manually. Never clear another run's hold.
