#!/usr/bin/env bash
# All three publishers must retain only the portal files on the respective ref.
set -euo pipefail
root=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q repo
cd repo
git config user.name Test
git config user.email test@example.invalid
for dir in docs harbormaster-forecast wind-and-tide water-level bid-manager lex-lean; do
  mkdir "$dir"
  echo original >"$dir/index.html"
done
touch index.html catalog-pin.json
git add .
git commit -qm base
base=$(git rev-parse HEAD)
git tag checked-development "$base"
mkdir -p "../bundles/$(git rev-parse HEAD:bid-manager)"
echo bundled >"../bundles/$(git rev-parse HEAD:bid-manager)/index.html"
for env in development staging production; do
  git update-ref "refs/remotes/origin/$env" "$base"
done
bash "$root/scripts/assemble-alpha.sh" development HEAD ../bundles ../before
test ! -e ../before/bigboard
mkdir -p bigboard/assets
echo private-test >bigboard/test.js
for env in development staging production; do
  echo "$env" >bigboard/index.html
  echo "$env" >bigboard/assets/app.js
  git add bigboard
  git commit -qm "$env"
  git update-ref "refs/remotes/origin/$env" HEAD
done
echo unpromoted >bigboard/index.html
git commit -qam candidate
for target in development staging production; do
  out="../$target"
  bash "$root/scripts/assemble-alpha.sh" "$target" HEAD ../bundles "$out"
  for env in development staging production; do
    dir="$out/$env"
    if [[ $env == production ]]; then dir=$out; fi
    grep -Fxq "$env" "$dir/bigboard/index.html"
    grep -Fxq "$env" "$dir/bigboard/assets/app.js"
    test ! -e "$dir/bigboard/test.js"
  done
done
echo 'Bigboard follows each portal ref and excludes tests and unreleased changes.'
