---
id: task.133.plan
title: "Implementation Plan: Public snapshot tagging + publish divergence gate"
type: plan
task-ref: task.133.public-snapshot-tagging-and-publish-gate.md
---

# Implementation Plan: Public snapshot tagging + publish divergence gate

> Requirements and success criteria: [task.133.public-snapshot-tagging-and-publish-gate.md](task.133.public-snapshot-tagging-and-publish-gate.md)

## Overview

Two surgical edits to `scripts/publish-public.sh` — promote the advisory divergence print into a
blocking gate, and create/push an annotated `snapshot-YYYY-MM-DD` tag on the snapshot commit before
`trap restore EXIT` deletes the orphan branch — plus resolving ADR 0005 and the docs that describe
the flow. The script is ~113 lines; the net change is roughly +50 lines, plus a small TypeScript
helper module and its spec (see "Testing Approach").

**Line references below are against `scripts/publish-public.sh` at `develop` (`1d5963d`).**
Re-read the file before editing — Phase 1 and Phase 2 both touch the 92–112 region.

---

## Phase-by-Phase Implementation Guide

### Phase 1: Divergence gate

**Files to modify:**

- `scripts/publish-public.sh` — replace the advisory print at lines 97–98 with a blocking check.

**Current code (lines 94–98):**

```bash
echo "Snapshot built from '${SOURCE_BRANCH}':"
git --no-pager log --oneline -1 | sed 's/^/  /'
echo "  tracked files: $(git ls-files | wc -l | tr -d ' ')  |  workflows: ci.yml only"
echo "  divergence from ${SOURCE_BRANCH} (expect only the 3 private workflows):"
git --no-pager diff --stat "$SOURCE_BRANCH" HEAD | sed 's/^/  /'
```

Note this block sits **after** `git commit` (line 92), so `HEAD` is the snapshot commit. The gate
must run here — before the push, after the commit.

**Target code:**

```bash
# --- Divergence gate ---------------------------------------------------------
# The snapshot must differ from the source branch by EXACTLY the private workflow
# deletions. Anything else means working-tree contamination (git add -A on line 71
# sweeps untracked files) and must not reach the public repo.
expected_diff="$(printf '%s\n' "${PRIVATE_WORKFLOWS[@]}" | sort)"
actual_diff="$(git diff --name-only "$SOURCE_BRANCH" HEAD | sort)"
unexpected="$(comm -13 <(printf '%s\n' "$expected_diff") <(printf '%s\n' "$actual_diff"))"

if [[ -n "$unexpected" ]]; then
  echo "✗ Refusing to publish — snapshot diverges from ${SOURCE_BRANCH} beyond the private workflows:" >&2
  printf '    %s\n' $unexpected >&2
  echo "  Expected divergence (see PRIVATE_WORKFLOWS near the top of this script):" >&2
  printf '    %s\n' "${PRIVATE_WORKFLOWS[@]}" >&2
  echo "  If this is build output, add it to .gitignore. If it is intentional, extend PRIVATE_WORKFLOWS." >&2
  exit 1
fi
```

**Implementation notes:**

- **Use `comm -13`, not `grep -vxF`.** `comm` needs both inputs sorted (hence the `sort` on each);
  it yields lines present in `actual` but not `expected`, which is exactly the failure set. A
  `grep -vxF -f` alternative works but treats an empty pattern file as "match nothing", an
  easy-to-miss edge.
- **Only flag the `actual \ expected` direction.** `comm -23` (expected-but-missing) means a private
  workflow was *not* deleted — but line 83–86's existing `remaining_wf` check already catches that
  case precisely, so do not duplicate it here. If you decide to flag it anyway, make it a distinct
  message; do not conflate the two.
- **Keep the human-readable `diff --stat` print.** It is genuinely useful context on success and
  under `--dry-run`. Put it before the gate so it prints even when the gate then fails.
- **`process substitution` requires bash, not sh.** The shebang is already `#!/usr/bin/env bash`
  (line 1) and `AGENTS.md` invokes it as `bash scripts/publish-public.sh`. Safe.
- **`printf '    %s\n' $unexpected` is deliberately unquoted** to split on newlines into one line
  per path. If any path could contain spaces this breaks — git paths here are repo-relative and
  space-free, but if you prefer robustness use `while IFS= read -r p; do ... done <<< "$unexpected"`.

**Placement relative to `--dry-run`:** the gate must sit **above** the `if [[ "$DRY_RUN" == "1" ]]`
block at line 101, so a dry run exercises it. That is the whole point of a dry run.

---

