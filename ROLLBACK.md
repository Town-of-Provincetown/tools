# Pages recovery

Each deployment publishes all environments. Immediately before production the workflow checks the live production revision and HTTP response in this run's staging publication. The exact pages-staging archive is the recovery copy. It has no server-side database. Only the matching failed publication may be replaced. A previous publication still live is checked in place. Unknown markers or unexpected branch changes stop recovery.

The production-hold tag blocks later publications while recovery is unresolved. Actions reports the failed run even after a successful restore. Review the failed run, reconcile any recovery commit into development, verify the restored site and remove only the reviewed hold tag before resuming. Start a fresh development build. Do not rerun isolated production jobs.

Run bash scripts/test-pages-recovery.sh for simulated failures against a disposable Git remote.
