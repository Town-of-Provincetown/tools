#!/usr/bin/env bash
# Simulate both recovery paths and mixed promotions on a disposable remote.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export RUNNER_TEMP="$tmp" GITHUB_RUN_ID=120 GITHUB_RUN_ATTEMPT=1 GITHUB_REPOSITORY=owner/tools
export GITHUB_OUTPUT="$tmp/output" GITHUB_STEP_SUMMARY="$tmp/summary" PR=5 TARGET=production
export PREVIOUS=110-1-production live=120-1-production
root=$PWD
git init -q --bare "$tmp/remote"
git init -q "$tmp/local"
git archive HEAD harbormaster-forecast water-level wind-and-tide | tar -xf - -C "$tmp/local"
cd "$tmp/local"
git config user.name test
git config user.email test@example.invalid
git remote add origin "$tmp/remote"
git add .
git commit -qm base
export BASE=$(git rev-parse HEAD)
git push -q origin HEAD:refs/heads/production
echo change >> water-level/index.html
echo change >> harbormaster-forecast/index.html
git commit -qam mixed
export CANDIDATE=$(git rev-parse HEAD)
git push -q origin HEAD:refs/heads/staging
gh() {
  if [[ -n ${MERGED:-} ]]; then
    jq -n '{merged:true,merge_commit_sha:env.MERGED,head:{sha:env.MOCK_HEAD,repo:{full_name:env.GITHUB_REPOSITORY}},base:{ref:"production"}}'
  elif [[ $* == *--jq* ]]; then echo "$MOCK_HEAD"; else
    jq -n '{state:"open",draft:false,head:{repo:{full_name:env.GITHUB_REPOSITORY},sha:env.MOCK_HEAD},base:{ref:"production",sha:env.BASE}}'
  fi
}
curl() { echo "$live"; }
export -f gh curl
run() { MOCK_HEAD="$HEAD_SHA" bash "$root/scripts/tool-release.sh" "$@" 2>&1 | sed "s/::error::/simulated error - /g"; }
reject() { if run "$1"; then echo "Unexpected success $1"; exit 1; fi; }
# A legacy Forecast promotion cannot authorize a production update.
if TOOL=harbormaster-forecast bash "$root/scripts/tool-release.sh" select; then exit 1; fi
for TOOL in water-level; do
  export TOOL HEAD_SHA="$CANDIDATE"
  git push -q origin "$HEAD_SHA:refs/pull/5/head"
  reject select
  git read-tree "$BASE"
  git restore --source="$CANDIDATE" --staged -- "$TOOL"
  HEAD_SHA=$(git commit-tree "$(git write-tree)" -p "$BASE" -m selected)
  git push -q -f origin "$HEAD_SHA:refs/pull/5/head"
  run select
  rm -rf "$tmp/local/candidate"
  # A review for the original HEAD_SHA cannot authorize a replaced PR or staging tip.
  git push -q -f origin "$CANDIDATE:refs/pull/5/head"
  reject guard
  git push -q -f origin "$HEAD_SHA:refs/pull/5/head"
  git push -q -f origin "$BASE:refs/heads/staging"
  reject guard
  git push -q origin "$CANDIDATE:refs/heads/staging"
  test -z "$(git ls-remote origin refs/tags/production-hold)"
  git push -q origin "$HEAD_SHA:refs/tags/production-hold"
  : > "$GITHUB_OUTPUT"
  live=121-1-production
  reject failed
  test ! -s "$GITHUB_OUTPUT"
  live=120-1-production
  run failed
  grep -qx 'restore=true' "$GITHUB_OUTPUT"
  # Read back the merge after a lost response. Reject stale markers and wrong commits.
  MERGED=$(git commit-tree "$HEAD_SHA^{tree}" -p "$BASE" -p "$HEAD_SHA" -m merged)
  export MERGED
  git push -q origin "$MERGED:refs/heads/production"
  run merged
  live=121-1-production reject merged
  MERGED="$CANDIDATE" reject merged
  git push -q --force-with-lease="refs/heads/production:$MERGED" origin "$BASE:refs/heads/production"
  unset MERGED
  git push -q origin :refs/tags/production-hold :refs/pull/5/head
done
echo 'Both recovery decisions passed. Mixed candidates and stale publications refused.'
bash "$root/scripts/test-bigboard-pages.sh"
