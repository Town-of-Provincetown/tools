#!/usr/bin/env bash
# A fresh successful build can finish an interrupted Alpha release without publishing.
# Keep this job out of the github-pages environment so it creates no new deployment.
set -euo pipefail
mode=${1:?check or finish}
[[ $mode == check || $mode == finish ]]
hold=refs/tags/production-hold
tip() { git ls-remote --exit-code origin "$1" | cut -f1; }
marker() { curl -fsS --max-time 15 "https://town-of-provincetown.github.io/tools/publication.txt?check=$GITHUB_RUN_ID-$RANDOM"; }
api() { gh api "repos/$GITHUB_REPOSITORY/$1"; }
deployment() { api 'deployments?environment=github-pages&per_page=1' | jq -er '.[0].id'; }

locked=$(git ls-remote origin "$hold")
if [[ -z $locked ]]; then
  test "$mode" = finish
  echo "publish=true" >> "$GITHUB_OUTPUT"
  exit 0
fi
candidate=${CANDIDATE:?}
base=$(git rev-parse origin/production)
staging=$(git rev-parse origin/staging)
live=$(marker)
[[ $live =~ ^([0-9]+)-([0-9]+)-production$ ]]
parent=${BASH_REMATCH[1]}
attempt=${BASH_REMATCH[2]}
run=$(api "actions/runs/$parent")
previous=$(jq -er --argjson attempt "$attempt" '
  select(.path == ".github/workflows/pages.yml" and .event == "workflow_run"
    and .head_branch == "production" and .run_attempt == $attempt
    and .status == "completed" and .conclusion == "failure") | .head_sha' <<< "$run")
# Only the release repair may have landed since the failed publication.
git merge-base --is-ancestor "$previous" "$base"
git diff --exit-code --quiet "$previous" "$base" -- . ':!.github/workflows/maintenance.yml' \
  ':!.github/workflows/pages.yml' ':!scripts/forward-alpha.sh' ':!scripts/test-forward-alpha.sh' \
  ':!scripts/verify-alpha.sh' ':!ROLLBACK.md' ':!README.md'
git diff --exit-code --quiet "$candidate" "$staging" -- bid-manager lex-lean bigboard public-code

id=$(deployment)
job=$(api "actions/runs/$parent/attempts/$attempt/jobs" | jq -er '
  select(any(.jobs[]; .name == "development" and .conclusion == "success")
     and any(.jobs[]; .name == "staging" and .conclusion == "success"))
  | .jobs[] | select(.name == "production" and .conclusion == "failure"
    and any(.steps[]; .name == "Verify publication and record the release" and .conclusion == "failure")
    and any(.steps[]; .name == "Restore the verified archive from this run" and .conclusion == "skipped")) | .id')
test "$(api "deployments/$id/statuses" | jq -er '.[0].log_url')" = "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$parent/job/$job"

unchanged() {
  test "$(tip "$hold")" = "$candidate"
  test "$(tip refs/tags/alpha-development)" = "$candidate"
  test "$(tip refs/heads/development)" = "$candidate"
  test "$(tip refs/heads/staging)" = "$staging"
  test "$(tip refs/heads/production)" = "$1"
  test "$(deployment)" = "$id"
  test "$(marker)" = "$live"
}
unchanged "$base"
for stage in staging production; do bash scripts/verify-alpha.sh "$stage" "$candidate"; done
# verify-alpha checks the rendered homepage and retained portal after cutover.
paths=(water-level/index.html harbormaster-forecast/index.html wind-and-tide/index.html)
if ! git cat-file -e "$candidate:public-code/landing-page" 2>/dev/null; then paths+=(index.html); fi
for path in "${paths[@]}"; do
  curl -fsS --max-time 15 "https://town-of-provincetown.github.io/tools/$path?check=$GITHUB_RUN_ID-$RANDOM" |
    cmp - <(git show "$base:$path")
done
unchanged "$base"
echo "Verified held Alpha release $candidate from $live at deployment $id"
if [[ $mode == finish ]]; then
  test "$(git rev-parse HEAD)" = "$base"
  bash scripts/finish-alpha.sh production "$candidate" "$base"
  recorded=$(git rev-parse HEAD)
  git diff --quiet "$recorded" "$candidate" -- bid-manager lex-lean bigboard public-code
  bash scripts/verify-alpha.sh production "$recorded"
  unchanged "$recorded"
  bash scripts/pages-recovery.sh success
  echo "Recovered $live at $recorded without redeployment." >> "$GITHUB_STEP_SUMMARY"
fi
