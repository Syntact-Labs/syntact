#!/usr/bin/env bash
#
# sync-plans.sh — Stop hook: mirror plan-mode markdown into the repo.
#
# Claude Code writes plan-mode output to the GLOBAL ~/.claude/plans/ directory
# with a harness-generated name of the form:
#     <prompt-derived-slug>-<random-adjective>-<random-noun>.md
# The location and the random-word suffix are not configurable, and no
# plan-mode-specific hook event exists. This Stop hook (which fires at the end
# of every turn) syncs recently-written plans into the tracked .plans/ dir,
# renamed to drop the random suffix and add a 4-digit disambiguator:
#     d1-a-is-empirically-unsound-lively-candy.md  ->  d1-a-is-empirically-unsound-4821.md
#
# It is idempotent: a ledger of already-synced source filenames lives in
# .plans/.synced so a plan is imported exactly once. A time window bounds the
# initial backfill so the whole global history (incl. other projects) is not
# pulled in on first activation — only plans touched in the current session.
#
# Always exits 0; a sync hiccup must never fail the turn.

set -uo pipefail

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$PWD}"
SRC_DIR="${HOME}/.claude/plans"
DEST_DIR="${PROJECT_DIR}/.plans"
LEDGER="${DEST_DIR}/.synced"

# Only back-fill plans modified within this many minutes (covers an active
# session without importing unrelated historical plans). Override via env.
WINDOW_MINUTES="${PLAN_SYNC_WINDOW_MINUTES:-120}"

[ -d "$SRC_DIR" ] || exit 0
mkdir -p "$DEST_DIR"
touch "$LEDGER"

# Strip the trailing "-<word>-<word>" random suffix the harness appends.
standardise() {
  local base="$1"
  local stripped="${base%-*-*}"
  # Fallback: if there were not at least two trailing segments, keep as-is.
  [ -n "$stripped" ] && printf '%s' "$stripped" || printf '%s' "$base"
}

# 4-digit disambiguator, retried on the off chance of a destination collision.
fresh_name() {
  local slug="$1" n candidate
  for _ in 1 2 3 4 5; do
    n="$(printf '%04d' "$(( RANDOM % 10000 ))")"
    candidate="${slug}-${n}.md"
    [ -e "${DEST_DIR}/${candidate}" ] || { printf '%s' "$candidate"; return 0; }
  done
  printf '%s-%s.md' "$slug" "$$"
}

while IFS= read -r -d '' src; do
  fname="$(basename "$src")"
  # Skip if already imported.
  grep -Fxq "$fname" "$LEDGER" && continue
  base="${fname%.md}"
  dest_name="$(fresh_name "$(standardise "$base")")"
  if cp "$src" "${DEST_DIR}/${dest_name}" 2>/dev/null; then
    printf '%s\n' "$fname" >> "$LEDGER"
  fi
done < <(find "$SRC_DIR" -maxdepth 1 -name '*.md' -mmin "-${WINDOW_MINUTES}" -print0 2>/dev/null)

exit 0