### Phase 2: Snapshot tagging

**Files to modify:**

- `scripts/publish-public.sh` — argument parsing (lines 34–44), tag creation (after line 92), push
  (lines 100–112), and the `#/` help header (lines 9–18).

**Step 2a — argument parsing.** Current (lines 34–44):

```bash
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
```

Add:

```bash
TAG_NAME=""
...
    --tag=*) TAG_NAME="${arg#*=}" ;;
```

Then, after the loop, derive the default. **Read the date exactly once** — this same `TODAY` also
replaces the inline `$(date +%Y-%m-%d)` in the commit message on line 92, so the commit and tag can
never straddle midnight:

```bash
TODAY="$(date +%Y-%m-%d)"
TAG_NAME="${TAG_NAME:-snapshot-${TODAY}}"
```

Validate the tag name — a bad name fails at `git tag` with a cryptic error, and by then the snapshot
may already be pushed:

```bash
if ! git check-ref-format "refs/tags/${TAG_NAME}"; then
  echo "✗ Invalid tag name: ${TAG_NAME}" >&2
  exit 2
fi
```

**Step 2b — collision check.** Place this with the other **preconditions** (after line 56), not near
the push. It needs the network, so failing here costs the operator nothing; failing after the
snapshot is built wastes the build, and failing after the push is unrecoverable.

```bash
if git ls-remote --exit-code --tags "$PUBLIC_REMOTE" "refs/tags/${TAG_NAME}" >/dev/null 2>&1; then
  echo "✗ Tag '${TAG_NAME}' already exists on ${PUBLIC_REMOTE}." >&2
  echo "  Published tags are immutable — moving one breaks every downstream pin." >&2
  echo "  Use --tag=<name> to publish under a different tag." >&2
  exit 1
fi
```

`--exit-code` makes `ls-remote` return 2 when no ref matches, so the `if` is false for the clean
case. **This will fire today** if anyone re-publishes on 2026-07-18, since `snapshot-2026-07-18`
already exists on the remote — that is correct behaviour and a convenient live test.

**Also check the LOCAL tag — this is not redundant** (review.1 I1). Trace the partial-push failure
(Task §10 Medium Risk 3): the snapshot pushes, the tag push fails, and the local tag *deliberately*
survives. On a same-day re-run the remote check **passes** (the tag never reached the remote), and
the script then dies at `git tag -a` — after the commit, with a cryptic "tag already exists", and the
trap deletes the branch. Check both, in the preconditions:

```bash
if git rev-parse -q --verify "refs/tags/${TAG_NAME}" >/dev/null; then
  echo "✗ Local tag '${TAG_NAME}' already exists." >&2
  echo "  If a previous publish pushed the snapshot but failed the tag push, recover with:" >&2
  echo "    git push ${PUBLIC_REMOTE} refs/tags/${TAG_NAME}" >&2
  echo "  Otherwise delete the stale local tag (git tag -d ${TAG_NAME}) or use --tag=<name>." >&2
  exit 1
fi
```

Note `git rev-parse -q --verify` is inside the `if` condition, so `set -e` does not abort on the
(normal) not-found case.

> `set -e` note: the `git ls-remote` is inside an `if` condition, so a non-zero exit does not abort
> the script. Do not lift it out of the conditional.

**Step 2c — create the tag. This is the critical ordering.** Current lines 92–98:

```bash
git commit -q -m "syntact: public snapshot ($(date +%Y-%m-%d))"
```

Becomes:

```bash
git commit -q -m "syntact: public snapshot (${TODAY})"

# Tag NOW, before any exit path fires `trap restore EXIT` (which deletes
# $TMP_BRANCH — the snapshot commit's only other ref). The tag keeps the commit
# reachable after this script returns.
git tag -a "$TAG_NAME" -m "syntact public snapshot ${TODAY}" HEAD
```

Everything between here and the push (the divergence gate, the dry-run branch, the confirmation
prompt) can `exit`, and each of those paths fires the trap. Tagging first means the commit survives
all of them.

**Dry-run must not leave a local tag behind.** A dry run that creates a tag pollutes the local repo
and makes the *next* real publish's local `git tag` fail. Two options:

- *Preferred:* guard creation — `[[ "$DRY_RUN" == "1" ]] || git tag -a ...` — and have the dry-run
  branch print `would tag: ${TAG_NAME}`. The snapshot commit is then genuinely unreachable after a
  dry run, which is fine and matches today's behaviour.
- *Alternative:* always tag, and add `git tag -d "$TAG_NAME" 2>/dev/null || true` to `restore()`
  under the dry-run flag. More moving parts; prefer the first.

