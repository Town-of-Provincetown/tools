#!/usr/bin/env bash
# Use the same live checks before advancing a branch and during recovery.
set -euo pipefail
stage=${1:?stage}
ref=${2:?source revision}
case "$stage" in development|staging) prefix=$stage/ ;; production) prefix='' ;; *) exit 2 ;; esac
# Pages edges can serve the new revision marker before the corresponding file.
verify_file() {
  local file=$1 attempt
  git cat-file -e "$ref:$tool/$file"
  for attempt in {1..12}; do
    if curl -fsS --max-time 15 "$url/$file?check=$GITHUB_RUN_ID-$RANDOM" |
      cmp -s - <(git show "$ref:$tool/$file"); then return 0; fi
    sleep 5
  done
  echo "File differs from $ref: $url/$file" >&2
  return 1
}
tools=(bid-manager lex-lean bigboard)
# The previous verified production archive can predate the site.
if git cat-file -e "$ref:public-code" 2>/dev/null; then
  tools+=(public-code)
fi
for tool in "${tools[@]}"; do
  expected=$(git rev-parse "$ref:$tool")
  url="https://town-of-provincetown.github.io/tools/$prefix$tool"
  for attempt in {1..18}; do
    actual=$(curl -fsSL --max-time 10 "$url/revision.txt?attempt=$GITHUB_RUN_ID-$attempt-$RANDOM" || true)
    if [[ $actual == "$expected" ]]; then break; fi
    sleep 4
  done
  test "$actual" = "$expected"
  curl -fsSL --max-time 20 "$url/" -o /dev/null
  if [[ $tool == bigboard ]]; then
    # WoodBlock's BigBoard page needs this script at this address.
    git cat-file -e "$ref:bigboard/assets/github.js"
    git ls-tree -rz --name-only "$expected" -- index.html assets |
      while IFS= read -r -d '' file; do
        verify_file "$file"
      done
  fi
  if [[ $tool == public-code ]]; then
    git ls-tree -rz --name-only "$expected" -- index.html styles.css assets |
      while IFS= read -r -d '' file; do
        verify_file "$file"
      done
  fi
  if [[ $tool == public-code ]] && git cat-file -e "$ref:public-code/landing-page" 2>/dev/null; then
    root="https://town-of-provincetown.github.io/tools/$prefix"
    # A Pages edge may still have the previous root after the site files update.
    portal="${3:-origin/$stage}"
    for attempt in {1..12}; do
      if git show "$ref:public-code/index.html" | bash "$(dirname "$0")/render-home.sh" |
          cmp -s - <(curl -fsS --max-time 15 "$root?check=$GITHUB_RUN_ID-$RANDOM") &&
        git show "$portal:index.html" |
          cmp -s - <(curl -fsS --max-time 15 "${root}harbor-tools.html?check=$GITHUB_RUN_ID-$RANDOM"); then
        break
      fi
      if [[ $attempt == 12 ]]; then echo "Homepage or Harbor Tools differs at $root" >&2; exit 1; fi
      sleep 5
    done
  fi
  echo "Verified $stage $tool $expected"
done
