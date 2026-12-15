#!/usr/bin/env bash
# Exercise mixed changes in a disposable clone. Use the real compiled Bid Manager.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git clone --quiet --no-local "$root" "$tmp/repo"
cd "$tmp/repo"
base=$(git rev-parse HEAD)
git update-ref refs/tags/checked-development "$base"
git update-ref refs/remotes/origin/production "$base"
git update-ref refs/remotes/origin/staging "$base"
for tool in water-level harbormaster-forecast lex-lean; do echo pending >> "$tool/index.html"; done
echo pending >> index.html
git -c user.name=Test -c user.email=test@example.invalid commit -qam 'Mixed change'
git update-ref refs/remotes/origin/development HEAD
"$root/scripts/build-alpha.sh" "$tmp/builds"
for env in development staging production; do
  site=$tmp/$env
  "$root/scripts/assemble-alpha.sh" "$env" HEAD "$tmp/builds" "$site"
  for path in index.html water-level/index.html harbormaster-forecast/index.html; do
    git show "$base:$path" | cmp - "$site/$path"
    git show "$base:$path" | cmp - "$site/staging/$path"
  done
  grep -q pending "$site/development/lex-lean/index.html"
  if [[ $env == development ]]; then
    git show "$base:lex-lean/index.html" | cmp - "$site/staging/lex-lean/index.html"
  else
    grep -q pending "$site/staging/lex-lean/index.html"
  fi
  if [[ $env == production ]]; then
    grep -q pending "$site/lex-lean/index.html"
  else
    git show "$base:lex-lean/index.html" | cmp - "$site/lex-lean/index.html"
  fi
  diff -qr "$site/bid-manager" "$site/development/bid-manager"
done
echo 'PASS: Alpha moved in order. Beta, GA and the portal stayed at their released versions.'
