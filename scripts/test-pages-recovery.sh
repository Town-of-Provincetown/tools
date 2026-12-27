#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GITHUB_RUN_ID=123 GITHUB_RUN_ATTEMPT=1 GITHUB_OUTPUT="$tmp/output"
export BASE=$(git rev-parse HEAD) CANDIDATE=$(git rev-parse HEAD)
export remote="$tmp/remote" live=123-1-staging
git init --bare -q "$remote"
git push -q "$remote" HEAD:refs/heads/production
git() {
  if [[ $1 == ls-remote || $1 == push ]]; then
    local args=()
    for arg in "$@"; do args+=("${arg/origin/$remote}"); done
    command git "${args[@]}"
  else command git "$@"; fi
}
curl() {
  case "$*" in
    *tools/harbor-tools.html*) git show "$BASE:index.html" ;;
    *tools/\?check=*) git show "$BASE:public-code/index.html" | bash scripts/render-home.sh ;;
    *publication.txt*) echo "$live" ;;
    *bid-manager/revision.txt*) git rev-parse "$BASE:bid-manager" ;;
    *lex-lean/revision.txt*) git rev-parse "$BASE:lex-lean" ;;
    *bigboard/revision.txt*) git rev-parse "$BASE:bigboard" ;;
    *public-code/revision.txt*) git rev-parse "$BASE:public-code" ;;
    *revision.txt*) echo "$BASE" ;;
    *public-code/*\?check=*|*bigboard/assets/*|*index.html*)
      local path="${!#}"
      path="${path#*tools/}"
      if [[ ${damaged:-} && $path == bigboard/assets/github.js* ]]; then echo corrupt; return; fi
      git show "$BASE:${path%%\?*}" ;;
    *) return 0 ;;
  esac
}
sleep() { :; }
export -f git curl sleep
run() { bash scripts/pages-recovery.sh "$1" 2>&1 | sed "s/::error::/simulated error - /g"; }
reject() { if run "$1" 2>/dev/null; then echo "unexpected success: $1"; exit 1; fi; }
run open
live=unknown
reject prepare
live=123-1-staging
export damaged=1
reject prepare
unset damaged
run prepare
reject open
run failed
test ! -s "$GITHUB_OUTPUT"
live=other-release
reject failed
test ! -s "$GITHUB_OUTPUT"
live=123-1-production
run failed
grep -qx 'restore=true' "$GITHUB_OUTPUT"
live=123-1-staging
export damaged=1
reject restored
unset damaged
run restored
live=123-1-production
run success
run open
echo "Verified recovery eligibility, stale release refusal, hold and restoration."
