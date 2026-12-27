#!/usr/bin/env bash
# Package each distinct Alpha source tree once, including prior releases
# that must stay online until the corresponding promotion succeeds.
set -euo pipefail
out=$1
mkdir -p "$out"
for ref in "${2:-HEAD}" origin/staging origin/production; do
  # Old targets may predate the first Public Code release.
  if git cat-file -e "$ref:public-code" 2>/dev/null; then
    page=$(git rev-parse "$ref:public-code")
    if [[ ! -d "$out/$page" ]]; then
      mkdir "$out/$page"
      git archive "$page" index.html styles.css assets | tar -xf - -C "$out/$page"
      test -s "$out/$page/index.html"
      test -s "$out/$page/styles.css"
      if grep -Eiq '<script|contenteditable|localStorage' "$out/$page/index.html"; then
        echo 'Public Code must remain static' >&2
        exit 1
      fi
    fi
  fi
  board=$(git rev-parse "$ref:bigboard")
  if [[ ! -d "$out/$board" ]]; then
    mkdir "$out/$board"
    git archive "$board" index.html assets | tar -xf - -C "$out/$board"
    # The page is a notice now. WoodBlock still reads github.js.
    for file in index.html assets/github.js; do
      test -s "$out/$board/$file"
    done
  fi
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
