#!/usr/bin/env bash
# Promote one bundle at a time and keep every portal at its own revision.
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
mkdir -p bigboard/assets
echo excluded >bigboard/sync.cjs
for env in development staging production candidate; do
  echo "$env" >index.html
  for file in index.html assets/{board.js,github.js,bigboard.css}; do
    echo "$env" >"bigboard/$file"
  done
  if [[ $env == candidate ]]; then
    # The retired page keeps only the script that WoodBlock reads.
    rm bigboard/assets/{board.js,bigboard.css}
    echo candidate >harbormaster-forecast/index.html
    echo redirect >wind-and-tide/index.html
    echo unpublished >water-level/index.html
    mkdir weather-station
    echo station >weather-station/index.html
    mkdir agents
    echo agents >agents/index.html
    git add harbormaster-forecast wind-and-tide water-level weather-station agents
    mkdir -p public-code/assets
    touch public-code/landing-page
    echo '<link href="styles.css"><img src="assets/test.svg"><a href="#projects"><a href="../harbor-tools.html">' > public-code/index.html
    echo styles > public-code/styles.css
    echo image > public-code/assets/test.svg
    git add public-code
    cp -R public-code "../bundles/$(git rev-parse "$(git write-tree):public-code")"
  fi
  git add index.html bigboard
  git commit -qm "$env"
  git update-ref "refs/remotes/origin/$env" HEAD
  cp -R bigboard "../bundles/$(git rev-parse HEAD:bigboard)"
done
# After merge, recovery must take the notices from the base, not origin/production.
git update-ref refs/remotes/origin/production HEAD
bash "$root/scripts/assemble-alpha.sh" production HEAD^ ../bundles ../prior
grep -qx original ../prior/harbormaster-forecast/index.html
grep -qx original ../prior/wind-and-tide/index.html
test ! -e ../prior/weather-station
test ! -e ../prior/agents
git update-ref refs/remotes/origin/production HEAD^
for target in development staging production; do
  out="../$target"
  bash "$root/scripts/assemble-alpha.sh" "$target" HEAD ../bundles "$out"
  for env in development staging production; do
    dir="$out/$env"
    if [[ $env == production ]]; then dir=$out; fi
    grep -qx original "$dir/water-level/index.html"
    # Previews share the notices for retired tools with production.
    if [[ $target == production ]]; then
      grep -qx candidate "$dir/harbormaster-forecast/index.html"
      grep -qx redirect "$dir/wind-and-tide/index.html"
    else
      grep -qx original "$dir/harbormaster-forecast/index.html"
      grep -qx original "$dir/wind-and-tide/index.html"
    fi
    if [[ $target == production && $env == production ]]; then
      grep -qx station "$dir/weather-station/index.html"
      grep -qx agents "$dir/agents/index.html"
    else
      test ! -e "$dir/weather-station"
      test ! -e "$dir/agents"
    fi
    expected=$env
    if [[ $target == production || $env == development || $env == "$target" ]]; then expected=candidate; fi
    if [[ $expected == candidate ]]; then
      grep -Fxq "$env" "$dir/harbor-tools.html"
      grep -Fxq '<link href="public-code/styles.css"><img src="public-code/assets/test.svg"><a href="#projects"><a href="harbor-tools.html">' "$dir/index.html"
      diff -r -x landing-page -x revision.txt public-code "$dir/public-code"
      git rev-parse HEAD:public-code | cmp - "$dir/public-code/revision.txt"
    else
      grep -Fxq "$env" "$dir/index.html"
      test ! -e "$dir/harbor-tools.html"
      test ! -e "$dir/public-code"
    fi
    grep -Fxq "$expected" "$dir/bigboard/index.html"
    grep -Fxq "$expected" "$dir/bigboard/assets/github.js"
    if [[ $expected == candidate ]]; then
      test ! -e "$dir/bigboard/assets/board.js"
      test ! -e "$dir/bigboard/assets/bigboard.css"
    else
      grep -Fxq "$expected" "$dir/bigboard/assets/board.js"
      grep -Fxq "$expected" "$dir/bigboard/assets/bigboard.css"
    fi
    git rev-parse "origin/$expected:bigboard" | cmp - "$dir/bigboard/revision.txt"
    test ! -e "$dir/bigboard/sync.cjs"
  done
done
# A protected release must keep the last published development bundle.
bash "$root/scripts/assemble-alpha.sh" development origin/development ../bundles ../protected
grep -Fxq development ../protected/development/bigboard/index.html
grep -Fxq staging ../protected/staging/bigboard/index.html
grep -Fxq production ../protected/bigboard/index.html
# After their first release, Weather Station and Agents must survive a protected release.
git update-ref refs/remotes/origin/production HEAD
bash "$root/scripts/assemble-alpha.sh" development origin/development ../bundles ../retained
grep -qx station ../retained/weather-station/index.html
grep -qx agents ../retained/agents/index.html
test ! -e ../retained/staging/weather-station
test ! -e ../retained/staging/agents
echo corrupt >"../bundles/$(git rev-parse HEAD:public-code)/styles.css"
if bash "$root/scripts/assemble-alpha.sh" development HEAD ../bundles ../broken-page; then exit 1; fi
cp public-code/styles.css "../bundles/$(git rev-parse HEAD:public-code)/"
echo corrupt >"../bundles/$(git rev-parse HEAD:bigboard)/assets/github.js"
if bash "$root/scripts/assemble-alpha.sh" development HEAD ../bundles ../broken; then exit 1; fi
echo 'Bigboard advances in order. The portal stays put and a corrupt bundle is rejected.'
