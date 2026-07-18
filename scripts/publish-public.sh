#!/usr/bin/env bash
#/ publish-public.sh — publish a fresh public snapshot of syntact.
#/
#/ Builds a single squashed commit from a source branch (default: develop),
#/ strips the credential-dependent CI workflows, and force-pushes it to the
#/ public mirror (Syntact-Labs/syntact main). The private repo and its history
#/ are never touched.
#/
#/ Usage:
#/   scripts/publish-public.sh [--source=<branch>] [--tag=<name>] [--dry-run] [--yes]
#/
#/ Options:
#/   --source=<branch>  Source branch to snapshot (default: develop).
#/   --tag=<name>       Tag for the published snapshot (default: snapshot-YYYY-MM-DD).
#/                      Every publish is tagged; published tags are never moved.
#/   --dry-run          Build and validate the snapshot, but do NOT push.
#/   --yes, -y          Skip the confirmation prompt before force-pushing.
#/   -h, --help         Show this help.
#/
#/ Env overrides: PUBLIC_REMOTE, PUBLIC_BRANCH.
#/
#/ The public mirror diverges from the source by exactly the removed private
#/ workflows — this is now ENFORCED by a blocking gate, not merely asserted;
#/ everything else is a verbatim snapshot. Every snapshot is tagged so downstream
#/ consumers have a durable pin (public main is force-pushed, so a branch SHA is
#/ orphaned by the next publish and cannot be pinned). See CONTRIBUTING.md for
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
TAG_GIVEN=0
TAG_NAME=""
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --yes | -y) ASSUME_YES=1 ;;
    --source=*) SOURCE_BRANCH="${arg#*=}" ;;
    --tag=*) TAG_GIVEN=1; TAG_NAME="${arg#*=}" ;;
    -h | --help) grep '^#/' "$0" | sed 's|^#/ \{0,1\}||'; exit 0 ;;
    *) echo "Unknown argument: $arg (try --help)" >&2; exit 2 ;;
  esac
done

cd "$(git rev-parse --show-toplevel)"

# --- Tag name ----------------------------------------------------------------
# Read the date ONCE and reuse it for both the commit message and the tag, so the
# two can never disagree across a midnight boundary.
TODAY="$(date +%Y-%m-%d)"

# Copy the helper OUT of the working tree before anything checks out another branch.
# The divergence gate runs after `git checkout "$SOURCE_BRANCH"`, at which point the tree
# is the SOURCE branch's — which need not contain this helper at all (it does not on any
# branch predating task.133, and would not for `--source=<older-branch>`). Invoking it by
# repo-relative path there fails with MODULE_NOT_FOUND after the snapshot is already
# built. Snapshotting it to a temp dir keeps the script's own tooling independent of
# whichever tree it is currently snapshotting.
HELPERS_SRC="scripts/publish-public-helpers.ts"
if [[ ! -f "$HELPERS_SRC" ]]; then
  echo "✗ Missing helper: ${HELPERS_SRC}" >&2
  exit 2
fi
HELPERS_DIR="$(mktemp -d)"
HELPERS="${HELPERS_DIR}/publish-public-helpers.ts"
cp "$HELPERS_SRC" "$HELPERS"
# Interim trap so the temp dir is cleaned up if we exit before restore() is installed
# below (the tag-derivation and collision preconditions can all exit in that window).
trap 'rm -rf "$HELPERS_DIR"' EXIT

# `deriveTagName` lives in $HELPERS as the single implementation (there is no parallel
# copy of this logic in bash). Extract by the `TAG` prefix rather than taking stdout
# wholesale: a `node` shim can emit KBs of banner text to stdout before the real
# process runs, which a naive $(...) capture would swallow into the tag name.
if [[ "$TAG_GIVEN" == "1" ]]; then
  tag_out="$(node --experimental-strip-types "$HELPERS" derive-tag "$TODAY" "$TAG_NAME")" || {
    # Deliberately generic: the helper already wrote the specific reason to stderr, and
    # this path is reached for a missing node / unsupported Node / corrupt helper just as
    # much as for an empty --tag=. Naming one cause here misdiagnoses the others.
    echo "✗ Tag derivation failed — see the error above." >&2
    exit 2
  }
else
  tag_out="$(node --experimental-strip-types "$HELPERS" derive-tag "$TODAY")" || {
    echo "✗ Tag derivation failed — see the error above." >&2
    exit 2
  }
fi
# `|| true` is required, not defensive noise: under `set -euo pipefail` a non-matching grep
# fails the pipeline, which fails the assignment, which aborts the script — making the
# diagnostic immediately below unreachable dead code.
TAG_NAME="$(printf '%s\n' "$tag_out" | grep '^TAG	' | cut -f2- || true)"
if [[ -z "$TAG_NAME" ]]; then
  echo "✗ Could not derive a tag name (helper returned no TAG line)." >&2
  echo "  Check that ${HELPERS_SRC} exists and node is on PATH." >&2
  exit 2
