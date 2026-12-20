#!/usr/bin/env bash
# Use the same live checks before advancing a branch and during recovery.
set -euo pipefail
stage=${1:?stage}
ref=${2:?source revision}
case "$stage" in development|staging) prefix=$stage/ ;; production) prefix='' ;; *) exit 2 ;; esac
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
    for file in index.html assets/{board.js,github.js,bigboard.css}; do
      curl -fsS --retry 2 --max-time 15 "$url/$file?check=$GITHUB_RUN_ID-$RANDOM" |
        cmp - <(git show "$ref:bigboard/$file")
    done
  fi
  if [[ $tool == public-code ]]; then
    git ls-tree -rz --name-only "$expected" -- index.html styles.css assets |
      while IFS= read -r -d '' file; do
        curl -fsS --retry 2 --max-time 15 "$url/$file?check=$GITHUB_RUN_ID-$RANDOM" |
          cmp - <(git show "$expected:$file")
      done
  fi
  echo "Verified $stage $tool $expected"
done
