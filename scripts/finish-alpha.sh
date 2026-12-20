#!/usr/bin/env bash
set -euo pipefail
stage=$1 candidate=$2 base=$3
bash scripts/verify-alpha.sh "$stage" "$candidate" "$base"
if [[ $stage == development ]]; then
  git push --force-with-lease="refs/tags/alpha-development:$(git rev-parse refs/tags/alpha-development)" origin "$candidate:refs/tags/alpha-development"
  exit 0
fi
git fetch origin "$stage"
test "$(git rev-parse "origin/$stage")" = "$base"
# Keep the verified publisher's helpers when switching to a different target tree.
helpers=$(mktemp -d)
trap 'rm -rf "$helpers"' EXIT
cp scripts/request.sh scripts/release-check.sh "$helpers/"
git switch --detach "$base"
paths=(bid-manager lex-lean bigboard)
if git cat-file -e "$candidate:public-code" 2>/dev/null; then
  paths+=(public-code)
fi
git restore --source="$candidate" --staged --worktree -- "${paths[@]}"
if git diff --cached --quiet; then exit 0; fi
git -c user.name=github-actions[bot] -c user.email=41898282+github-actions[bot]@users.noreply.github.com commit -m "Promote Alpha tools from $candidate to $stage"
pending="refs/heads/alpha-pending/$GITHUB_RUN_ID/$stage"
git push origin "HEAD:$pending"
revision=$(git rev-parse HEAD)
bash "$helpers/release-check.sh" "$stage" "$revision" "$base"
bash "$helpers/request.sh" "$stage" "$candidate" "$revision" "$base"
git push --force-with-lease="$pending:$revision" origin ":$pending"
