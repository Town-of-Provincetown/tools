#!/usr/bin/env bash
set -euo pipefail
url=https://town-of-provincetown.github.io/tools
hold=refs/tags/production-hold
tip() { git ls-remote origin "$1" | cut -f1; }
marker() { curl --max-time 12 -fsS "$url/publication.txt?check=$GITHUB_RUN_ID-$RANDOM"; }
current() { test "$(tip refs/heads/production)" = "$CANDIDATE"; }
verify() {
  local dir=$1 sha=$2 expected
  expected=$(cat "$dir/publication.txt")
  for attempt in {1..18}; do
    if [[ "$(marker)" == "$expected" ]]; then break; fi
    sleep 4
  done
  test "$(marker)" = "$expected"
  bash scripts/verify-alpha.sh production "$sha" "$sha"
  for path in water-level/index.html harbormaster-forecast/index.html wind-and-tide/index.html; do
    curl -fsS --max-time 15 "$url/$path?check=$RANDOM" | cmp - "$dir/$path"
  done
  for file in app.js live.mjs; do
    if [[ -f "$dir/harbormaster-forecast/$file" ]]; then
      curl -fsS --retry 2 --max-time 20 "$url/harbormaster-forecast/$file?check=$RANDOM" |
        cmp - "$dir/harbormaster-forecast/$file"
    fi
  done
  # The first release has no earlier Weather Station to compare.
  for file in index.html weather.mjs woodblock.json; do
    if [[ -f "$dir/weather-station/$file" ]]; then
      curl -fsS --retry 2 --max-time 20 "$url/weather-station/$file?check=$RANDOM" |
        cmp - "$dir/weather-station/$file"
    fi
  done
  # The first release has no earlier Agents page to compare.
  for file in index.html agents.js agents.css woodblock.json; do
    if [[ -f "$dir/agents/$file" ]]; then
      curl -fsS --retry 2 --max-time 20 "$url/agents/$file?check=$RANDOM" |
        cmp - "$dir/agents/$file"
    fi
  done
  test "$(marker)" = "$expected"
}
case "$1" in
  guard)
    current
    test -z "$(tip "$hold")"
    verify prior "$BASE"
    current
    git push origin "$CANDIDATE:$hold"
    current ;;
  verify)
    verify site "$CANDIDATE"
    current
    git push --force-with-lease="$hold:$CANDIDATE" origin ":$hold" ;;
  recover)
    current
    test "$(tip "$hold")" = "$CANDIDATE"
    test "$(marker)" = "$(cat site/publication.txt)"
    echo restore=true >> "$GITHUB_OUTPUT" ;;
  restored) verify prior "$BASE" ;;
  *) exit 2 ;;
esac