**Step 2d — push both refs.** Current lines 100–112:

```bash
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
```

Target:

```bash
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

# Note: NO -f on the tag push. Collision was checked upfront; a failure here means
# something changed underneath us, and force-moving a published tag is exactly the
# pin-rot failure this tagging exists to prevent.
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
```

The `if ! git push` form is required — under `set -e` a bare failing `git push` aborts before the
recovery message prints.

**Step 2e — help header.** Update the `#/` block so `--help` (line 41 greps these lines) documents
the new flag and behaviour:

```bash
#/   scripts/publish-public.sh [--source=<branch>] [--tag=<name>] [--dry-run] [--yes]
#/
#/ Options:
#/   --source=<branch>  Source branch to snapshot (default: develop).
#/   --tag=<name>       Tag for the published snapshot (default: snapshot-YYYY-MM-DD).
#/                      Every publish is tagged; published tags are never moved.
#/   --dry-run          Build and validate the snapshot, but do NOT push.
```

Also update the header prose (lines 20–22) — the "diverges by exactly the removed private workflows"
claim is now **enforced** rather than asserted, and worth saying so.

---

### Phase 3: ADR 0005 resolution

**File to modify:** `docs/architecture/decisions/adr.0005.public-distribution-model.md`

**Frontmatter (lines 1–8):**

```yaml
status: Accepted          # was: Proposed
date: 2026-07-13          # keep — this is the authored date
decided: 2026-07-18       # add
tags: [open-source, distribution, release-model, mirror, pinnability]   # drop `decision-pending`
```

**`## Status` (lines 12–16)** — replace wholesale:

```markdown
**Accepted — 2026-07-18. Option A (stay a mirror), with automated snapshot tagging as the required
mitigation.** Tagging is implemented in `scripts/publish-public.sh` by
[task.133](../../tasks/task.133.public-snapshot-tagging-and-publish-gate/task.133.public-snapshot-tagging-and-publish-gate.md).
```

**`## Context`** — append the pinnability argument. This is the substantive new content; the ADR
currently frames the mirror's costs entirely as *contributor-experience* costs (no release history,
no contributor graph, high-friction PRs) and never identifies the consumer-facing one:

```markdown
### Force-pushed snapshots are structurally unpinnable

The ceiling above is usually framed as a contributor-experience cost. There is a sharper,
consumer-facing one that this ADR originally missed:

Each publish builds a **fresh orphan commit** and force-pushes it to public `main`, which
**orphans the previous snapshot commit** — it becomes unreachable from any ref and is eventually
garbage-collected. A public branch SHA therefore **cannot serve as a durable pin**. Any downstream
project consuming syntact as a build input has its pin silently rot at the next publish.

This is not hypothetical. The Rebirth deployment pinned `e328697c`; that commit is now reachable
from neither remote — absent from public, and not an ancestor of private `develop`.

Tags are the mitigation, and this reframes them: under Option A, tags are not a nice-to-have for
contributor experience, they are **required** for anyone building syntact as a dependency. That
makes automating them in the publish script (rather than cutting them manually at milestones) the
load-bearing part of the decision.
```

**`## Recommendation (pending owner decision)` (line 69)** → rename to `## Decision` and rewrite:

- Item 1 (enable org Actions) — keep as-is, still outstanding.
- Item 2 (`v1.0.0` Release from `CHANGELOG.md`) — **reconcile.** Replace with: every publish is
  tagged `snapshot-YYYY-MM-DD` automatically; `--tag=<name>` remains available for a semver
  milestone when the `CHANGELOG.md` `[Unreleased]` roll is worth the ceremony. Dated tags were
  chosen because they are auto-derivable, which is what lets the script refuse to publish untagged.
- Item 3 (revisit Option B) — sharpen the trigger to: **revisit Option B if syntact starts taking
  outside contributions.** Contribution friction is the cost Option A cannot mitigate; the
  pinnability cost is now mitigated by tags, so it no longer argues for B. Keep the B2-preferred
  note and the task.112 gate.

**`## Consequences`** — add: under Option A + tags, downstream consumers pin tags, not `main`.
`main` remains a moving "latest snapshot" pointer.

**`## Related`** — add the task.133 link.

---

### Phase 4: Documentation

**File: `AGENTS.md`**

Line 66 command-table row — add the flag:

```markdown
| `npm run publish:public` | `bash scripts/publish-public.sh` — republishes the public mirror (see [Publishing to the public mirror](#publishing-to-the-public-mirror)). Supports `--dry-run`, `--yes`, `--source=<branch>`, `--tag=<name>`. |
```