fi
if ! git check-ref-format "refs/tags/${TAG_NAME}"; then
  echo "✗ Invalid tag name: ${TAG_NAME}" >&2
  exit 2
fi

# --- Preconditions -----------------------------------------------------------
if [[ -n "$(git status --porcelain)" ]]; then
  echo "✗ Working tree is dirty. Commit or stash before publishing." >&2
  exit 1
fi
if ! git show-ref --verify --quiet "refs/heads/${SOURCE_BRANCH}"; then
  echo "✗ Source branch '${SOURCE_BRANCH}' not found." >&2
  exit 1
fi

# Tag collisions are PRECONDITIONS: failing here costs nothing, failing after the
# snapshot is built wastes the build, and failing after the push is unrecoverable.
# Both checks sit inside `if` conditions so `set -e` does not abort on the normal
# not-found case. Deliberately also runs under --dry-run: a dry run that skips the
# collision check would not surface the very thing it is meant to preview.
if git ls-remote --exit-code --tags "$PUBLIC_REMOTE" "refs/tags/${TAG_NAME}" >/dev/null 2>&1; then
  echo "✗ Tag '${TAG_NAME}' already exists on ${PUBLIC_REMOTE}." >&2
  echo "  Published tags are immutable — moving one breaks every downstream pin." >&2
  echo "  Use --tag=<name> to publish under a different tag." >&2
  exit 1
fi
# The LOCAL check is not redundant with the remote one. After a partial push (snapshot
# pushed, tag push failed) the local tag deliberately survives while the remote never
# received it — so the remote check passes and, without this, the script would die at
# `git tag -a` AFTER the commit with a cryptic "already exists", and the trap would then
# delete the branch.
if git rev-parse -q --verify "refs/tags/${TAG_NAME}" >/dev/null; then
  echo "✗ Local tag '${TAG_NAME}' already exists." >&2
  echo "  If a previous publish pushed the snapshot but failed the tag push, recover with:" >&2
  echo "    git push ${PUBLIC_REMOTE} refs/tags/${TAG_NAME}" >&2
  echo "  Otherwise delete the stale local tag (git tag -d ${TAG_NAME}) or use --tag=<name>." >&2
  exit 1
fi

ORIG_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
TMP_BRANCH="publish-public-$$"

restore() {
  # `reset` + `-f` are required, not belt-and-braces. The sensitive-file and workflow
  # gates fire BEFORE `git commit`, so at that point the orphan branch has a fully staged
  # index; a plain `git checkout` refuses ("local changes would be overwritten"), and the
  # `|| true` then swallows the failure and leaves the operator stranded on the orphan
  # branch with every file staged. Discarding here is safe: the dirty-tree precondition
  # guaranteed a clean tree at entry, so everything being discarded is this script's own
  # construction.
  git reset -q 2>/dev/null || true
  git checkout -qf "$ORIG_BRANCH" 2>/dev/null || true
  git branch -D "$TMP_BRANCH" 2>/dev/null || true
  rm -rf "$HELPERS_DIR"
}
# Replaces the interim helper-cleanup trap above; restore() subsumes it.
# NOTE: no tag cleanup here — the local tag surviving this script is deliberate. It is
# what keeps the snapshot commit reachable once $TMP_BRANCH is deleted, and what makes
# the documented partial-push recovery (`git push <remote> refs/tags/<tag>`) possible.
trap restore EXIT

git checkout -q "$SOURCE_BRANCH"

# --- Build the squashed, workflow-trimmed snapshot ---------------------------
git checkout -q --orphan "$TMP_BRANCH"
git add -A
# `--ignore-unmatch` is load-bearing. Without it `git rm --cached` is ALL-OR-NOTHING across
# its pathspecs: one absent entry makes it remove nothing and exit 128, the old
# `2>/dev/null || true` swallowed that entirely, and all three workflows stayed staged —
# so the publish aborted at the workflow-set gate below with the misleading "Unexpected
# workflow set in snapshot". That made the deliberately non-blocking stale-allowlist
# warning (the MISSING path) unreachable in practice. Now an absent entry is tolerated
# here and surfaces as the intended warning at the divergence gate.
git rm -q --cached --ignore-unmatch "${PRIVATE_WORKFLOWS[@]}"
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

git commit -q -m "syntact: public snapshot (${TODAY})"

# Tag NOW, before any exit path can fire `trap restore EXIT` (which deletes $TMP_BRANCH —
# the snapshot commit's only other ref). Everything below this line can exit: the
# divergence gate, the dry-run branch, the confirmation prompt. Tagging first is what
# keeps the commit reachable after this script returns, which is the entire point.
# Under --dry-run we deliberately do NOT create the tag: a dry run must not leave a local
# tag behind, or the next real publish trips its own local-collision precondition.
if [[ "$DRY_RUN" != "1" ]]; then
  git tag -a "$TAG_NAME" -m "syntact public snapshot ${TODAY}" HEAD
