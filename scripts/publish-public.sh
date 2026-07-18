#!/usr/bin/env bash
#/ publish-public.sh — publish a fresh public snapshot of syntact.
#/
#/ Builds a single squashed commit from a source branch (default: develop),
#/ strips the credential-dependent CI workflows, and force-pushes it to the
#/ public mirror (Syntact-Labs/syntact main). The private repo and its history
#/ are never touched.
#/
#/ Usage:
#/   scripts/publish-public.sh [--source=<branch>] [--dry-run] [--yes]
#/
#/ Options:
#/   --source=<branch>  Source branch to snapshot (default: develop).
#/   --dry-run          Build and validate the snapshot, but do NOT push.
#/   --yes, -y          Skip the confirmation prompt before force-pushing.
#/   -h, --help         Show this help.
#/
#/ Env overrides: PUBLIC_REMOTE, PUBLIC_BRANCH.
#/
#/ The public mirror diverges from the source by exactly the removed private
#/ workflows; everything else is a verbatim snapshot. See CONTRIBUTING.md for
#/ the mirror contribution model. Requires SSH push access (HTTPS 403s here).
set -euo pipefail

PUBLIC_REMOTE="${PUBLIC_REMOTE:-git@github.com:Syntact-Labs/syntact.git}"
PUBLIC_BRANCH="${PUBLIC_BRANCH:-main}"
SOURCE_BRANCH="develop"
PRIVATE_WORKFLOWS=(
  .github/workflows/harness.yml
  .github/workflows/e2e.yml
  .github/workflows/e2e-live.yml
)

DRY_RUN=0
ASSUME_YES=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --yes | -y) ASSUME_YES=1 ;;
    --source=*) SOURCE_BRANCH="${arg#*=}" ;;
    -h | --help) grep '^#/' "$0" | sed 's|^#/ \{0,1\}||'; exit 0 ;;
    *) echo "Unknown argument: $arg (try --help)" >&2; exit 2 ;;
  esac
done

cd "$(git rev-parse --show-toplevel)"

# --- Preconditions -----------------------------------------------------------
if [[ -n "$(git status --porcelain)" ]]; then
  echo "✗ Working tree is dirty. Commit or stash before publishing." >&2
  exit 1
fi
if ! git show-ref --verify --quiet "refs/heads/${SOURCE_BRANCH}"; then
  echo "✗ Source branch '${SOURCE_BRANCH}' not found." >&2
  exit 1
fi

ORIG_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
TMP_BRANCH="publish-public-$$"

restore() {
  git checkout -q "$ORIG_BRANCH" 2>/dev/null || true
  git branch -D "$TMP_BRANCH" 2>/dev/null || true
}
trap restore EXIT

git checkout -q "$SOURCE_BRANCH"

# --- Build the squashed, workflow-trimmed snapshot ---------------------------
git checkout -q --orphan "$TMP_BRANCH"
git add -A
git rm -q --cached "${PRIVATE_WORKFLOWS[@]}" 2>/dev/null || true
rm -f "${PRIVATE_WORKFLOWS[@]}"

# --- Sanity gates ------------------------------------------------------------
bad="$(git ls-files | grep -Ei '\.(db|duckdb|sqlite|wal|shm)$|(^|/)\.env$' || true)"
if [[ -n "$bad" ]]; then
  echo "✗ Refusing to publish — sensitive/large files are tracked in the snapshot:" >&2
  echo "$bad" >&2
  exit 1
fi
remaining_wf="$(git ls-files .github/workflows/ | tr '\n' ' ' | sed 's/ $//')"
if [[ "$remaining_wf" != ".github/workflows/ci.yml" ]]; then
  echo "✗ Unexpected workflow set in snapshot (want only ci.yml): ${remaining_wf}" >&2
  exit 1
fi
if ! grep -q 'Syntact-Labs/syntact' package.json; then
  echo "✗ package.json does not point at Syntact-Labs/syntact." >&2
  exit 1
fi

git commit -q -m "syntact: public snapshot ($(date +%Y-%m-%d))"

echo "Snapshot built from '${SOURCE_BRANCH}':"
git --no-pager log --oneline -1 | sed 's/^/  /'
echo "  tracked files: $(git ls-files | wc -l | tr -d ' ')  |  workflows: ci.yml only"
echo "  divergence from ${SOURCE_BRANCH} (expect only the 3 private workflows):"
git --no-pager diff --stat "$SOURCE_BRANCH" HEAD | sed 's/^/  /'

TARGET="${PUBLIC_REMOTE} (${PUBLIC_BRANCH})"
if [[ "$DRY_RUN" == "1" ]]; then
  echo "✓ Dry run complete — NOT pushing. Would force-push to ${TARGET}."
  exit 0
fi

if [[ "$ASSUME_YES" != "1" ]]; then
  read -r -p "Force-push this snapshot to ${TARGET}? [y/N] " ans
  [[ "$ans" == "y" || "$ans" == "Y" ]] || { echo "Aborted."; exit 1; }
fi

git push -f "$PUBLIC_REMOTE" "HEAD:${PUBLIC_BRANCH}"
echo "✓ Published snapshot to ${TARGET}."
