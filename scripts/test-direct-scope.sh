#!/usr/bin/env bash
set -euo pipefail
scope=$PWD/scripts/direct-scope.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
git init -q
git config user.email fixture@example.org
git config user.name Fixture
mkdir water-level
echo protected > water-level/index.html
git add .
git commit -qm base
base=$(git rev-parse HEAD)
for tool in bid-manager lex-lean bigboard public-code harbormaster-forecast wind-and-tide weather-station agents; do
  mkdir "$tool"
  echo pilot > "$tool/index.html"
  git add .
  git commit -qm "$tool"
  bash "$scope" "$base" HEAD
done
good=$(git rev-parse HEAD)
reject() {
  git add .
  git commit -qm fixture
  if bash "$scope" "$good" HEAD; then exit 1; fi
  git switch --detach -q "$good"
}
for path in water-level scripts .github/workflows; do
  mkdir -p "$path"
  echo alpha >> harbormaster-forecast/index.html
  echo mixed > "$path/other"
  reject
done
git mv water-level/index.html bigboard/moved
reject
ln -s ../water-level bigboard/link
reject
echo 'Accepted the eight Alpha paths and rejected protected, mixed, shared, rename and link changes.'
