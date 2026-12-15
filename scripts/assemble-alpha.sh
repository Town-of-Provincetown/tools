#!/usr/bin/env bash
# Trusted publisher. Only these two folders can come from an Alpha candidate.
set -euo pipefail
stage=${1:?stage}
candidate=${2:?commit}
bundles=${3:?built bundles}
out=${4:?output}
case "$stage" in development|staging|production) ;; *) exit 2 ;; esac
mkdir "$out"
for env in production staging development; do
  dir=$out
  if [[ $env != production ]]; then dir=$out/$env; mkdir "$dir"; fi
  # Keep each environment's own portal and non-Alpha tools.
  git archive "origin/$env" index.html catalog-pin.json docs | tar -xf - -C "$dir"
  # Bigboard reads public GitHub data in the browser. Keep each environment's
  # own version, including during rollouts where an older ref has no board.
  if git cat-file -e "origin/$env:bigboard" 2>/dev/null; then
    git archive "origin/$env" bigboard/index.html bigboard/assets | tar -xf - -C "$dir"
    test -s "$dir/bigboard/index.html"
  fi
  protected=origin/$env
  if [[ $env == development ]]; then protected=refs/tags/checked-development; fi
  git archive "$protected" harbormaster-forecast wind-and-tide water-level | tar -xf - -C "$dir"
  ref=origin/$env
  if [[ $stage == production || $env == development || $stage == "$env" ]]; then ref=$candidate; fi
  tree=$(git rev-parse "$ref:bid-manager")
  test -s "$bundles/$tree/index.html"
  cp -R "$bundles/$tree" "$dir/bid-manager"
  lean=$(git rev-parse "$ref:lex-lean")
  cp -R "$bundles/$lean" "$dir/lex-lean"
  test -s "$dir/lex-lean/index.html"
  printf 'window.PTOWN_TOOLS_CONFIG = %s;\n' "$(jq -nc '{windyMapKey:env.WINDY_MAP_KEY}')" > "$dir/config.js"
  printf '%s\n' "$tree" > "$dir/bid-manager/revision.txt"
  git rev-parse "$ref:lex-lean" > "$dir/lex-lean/revision.txt"
done
if find "$out" -type l | grep .; then echo 'Unexpected link in Pages site' >&2; exit 1; fi
