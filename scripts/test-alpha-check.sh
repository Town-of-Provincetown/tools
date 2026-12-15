#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git clone -q --bare . "$tmp/remote"
git clone -q "$tmp/remote" "$tmp/work"
cd "$tmp/work"
base=$(git rev-parse HEAD)
git push -q origin HEAD:refs/heads/production
export proof=$tmp/proof GITHUB_RUN_ID=123 GITHUB_REPOSITORY=test/tools GITHUB_SERVER_URL=https://github.com
cat > "$tmp/remote/hooks/pre-receive" <<'HOOK'
#!/bin/bash
while read -r old new ref; do
  if [[ $ref == refs/heads/production ]]; then
    test -f "$proof" && grep -Fxq "$new" "$proof" || exit 1
  fi
done
HOOK
chmod +x "$tmp/remote/hooks/pre-receive"
echo changed >> lex-lean/index.html
git -c user.name=test -c user.email=test@example.invalid commit -qam changed
candidate=$(git rev-parse HEAD)
if git push origin HEAD:production 2>/dev/null; then exit 1; fi
gh() {
  [[ "$*" == *"name=Tools verified production "* && "$*" == *"head_sha=$(git rev-parse HEAD) "* && "$*" == *"conclusion=success"* ]] || return 1
  git rev-parse HEAD > "$proof"
}
curl() {
  case "$*" in
    *bid-manager/revision.txt*) git rev-parse "$candidate:bid-manager";;
    *lex-lean/revision.txt*) git rev-parse "$candidate:lex-lean";;
  esac
}
export candidate
export -f gh curl
bash scripts/finish-alpha.sh production "$candidate" "$base"
test "$(git rev-parse origin/production)" = "$(cat "$proof")"
git diff --exit-code "$candidate" origin/production -- lex-lean
echo 'Unchecked push refused and changed Alpha commit verified before push'
