#!/usr/bin/env bash
# Every Pages publication includes production. Only reuse this run's verified
# staging archive, which still contains the prior production release.
set -euo pipefail
hold=refs/tags/production-hold
run="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
url="https://town-of-provincetown.github.io/tools"
tip() { git ls-remote --exit-code origin "$1" | cut -f1; }
marker() { curl --max-time 10 -fsS "$url/publication.txt?fresh=$run-$RANDOM"; }

verify_previous() {
  local path
  for attempt in {1..12}; do
    if [[ $(marker) == "$run-staging" ]]; then break; fi
    sleep 4
  done
  test "$(marker)" = "$run-staging"
  bash scripts/verify-alpha.sh production "$BASE" "$BASE"
  paths=(water-level/index.html harbormaster-forecast/index.html wind-and-tide/index.html)
  # verify-alpha checks both the new root and the original portal after cutover.
  if ! git cat-file -e "$BASE:public-code/landing-page" 2>/dev/null; then paths+=(index.html); fi
  for path in "${paths[@]}"; do
    curl --max-time 15 -fsS "$url/$path?check=$run-$RANDOM" | cmp - <(git show "$BASE:$path")
  done
  echo "Verified production $BASE in pages-staging ($run)"
}

case "$1" in
  open)
    existing=$(git ls-remote origin "$hold")
    if [[ -n $existing ]]; then echo "::error::Production held after a release failure"; exit 1; fi ;;
  prepare)
    test "$(tip refs/heads/production)" = "$BASE"
    verify_previous
    git push origin "$CANDIDATE:$hold" ;;
  published)
    for attempt in {1..12}; do
      if [[ $(marker) == "$run-production" ]]; then exit 0; fi
      sleep 4
    done
    exit 1 ;;
  success)
    git push --force-with-lease="$hold:$CANDIDATE" origin ":$hold" ;;
  failed)
    echo "::error::Production failed. Releases paused pending review."
    test "$(tip "$hold")" = "$CANDIDATE"
    test "$(tip refs/heads/production)" = "${RESTORED_BRANCH:-$BASE}"
    case "$(marker)" in
      "$run-staging") verify_previous ;;
      "$run-production") echo 'restore=true' >> "$GITHUB_OUTPUT" ;;
      *) echo "::error::Unknown or newer publication. Refusing replacement."; exit 1 ;;
    esac ;;
  restored) verify_previous ;;
  *) exit 2 ;;
esac
