#!/usr/bin/env bash
# Open one promotion PR using the operator's GitHub identity.
set -euo pipefail
repo=Town-of-Provincetown/tools
tool=${1:?harbormaster-forecast or water-level}
target=${2:?staging or production}
case $tool in
  harbormaster-forecast) paths=("$tool" wind-and-tide) ;;
  water-level) paths=("$tool") ;;
  *) exit 2 ;;
esac
case $target in
  staging) source=development ;;
  production) source=staging ;;
  *) exit 2 ;;
esac
git fetch origin
base=$(git rev-parse "origin/$target")
from=$(git rev-parse "origin/$source")
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_INDEX_FILE="$tmp/index"
git read-tree "$base"
git restore --source="$from" --staged -- "${paths[@]}"
tree=$(git write-tree)
if [[ $tree == "$(git rev-parse "$base^{tree}")" ]]; then echo "Already current"; exit 0; fi
title="Promote $tool from $source to $target"
head=$(git commit-tree "$tree" -p "$base" -m "$title ($from)")
branch="promote/$tool/$target/$head"
git push origin "$head:refs/heads/$branch"
pr=$(gh pr create -R "$repo" --base "$target" --head "$branch" --title "$title" --body "Source $from. Only ${paths[*]} can advance. Checks and recovery are recorded in Actions.")
echo "$pr"
gh workflow run release.yml -R "$repo" --ref production -f tool="$tool" -f target="$target" -f pr="${pr##*/}"