fi

echo "Snapshot built from '${SOURCE_BRANCH}':"
git --no-pager log --oneline -1 | sed 's/^/  /'
echo "  tracked files: $(git ls-files | wc -l | tr -d ' ')  |  workflows: ci.yml only"
echo "  divergence from ${SOURCE_BRANCH} (expect only the 3 private workflows):"
git --no-pager diff --stat "$SOURCE_BRANCH" HEAD | sed 's/^/  /'

# --- Divergence gate ---------------------------------------------------------
# The snapshot must differ from the source branch by EXACTLY the private workflow
# deletions. This is the ONLY check that runs after `git checkout "$SOURCE_BRANCH"`,
# and therefore the only one that inspects the tree that actually ships. That makes it
# the only possible defence against a cross-branch .gitignore differential: the
# dirty-tree precondition evaluates the CURRENT branch's ignore rules, so a file ignored
# there but not on $SOURCE_BRANCH is invisible to `git status --porcelain`, survives the
# checkout, and is then swept in by `git add -A` under the source branch's ruleset.
expected_csv="$(IFS=,; printf '%s' "${PRIVATE_WORKFLOWS[*]}")"
divergence="$(git diff --name-only "$SOURCE_BRANCH" HEAD \
  | node --experimental-strip-types "$HELPERS" divergence "$expected_csv")"

# A MISSING entry means an allowlisted workflow was already absent from the source
# branch. Nothing private leaked, so this must not block the publish — but the allowlist
# is stale and must not rot silently.
missing="$(printf '%s\n' "$divergence" | grep '^MISSING	' | cut -f2- || true)"
if [[ -n "$missing" ]]; then
  echo "⚠ Warning — allowlisted paths absent from the snapshot diff (stale PRIVATE_WORKFLOWS?):" >&2
  while IFS= read -r p; do [[ -n "$p" ]] && echo "    $p" >&2; done <<< "$missing"
  echo "  These were already absent from ${SOURCE_BRANCH}; publishing anyway." >&2
fi

unexpected="$(printf '%s\n' "$divergence" | grep '^UNEXPECTED	' | cut -f2- || true)"
if [[ -n "$unexpected" ]]; then
  echo "✗ Refusing to publish — snapshot diverges from ${SOURCE_BRANCH} beyond the private workflows:" >&2
  while IFS= read -r p; do [[ -n "$p" ]] && echo "    $p" >&2; done <<< "$unexpected"
  echo "  Expected divergence (see PRIVATE_WORKFLOWS near the top of this script):" >&2
  printf '    %s\n' "${PRIVATE_WORKFLOWS[@]}" >&2
  echo "  If this is build output, add it to .gitignore. If it is intentional, extend PRIVATE_WORKFLOWS." >&2
  exit 1
fi

TARGET="${PUBLIC_REMOTE} (${PUBLIC_BRANCH})"
if [[ "$DRY_RUN" == "1" ]]; then
  echo "✓ Dry run complete — NOT pushing."
  echo "  Would force-push to ${TARGET} and tag it '${TAG_NAME}'."
  exit 0
fi

if [[ "$ASSUME_YES" != "1" ]]; then
  read -r -p "Force-push this snapshot to ${TARGET} as tag '${TAG_NAME}'? [y/N] " ans
  [[ "$ans" == "y" || "$ans" == "Y" ]] || { echo "Aborted."; exit 1; }
fi

git push -f "$PUBLIC_REMOTE" "HEAD:${PUBLIC_BRANCH}"

# Note: NO -f on the tag push. The collision was checked upfront; a failure here means
# something changed underneath us, and force-moving a published tag is exactly the
# pin-rot failure this tagging exists to prevent. The `if !` form is required — under
# `set -e` a bare failing `git push` would abort before the recovery message prints.
if ! git push "$PUBLIC_REMOTE" "refs/tags/${TAG_NAME}"; then
  echo "✗ Snapshot IS PUBLISHED but the tag push FAILED." >&2
  echo "  Public ${PUBLIC_BRANCH} now points at an untagged snapshot." >&2
  echo "  Recover with:  git push ${PUBLIC_REMOTE} refs/tags/${TAG_NAME}" >&2
  echo "  (the local tag survives this script — it is not deleted by the trap)" >&2
  exit 1
fi

echo "✓ Published snapshot to ${TARGET}, tagged '${TAG_NAME}'."
echo "  Downstream consumers should pin the tag, not ${PUBLIC_BRANCH}:"
echo "    git clone --branch ${TAG_NAME} --depth 1 <public-url>"
