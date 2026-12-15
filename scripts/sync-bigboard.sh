#!/usr/bin/env bash
# The data branch has a separate root. Never check out or run files from it.
set -euo pipefail
ref=refs/heads/bigboard-cache
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
parents=()
existing=$(git ls-remote origin "$ref")
if [[ -n "$existing" ]]; then
  git fetch --quiet --no-tags --depth=1 origin "$ref"
  previous=$(git rev-parse FETCH_HEAD)
  test "$(git ls-tree --name-only "$previous")" = snapshot.json
  git show "$previous:snapshot.json" > "$temp/previous.json"
  parents=(-p "$previous")
fi

node bigboard/sync.cjs "$temp/previous.json" "$temp/snapshot.json"
if [[ ! -f "$temp/snapshot.json" ]]; then exit 0; fi
blob=$(git hash-object -w "$temp/snapshot.json")
tree=$(printf '100644 blob %s\tsnapshot.json\n' "$blob" | git mktree)
commit=$(git -c user.name='github-actions[bot]' \
  -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit-tree "$tree" "${parents[@]}" -m 'Update Bigboard public snapshot')
# A racing writer causes a non-fast-forward rejection, leaving its data intact.
git push origin "$commit:$ref"
