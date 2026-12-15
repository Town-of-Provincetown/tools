#!/usr/bin/env bash
# A per-target check prevents a staging result authorizing production.
set -euo pipefail
case $1 in staging|production) ;; *) exit 2 ;; esac
# Actions replaces details_url with the check's own URL. Preserve the
# publisher and the exact target tip in the check's external ID.
base=${3:-${BASE:?missing target revision}}
[[ $base =~ ^[a-f0-9]{40}$ ]]
gh api --method POST "repos/$GITHUB_REPOSITORY/check-runs" \
  -f external_id="$GITHUB_RUN_ID:$base" \
  -f name="Tools verified $1" -f head_sha="$2" -f status=completed -f conclusion=success \
  -f details_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" --silent