"Publishing to the public mirror" section (line 78+) — the command block at lines 88–92 is unchanged
in form (the tag is automatic), but add after it:

```markdown
Every publish creates and pushes an annotated tag, `snapshot-YYYY-MM-DD` by default (override with
`--tag=<name>`). **Downstream consumers must pin the tag, not `main`** — each publish force-pushes a
fresh orphan commit, so a `main` SHA is orphaned by the next publish and cannot be a durable pin.
The current pinnable ref is `snapshot-2026-07-18`.

Published tags are never moved. Publishing twice in one day aborts on the tag collision; pass
`--tag=<name>` for the second publish.

The script also **hard-fails** if the snapshot diverges from the source branch beyond the three
private workflow deletions — most often untracked build output swept up by `git add -A`. Fix by
adding the path to `.gitignore`, not by bypassing the gate.
```

Also update lines 94–96, which describe the sanity gates, to include the divergence gate.

**File: `CHANGELOG.md`** — under `## [Unreleased]`:

```markdown
### Added

- **Public snapshot tagging** (task.133) — `npm run publish:public` now creates and pushes an
  annotated `snapshot-YYYY-MM-DD` tag with every published snapshot (`--tag=<name>` to override).
  Because each publish force-pushes a fresh orphan commit, a public `main` SHA is orphaned by the
  next publish and cannot be a durable pin; the tag gives downstream consumers an immutable ref.
  Publishing untagged is no longer possible, and published tags are never moved — a same-day
  collision aborts rather than force-updating the tag.

### Changed

- **Publish divergence check is now blocking** (task.133) — `scripts/publish-public.sh` previously
  printed the snapshot's divergence from the source branch for a human to eyeball, then published
  regardless. It now hard-fails on anything beyond the three private workflow deletions, so
  untracked working-tree output cannot reach the public repo.
```

---

## Key Patterns and References

- **`PRIVATE_WORKFLOWS` (lines 28–32) is the single source of truth.** It drives the deletion
  (72–73), the existing `remaining_wf` check (82–86), and now the divergence gate. Never introduce a
  second list.
- **Existing gate style** — the three current gates all follow `compute → test → echo "✗ ..." >&2 →
  exit 1`, messages prefixed `✗` and success `✓`. Match it exactly.
- **`PUBLIC_REMOTE` / `PUBLIC_BRANCH` env overrides (lines 25–26)** already exist and are the seam
  the integration tests use — point `PUBLIC_REMOTE` at a local bare repo. No new test seam needed.
- **`set -euo pipefail` (line 23)** — every command that may legitimately fail must be inside an
  `if`, or end in `|| true`. This bites at `git ls-remote` (collision check) and `git push` (tag
  push); both are handled above.
- **`restore()` (lines 61–64)** already swallows its own failures with `|| true`. Do not add tag
  cleanup to it unless you take the "always tag then delete on dry-run" alternative in Step 2c.
- **Related prior art:** task.126 (`7bd956c`) added `coverage/` to `.gitignore` — the reactive fix
  for one instance of the leak this gate catches generally.

---

## Testing Approach

**No bash test harness exists in this repo.** `scripts/*.spec.ts` (`clarification-prompt`,
`lite-mode`, `registry-sync`) are TypeScript specs run under `--experimental-strip-types` via
`npm test`. Do not add bats for this.

**Decided (review.1 Q3): extract the pure logic and unit-test it, PLUS local-bare-repo verification.**
The earlier draft of this plan recommended manual verification only; that was overridden. Both pieces
of logic are genuinely pure, so the extraction is clean:

```ts
// scripts/publish-public-helpers.ts
export function deriveTagName(explicit: string | undefined, today: string): string
export function unexpectedDivergence(expected: string[], actual: string[]): string[]
```

Bash invokes it via `node --experimental-strip-types` (the runner `npm test` already uses), passing
`git diff --name-only` output on stdin. `scripts/publish-public-helpers.spec.ts` covers both and must
clear the 95% line floor. **Spec filename**: 1:1 with its source basename, per every other spec in
`scripts/` — not `publish-public.spec.ts`, which would imply a non-existent `publish-public.ts`
(review.2 I1).

**Non-negotiable constraint:** the helper is the **single implementation**. Do not leave the `comm`
pipeline in bash *and* write a TS copy for the spec to exercise — that is two sources of truth and
the tests would prove nothing, the same failure mode this plan warns about for `PRIVATE_WORKFLOWS`.
If the extraction turns out to be uglier than the bash, say so in the implementation report rather
than quietly shipping a parallel copy.

