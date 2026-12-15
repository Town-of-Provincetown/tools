#!/usr/bin/env bash
# Compile each distinct Bid Manager source tree once, including a prior release
# when it must stay online during the first two steps.
set -euo pipefail
out=$1
mkdir -p "$out"
for ref in "${2:-HEAD}" origin/staging origin/production; do
  lean=$(git rev-parse "$ref:lex-lean")
  if [[ ! -d "$out/$lean" ]]; then
    mkdir "$out/$lean"
    git archive "$lean" | tar -xf - -C "$out/$lean"
    test -s "$out/$lean/index.html"
  fi
  tree=$(git rev-parse "$ref:bid-manager")
  if [[ ! -d "$out/$tree" ]]; then
    work=$(mktemp -d)
    git archive "$tree" | tar -xf - -C "$work"
    pnpm --dir "$work" install --frozen-lockfile
    pnpm --dir "$work" run build
    test -s "$work/dist/index.html"
    cp -R "$work/dist" "$out/$tree"
  fi
done
