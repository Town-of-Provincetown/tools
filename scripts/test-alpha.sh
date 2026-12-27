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
for tool in water-level harbormaster-forecast lex-lean bigboard; do echo pending >> "$tool/index.html"; done
echo pending >> index.html
git -c user.name=Test -c user.email=test@example.invalid commit -qam 'Mixed change'
git update-ref refs/remotes/origin/development HEAD
"$root/scripts/build-alpha.sh" "$tmp/builds"
for env in development staging production; do
  site=$tmp/$env
  "$root/scripts/assemble-alpha.sh" "$env" HEAD "$tmp/builds" "$site"
  portal=index.html
  if [[ -f public-code/landing-page ]]; then portal=harbor-tools.html; fi
  for prefix in '' staging/ development/; do
    portal_ref=$base
    if [[ $prefix == development/ ]]; then portal_ref=HEAD; fi
    git show "$portal_ref:index.html" | cmp - "$site/$prefix$portal"
    if [[ $portal == harbor-tools.html ]]; then
      bash "$root/scripts/render-home.sh" < "$site/${prefix}public-code/index.html" | cmp - "$site/${prefix}index.html"
    fi
  done
  for path in water-level/index.html harbormaster-forecast/index.html; do
    released=$base
    if [[ $env == production && $path == harbormaster-forecast/* ]]; then released=HEAD; fi
    git show "$released:$path" | cmp - "$site/$path"
    # Previews keep the protected tools and share the production notices.
    if [[ $path == water-level/* ]]; then released=$base; fi
    git show "$released:$path" | cmp - "$site/staging/$path"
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
  for suffix in '' staging/ development/; do
    ref=$base
    if [[ $env == production || $suffix == development/ || $suffix == "$env/" ]]; then ref=HEAD; fi
    dir="$site/${suffix}bigboard"
    git show "$ref:bigboard/index.html" | cmp - "$dir/index.html"
    git rev-parse "$ref:bigboard" | cmp - "$dir/revision.txt"
    test ! -e "$dir/sync.cjs"
    test ! -e "$dir/receiver"
    test ! -e "$dir/tests"
  done
done
echo 'PASS: Alpha moved in order. GA and the portal stayed at their released versions.'
