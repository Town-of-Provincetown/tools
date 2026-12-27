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
mkdir -p public-code
echo changed > public-code/index.html
echo styles > public-code/styles.css
git add public-code
echo changed >> bigboard/assets/github.js
echo retained >> water-level/index.html
git -c user.name=test -c user.email=test@example.invalid commit -qam changed
candidate=$(git rev-parse HEAD)
if git push origin HEAD:production 2>/dev/null; then exit 1; fi
gh() {
  case "$*" in
    */dispatches*)
      local revision
      revision=$(git rev-parse HEAD)
      [[ "$*" == *"ref=town-promotion"* && "$*" == *"inputs[target]=production"* &&
         "$*" == *"inputs[candidate]=$candidate"* && "$*" == *"inputs[base]=$base"* &&
         "$*" == *"inputs[revision]=$revision"* ]] || return 1
      test "$(git rev-parse origin/alpha-pending/123/production)" = "$revision" || return 1
      git push -q origin HEAD:production || return 1
      echo "$revision" > "$proof.dispatched"
      echo 555
      return ;;
    */actions/runs/555*) echo success; return ;;
  esac
  [[ "$*" == *"name=Tools verified production "* && "$*" == *"head_sha=$(git rev-parse HEAD) "* && "$*" == *"conclusion=success"* ]] || return 1
  [[ "$*" == *"external_id=$GITHUB_RUN_ID:$base "* ]] || return 1
  git rev-parse HEAD > "$proof"
}
curl() {
  case "$*" in
    *tools/harbor-tools.html*) git show "$base:index.html";;
    *tools/\?check=*) git show "$candidate:public-code/index.html" | bash scripts/render-home.sh;;
    *bid-manager/revision.txt*) git rev-parse "$candidate:bid-manager";;
    *lex-lean/revision.txt*) git rev-parse "$candidate:lex-lean";;
    *public-code/revision.txt*) git rev-parse "$candidate:public-code";;
    *public-code/*\?check=*)
      local path="${!#}"
      path="${path#*public-code/}"
      git show "$candidate:public-code/${path%%\?*}" ;;
    *bigboard/revision.txt*) git rev-parse "${board_ref:-$candidate}:bigboard";;
    *bigboard/*\?check=*)
      local path="${!#}"
      path="${path#*bigboard/}"
      git show "$candidate:bigboard/${path%%\?*}" ;;
  esac
}
sleep() { :; }
export candidate base
export -f gh curl sleep
if board_ref="$base" bash scripts/finish-alpha.sh production "$candidate" "$base"; then exit 1; fi
test ! -e "$proof"
test "$(git rev-parse origin/production)" = "$base"
bash scripts/finish-alpha.sh production "$candidate" "$base"
test "$(git rev-parse origin/production)" = "$(cat "$proof")"
test "$(cat "$proof")" = "$(cat "$proof.dispatched")"
test -z "$(git ls-remote origin refs/heads/alpha-pending/123/production)"
git diff --exit-code "$candidate" origin/production -- bid-manager lex-lean bigboard public-code
git diff --exit-code "$base" origin/production -- water-level
echo 'Unchecked push and stale Bigboard refused. Only the verified Alpha change advanced.'
