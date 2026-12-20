#!/usr/bin/env bash
# Exercise the held-release decision in a disposable repo. The controller's
# scoped Git update is exercised separately by test-alpha-check.sh.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q --bare "$tmp/remote"
git init -q "$tmp/work"
cd "$tmp/work"
git config user.email test@example.invalid
git config user.name Test
git remote add origin "$tmp/remote"
mkdir scripts bigboard
cp "$root/scripts/forward-alpha.sh" scripts/
echo base > index.html
for tool in water-level harbormaster-forecast wind-and-tide; do
  mkdir "$tool"
  echo protected > "$tool/index.html"
done
echo "exit 0" > scripts/verify-alpha.sh
cat > scripts/finish-alpha.sh <<'EOF'
set -eu
test "$1" = production
test "$2" = "$CANDIDATE"
test "$3" = "$base"
test -z "${fail_controller:-}"
git checkout "$2" -- bigboard
git commit -qm recorded
git push -q origin HEAD:refs/heads/production
EOF
cat > scripts/pages-recovery.sh <<'EOF'
set -eu
test "$1" = success
git push -q --force-with-lease="refs/tags/production-hold:$CANDIDATE" origin :refs/tags/production-hold
EOF
git add .
git commit -qm base
base=$(git rev-parse HEAD)
export base GITHUB_RUN_ID=15 GITHUB_SERVER_URL=https://github.com GITHUB_REPOSITORY=test/tools
export GITHUB_OUTPUT=$tmp/output GITHUB_STEP_SUMMARY=$tmp/summary
git push -q origin HEAD:refs/heads/production
echo release > bigboard/index.html
git add .
git commit -qm release
CANDIDATE=$(git rev-parse HEAD)
export CANDIDATE
git push -q origin HEAD:refs/heads/development HEAD:refs/heads/staging HEAD:refs/tags/alpha-development
git switch -q --detach "$base"
gh() {
  case "$2" in
    */actions/runs/10) echo "{\"path\":\".github/workflows/pages.yml\",\"event\":\"workflow_run\",\"head_branch\":\"production\",\"run_attempt\":1,\"status\":\"completed\",\"conclusion\":\"failure\",\"head_sha\":\"$base\"}" ;;
    */attempts/1/jobs) echo '{"jobs":[{"name":"development","conclusion":"success"},{"name":"staging","conclusion":"success"},{"name":"production","conclusion":"failure","id":21,"steps":[{"name":"Verify publication and record the release","conclusion":"failure"},{"name":"Restore the verified archive from this run","conclusion":"skipped"}]}]}' ;;
    */deployments\?*) echo "[{\"id\":${deployment_id:-12}}]" ;;
    */deployments/12/statuses) echo '[{"log_url":"https://github.com/test/tools/actions/runs/10/job/21"}]' ;;
    *) return 1 ;;
  esac
}
curl() {
  if [[ $* == *publication.txt* ]]; then echo "${live:-10-1-production}"
  elif [[ $* == *tools/index.html* ]]; then echo "${portal:-base}"
  else echo protected; fi
}
export -f gh curl
run() { bash scripts/forward-alpha.sh finish; }
reject() {
  if run; then echo "Unexpected recovery" >&2; exit 1; fi
  test "$(git ls-remote origin refs/heads/production | cut -f1)" = "$base"
  test -n "$(git ls-remote origin refs/tags/production-hold)"
  test ! -s "$GITHUB_OUTPUT"
}
run
grep -Fxq publish=true "$GITHUB_OUTPUT"
: > "$GITHUB_OUTPUT"
git push -q origin "$base:refs/tags/production-hold"
reject
git push -q --force-with-lease="refs/tags/production-hold:$base" origin "$CANDIDATE:refs/tags/production-hold"
live=10-2-production reject
deployment_id=13 reject
portal=changed reject
fail_controller=1 reject
run
test ! -s "$GITHUB_OUTPUT"
test -z "$(git ls-remote origin refs/tags/production-hold)"
git diff --exit-code "$CANDIDATE" HEAD -- bigboard
grep -q 'without redeployment' "$GITHUB_STEP_SUMMARY"
echo 'Forward recovery verified. Stale holds, attempts, deployments, portal changes and failed controllers refused.'
