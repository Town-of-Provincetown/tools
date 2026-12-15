#!/usr/bin/env bash
# A per-target check prevents a staging result authorizing production.
set -euo pipefail
case $1 in staging|production) ;; *) exit 2 ;; esac
gh api --method POST "repos/$GITHUB_REPOSITORY/check-runs" \
  -f name="Tools verified $1" -f head_sha="$2" -f status=completed -f conclusion=success \
  -f details_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" --silent
