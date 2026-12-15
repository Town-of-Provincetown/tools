#!/usr/bin/env bash
set -euo pipefail
stage=$1 candidate=$2 base=$3
bash scripts/verify-alpha.sh "$stage" "$candidate"
if [[ $stage == development ]]; then
  git push --force-with-lease="refs/tags/alpha-development:$(git rev-parse refs/tags/alpha-development)" origin "$candidate:refs/tags/alpha-development"
  exit 0
fi
git fetch origin "$stage"
test "$(git rev-parse "origin/$stage")" = "$base"
git switch --detach "$base"
git restore --source="$candidate" --staged --worktree -- bid-manager lex-lean bigboard
if git diff --cached --quiet; then exit 0; fi
git -c user.name=github-actions[bot] -c user.email=41898282+github-actions[bot]@users.noreply.github.com commit -m "Promote Alpha tools from $candidate to $stage"
pending="refs/heads/alpha-pending/$GITHUB_RUN_ID/$stage"
git push origin "HEAD:$pending"
bash scripts/release-check.sh "$stage" "$(git rev-parse HEAD)"
git push origin "HEAD:refs/heads/$stage"
git push origin ":$pending"
