#!/usr/bin/env bash
# The Alpha tools move together. Never take the portal or protected
# tools from an Alpha candidate.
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
  protected=origin/$env
  if [[ $env == development ]]; then protected=refs/tags/checked-development; fi
  git archive "$protected" water-level | tar -xf - -C "$dir"
  # Direct Alpha assembles the old production commit as its recovery archive.
  # Keep both previews on their checked revisions even when serving that archive.
  direct=$protected
  if [[ $env == production && $stage == production ]]; then direct=$candidate; fi
  # Every environment shows the production notices for retired tools.
  notices=origin/production
  if [[ $stage == production ]]; then notices=$candidate; fi
  git archive "$notices" harbormaster-forecast wind-and-tide | tar -xf - -C "$dir"
  # Weather Station follows the same revision. Older revisions predate it.
  if git cat-file -e "$direct:weather-station" 2>/dev/null; then
    git archive "$direct" weather-station | tar -xf - -C "$dir"
    test -s "$dir/weather-station/index.html"
  fi
  # Agents does the same.
  if git cat-file -e "$direct:agents" 2>/dev/null; then
    git archive "$direct" agents | tar -xf - -C "$dir"
    test -s "$dir/agents/index.html"
  fi
  ref=origin/$env
  if [[ $stage == production || $env == development || $stage == "$env" ]]; then ref=$candidate; fi
  if git cat-file -e "$ref:public-code" 2>/dev/null; then
    page=$(git rev-parse "$ref:public-code")
    mkdir "$dir/public-code"
    # Copy only tracked site files and reject stale or incomplete bundles.
    git ls-tree -rz --name-only "$page" -- index.html styles.css assets |
      while IFS= read -r -d '' file; do
        git show "$page:$file" | cmp - "$bundles/$page/$file"
        mkdir -p "$dir/public-code/$(dirname "$file")"
        cp "$bundles/$page/$file" "$dir/public-code/$file"
      done
    test -s "$dir/public-code/index.html"
    test -s "$dir/public-code/styles.css"
    printf '%s\n' "$page" > "$dir/public-code/revision.txt"
  fi
  # Activate the route only as the selected Public Code version advances.
  if git cat-file -e "$ref:public-code/landing-page" 2>/dev/null; then
    mv "$dir/index.html" "$dir/harbor-tools.html"
    bash "$(dirname "$0")/render-home.sh" < "$dir/public-code/index.html" > "$dir/index.html"
    test -s "$dir/index.html"
  fi
  board=$(git rev-parse "$ref:bigboard")
  mkdir -p "$dir/bigboard/assets"
  # Only expose the public client, even if a bundle contains extra files.
  # Older revisions also have the scripts and styles of the retired page.
  git ls-tree -rz --name-only "$board" -- index.html assets |
    while IFS= read -r -d '' file; do
      test -s "$bundles/$board/$file"
      git show "$board:$file" | cmp - "$bundles/$board/$file"
      mkdir -p "$dir/bigboard/$(dirname "$file")"
      cp "$bundles/$board/$file" "$dir/bigboard/$file"
    done
  test -s "$dir/bigboard/index.html"
  test -s "$dir/bigboard/assets/github.js"
  printf '%s\n' "$board" > "$dir/bigboard/revision.txt"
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
