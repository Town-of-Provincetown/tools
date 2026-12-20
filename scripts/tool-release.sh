#!/usr/bin/env bash
set -euo pipefail
source_branch=development
case "$TOOL" in
  water-level) paths=(water-level) ;;
  harbormaster-forecast) paths=(harbormaster-forecast wind-and-tide) ;;
  both) paths=(harbormaster-forecast wind-and-tide water-level) ;;
  *) exit 2 ;;
esac
case "$TARGET" in
  development) test "$TOOL" = both ;;
  staging) test "$TOOL" != both ;;
  production) test "$TOOL" != both; source_branch=staging ;;
  *) exit 2 ;;
esac
root=https://town-of-provincetown.github.io/tools
api="repos/$GITHUB_REPOSITORY"
url() {
  if [[ $1 == production ]]; then echo "$root/"; else echo "$root/$1/"; fi
}
check_live() {
  local env=$1 ref=$2 path
  for path in "${paths[@]}"; do
    for file in index.html catalog-pin.json catalog.mjs; do
      if [[ $path == wind-and-tide && $file != index.html ]]; then continue; fi
      curl --fail --silent --show-error --retry 2 --max-time 15 "$(url "$env")$path/$file?run=$GITHUB_RUN_ID-$RANDOM" |
        cmp - <(git show "$ref:$path/$file")
    done
  done
}
browser() {
  for path in "${paths[@]}"; do
    if [[ $path != wind-and-tide ]]; then node scripts/check-tool.cjs "$(url "$1")" "$path"; fi
  done
}
validate_pr() {
  [[ $PR =~ ^[1-9][0-9]*$ ]]
  gh api "$api/pulls/$PR" | jq -e --arg target "$TARGET" --arg base "$BASE" --arg head "$HEAD_SHA" --arg repo "$GITHUB_REPOSITORY" '
    .state=="open" and .draft==false and .head.repo.full_name==$repo and
    .base.ref==$target and .base.sha==$base and .head.sha==$head' >/dev/null
  git fetch origin "refs/pull/$PR/head"
  test "$(git rev-parse FETCH_HEAD)" = "$HEAD_SHA"
  test "$(git show -s --format=%P "$HEAD_SHA")" = "$BASE"
  (
    export GIT_INDEX_FILE="$RUNNER_TEMP/expected-index"
    git read-tree "$BASE"
    git restore --source="$CANDIDATE" --staged -- "${paths[@]}"
    test "$(git write-tree)" = "$(git rev-parse "$HEAD_SHA^{tree}")"
  )
  if git diff --quiet "$BASE" "$HEAD_SHA"; then exit 1; fi
}
fresh() {
  test "$(git ls-remote origin "refs/heads/$source_branch" | cut -f1)" = "$CANDIDATE"
  test "$(git ls-remote origin "refs/heads/$TARGET" | cut -f1)" = "$BASE"
  if [[ $TARGET != development ]]; then validate_pr; fi
}
marker() { curl -fsS --max-time 12 "$root/publication.txt?check=$GITHUB_RUN_ID-$RANDOM"; }
run="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
hold=refs/tags/production-hold
case "$1" in
  select)
    CANDIDATE=$(git rev-parse "origin/$source_branch")
    if [[ -n ${EXPECTED:-} ]]; then test "$CANDIDATE" = "$EXPECTED"; fi
    BASE=$(git rev-parse "origin/$TARGET")
    HEAD_SHA=$CANDIDATE
    if [[ $TARGET != development ]]; then
      [[ $PR =~ ^[1-9][0-9]*$ ]]
      HEAD_SHA=$(gh api "$api/pulls/$PR" --jq .head.sha)
      validate_pr
    fi
    git ls-tree -r "$CANDIDATE" -- "${paths[@]}" | awk '$1 != "100644" {exit 1}'
    for path in "${paths[@]}"; do git cat-file -e "$CANDIDATE:$path/index.html"; done
    printf 'candidate=%s\nbase=%s\nhead=%s\n' "$CANDIDATE" "$BASE" "$HEAD_SHA" >> "$GITHUB_OUTPUT"
    echo "Testing $TOOL from $source_branch at $CANDIDATE for $TARGET (PR $PR)" >> "$GITHUB_STEP_SUMMARY"
    mkdir candidate
    git archive "$CANDIDATE" -- "${paths[@]}" | tar -xf - -C candidate
    ;;
  check)
    for path in "${paths[@]}"; do
      if [[ $path == wind-and-tide ]]; then continue; fi
      node --check "candidate/$path/catalog.mjs"
      node --test "candidate/$path/tests/"*.test.mjs
      node -e 'const html=require("fs").readFileSync(process.argv[1],"utf8");console.log(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1])' "candidate/$path/index.html" | node --input-type=module --check
    done
    if [[ $TOOL == water-level ]]; then
      node --test tests/*.test.mjs harbormaster-forecast/tests/*.test.mjs lex-lean/tests/*.test.mjs
      bash scripts/test-pages-recovery.sh
      bash scripts/test-tool-release.sh
    fi
    if [[ $TARGET != development ]]; then
      check_live "$source_branch" "$CANDIDATE"
      browser "$source_branch"
      echo "Verified $(url "$source_branch")$TOOL/ at $CANDIDATE. Recovery restores the verified previous static site. No database." >> "$GITHUB_STEP_SUMMARY"
    fi ;;
  assemble)
    bash scripts/pages-recovery.sh open
    fresh
    if [[ $TARGET != development ]]; then check_live "$source_branch" "$CANDIDATE"; fi
    bash scripts/assemble-alpha.sh development refs/tags/alpha-development bundles site
    dest=site/$TARGET
    if [[ $TARGET == production ]]; then
      dest=site
      check_live production "$BASE"
      browser production
      previous=$(marker)
      [[ $previous =~ ^[0-9]+-[0-9]+-[a-z]+$ ]]
      echo "PREVIOUS=$previous" >> "$GITHUB_ENV"
      cp -R site recovery
      echo "$run-restored" > recovery/publication.txt
    fi
    for path in "${paths[@]}"; do
      test -s "$dest/$path/index.html"
      rm -rf -- "$dest/$path"
    done
    git archive "$CANDIDATE" -- "${paths[@]}" | tar -xf - -C "$dest"
    echo "$run-$TARGET" > site/publication.txt ;;
  guard)
    fresh
    test "$(marker)" = "$PREVIOUS"
    git push origin "$HEAD_SHA:$hold" ;;
  confirm)
    # Keep the approved PR and the same Pages deployment. Retry only reads.
    if ! bash "$0" verify; then
      test "$TARGET" = production
      fresh
      test "$(git ls-remote origin "$hold" | cut -f1)" = "$HEAD_SHA"
      bash "$0" verify
    fi ;;
  verify|restored)
    expected=$TARGET
    ref=$CANDIDATE
    if [[ $1 == restored ]]; then expected=restored; ref=$BASE; fi
    for attempt in {1..20}; do
      if [[ $(marker) == "$run-$expected" ]]; then break; fi
      sleep 4
    done
    test "$(marker)" = "$run-$expected"
    check_live "$TARGET" "$ref"
    browser "$TARGET"
    test "$(marker)" = "$run-$expected" ;;
  merged)
    # A lost merge response must never trigger a second merge.
    test "$TARGET" = production
    merged=$(gh api "$api/pulls/$PR" | jq -er --arg head "$HEAD_SHA" --arg repo "$GITHUB_REPOSITORY" '
      select(.merged == true and .head.sha == $head and .head.repo.full_name == $repo and
             .base.ref == "production") | .merge_commit_sha')
    git fetch origin production
    test "$(git rev-parse FETCH_HEAD)" = "$merged"
    test "$(git show -s --format=%P "$merged")" = "$BASE $HEAD_SHA"
    git diff --quiet "$HEAD_SHA" "$merged"
    test "$(git ls-remote origin refs/heads/staging | cut -f1)" = "$CANDIDATE"
    test "$(git ls-remote origin "$hold" | cut -f1)" = "$HEAD_SHA"
    test "$(marker)" = "$run-production" ;;
  record)
    fresh
    if [[ $TARGET == development ]]; then
      git push --force-with-lease="refs/tags/checked-development:$(git rev-parse refs/tags/checked-development)" origin "$CANDIDATE:refs/tags/checked-development"
    else
      if [[ $TARGET == production ]]; then
        test "$(git ls-remote origin "$hold" | cut -f1)" = "$HEAD_SHA"
        test "$(marker)" = "$run-production"
      fi
      bash scripts/release-check.sh "$TARGET" "$HEAD_SHA"
      if ! gh api -X PUT "$api/pulls/$PR/merge" -f sha="$HEAD_SHA" -f merge_method=merge | jq -e '.merged==true'; then
        test "$TARGET" = production
        bash "$0" merged
        bash "$0" verify
        bash "$0" merged
      fi
    fi ;;
  failed)
    echo "::error::Production held. Review the failed run before resuming."
    test "$(git ls-remote origin "$hold"|cut -f1)" = "$HEAD_SHA"
    test "$(git ls-remote origin refs/heads/production|cut -f1)" = "$BASE"
    case "$(marker)" in
      "$PREVIOUS") check_live production "$BASE"; browser production ;;
      "$run-production") echo restore=true >> "$GITHUB_OUTPUT" ;;
      *) echo "::error::Unknown or newer publication"; exit 1 ;;
    esac ;;
  *) exit 2 ;;
esac