Everything where the real risk lives — tag lifecycle vs `trap restore EXIT`, push ordering,
collision aborts, the divergence gate end-to-end — is **not** extractable and is still verified by
the bare-repo script below.

**The verification script** (run from a scratch dir, not the repo):

```bash
# 1. Local bare remote — no network, no risk to the real mirror
BARE=$(mktemp -d)/public.git
git init --bare -q "$BARE"

# 2. Full publish against it
PUBLIC_REMOTE="$BARE" bash scripts/publish-public.sh --yes

# 3. THE critical assertion — did the tag survive `trap restore EXIT`?
git rev-parse --verify "snapshot-$(date +%Y-%m-%d)^{commit}"   # must resolve locally
git -C "$BARE" ls-remote --tags .                              # must list the tag
git -C "$BARE" rev-parse "snapshot-$(date +%Y-%m-%d)^{commit}" # must equal main

# 4. Collision — second same-day publish must abort
PUBLIC_REMOTE="$BARE" bash scripts/publish-public.sh --yes     # expect exit 1 (remote collision)
PUBLIC_REMOTE="$BARE" bash scripts/publish-public.sh --yes --tag=alt   # expect exit 0

# 4b. LOCAL collision — simulate the partial-push recovery state (review.1 I1):
#     a local tag exists that the remote does not have.
BARE2=$(mktemp -d)/public.git && git init --bare -q "$BARE2"
PUBLIC_REMOTE="$BARE2" bash scripts/publish-public.sh --yes --tag=local-probe   # expect exit 0
git push --delete "$BARE2" refs/tags/local-probe        # remote loses it; local keeps it
PUBLIC_REMOTE="$BARE2" bash scripts/publish-public.sh --yes --tag=local-probe
#   expect exit 1 from the LOCAL check, in the preconditions, naming the recovery command
#   — NOT a cryptic `git tag -a` failure after the commit.

# 5. Divergence gate — MUST use a cross-branch .gitignore differential.
#    DO NOT just `touch dist-junk.txt`: an un-ignored untracked file is caught by the
#    line-49 dirty-tree precondition (`git status --porcelain` lists it as `?? path`),
#    so the script exits 1 WITHOUT EVER REACHING THE GATE — a false pass.
#    The gate is the only check that runs after `git checkout $SOURCE_BRANCH`, so the
#    only way to reach it is to hide the file from the precondition's ignore rules:
git checkout -b gate-probe                    # a branch whose .gitignore ignores the file
printf 'probe-junk.txt\n' >> .gitignore
git commit -qam "probe: ignore probe-junk.txt"
touch probe-junk.txt
git status --porcelain                        # MUST be empty — precondition will pass
PUBLIC_REMOTE="$BARE" bash scripts/publish-public.sh --dry-run
#   expect exit 1 from the DIVERGENCE GATE (not the precondition), naming probe-junk.txt
#   — develop's .gitignore does not cover it, so `git add -A` sweeps it after the checkout.
#   Confirm the message is the "✗ Refusing to publish — snapshot diverges" one.
rm probe-junk.txt && git checkout -q develop && git branch -qD gate-probe

# 6. Dry run leaves no local tag
PUBLIC_REMOTE="$BARE" bash scripts/publish-public.sh --dry-run --tag=dryrun-probe
git rev-parse --verify dryrun-probe 2>/dev/null && echo "FAIL: dry run created a tag"

# 7. Existing gates still fire
#    (in a scratch clone) touch .env && expect the sensitive-file gate to abort
```

**Clean up local tags** created by step 2/4 before finishing — they are scratch artefacts, not
something to commit or push to `origin`.

**Live collision check (free, zero-risk):** `snapshot-2026-07-18` already exists on the real remote,
so `git ls-remote --exit-code --tags git@github.com:Syntact-Labs/syntact.git refs/tags/snapshot-2026-07-18`
exercises the collision-detection command against reality without publishing anything.

**Do NOT run `bash scripts/publish-public.sh` against the real `PUBLIC_REMOTE` during
implementation.** It force-pushes to a public repo. A fresh, clean snapshot was already published on
2026-07-18; there is nothing to re-publish. Verification uses the bare-repo override throughout.

**Pre-PR gates:** `npm run lint`, `npm run format:check`, `npm run typecheck`,
`npm run test:coverage`, `npm run sync-registry -- --check`, and `bash -n scripts/publish-public.sh`.
Keep `task-registry.md` scoped to task 133 only.
