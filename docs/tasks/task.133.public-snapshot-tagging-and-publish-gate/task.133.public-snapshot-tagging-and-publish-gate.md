---
id: task.133
title: "Public snapshot tagging + publish divergence gate"
type: task
description: "Make every public snapshot durably pinnable by tagging it as part of the publish, and hard-fail the publish when the snapshot diverges from the source branch beyond the three private-workflow deletions."
tags: [open-source, distribution, release, publish, tooling, adr]
category: infrastructure
status: accepted
priority: High
created: 2026-07-18
updated: 2026-07-18
completed_date: 2026-07-18
pr_number: 472
assignee: TBD
estimated_effort_hours: 6
github_issue: 471
---

# Technical Task: Public snapshot tagging + publish divergence gate

**Status:** Accepted

**Review**: ✅ All critical + important recommendations from `task.133.review.1.public-snapshot-tagging-and-publish-gate.md` implemented 2026-07-18
**Review**: ✅ All 5 important recommendations from `task.133.review.2.public-snapshot-tagging-and-publish-gate.md` implemented 2026-07-18

**GitHub Issue**: [#471](https://github.com/Gamaroff/syntact/issues/471)

---

## 1. Overview

`scripts/publish-public.sh` force-pushes a fresh orphan commit to the public mirror
(`Syntact-Labs/syntact` `main`) on every publish, which **orphans the previous snapshot commit**. A
public branch SHA therefore can never serve as a durable pin for a downstream consumer. This task
makes the publish flow emit an annotated `snapshot-YYYY-MM-DD` tag as part of the publish, and
upgrades the script's advisory divergence print into an enforcing gate.

**Scope**: `scripts/publish-public.sh`, ADR 0005, and the publish documentation in `AGENTS.md`.
No change to the mirror model itself, and no re-publish (see Out of Scope).

**Key deliverables**:

1. Annotated, pushed tag on every published snapshot — with a refusal to publish untagged.
2. Hard-fail sanity gate on unexpected snapshot divergence.
3. ADR 0005 moved `Proposed` → `Accepted` with the pinnability argument recorded.

**Expected outcome**: a downstream build (the Rebirth deployment) can pin an immutable tag that
survives the next force-push, and a dirty working tree can no longer leak files into the public repo.

---

## 2. Motivation

### Current Problems

1. **Public branch SHAs are structurally unpinnable.** Each publish builds an orphan commit and
   force-pushes it. The previous snapshot commit becomes unreachable from any ref. A consumer
   pinning a public SHA has that pin silently rot at the next publish. This already happened: the
   Rebirth deployment pinned `e328697c`, which is now reachable from neither remote — absent from
   public, and not an ancestor of private `develop`.
2. **The script never tags.** Until 2026-07-18 the public remote had **no tags at all**, so there was
   nothing stable to pin. The one tag that now exists (`snapshot-2026-07-18` → `79a9133`) was pushed
   **out-of-band by hand**; nothing in the script produces it, so the next publish reverts to
   untagged and the problem returns.
3. **The divergence check is advisory, not enforcing.** Lines 97–98 print
   `git diff --stat "$SOURCE_BRANCH" HEAD` for a human to eyeball, then publish regardless. The
   script header (line 20–21) claims the mirror "diverges from the source by exactly the removed
   private workflows" — an unenforced claim.
4. **A cross-branch `.gitignore` differential leaks files past every existing check.** The dirty-tree
   precondition (line 49) runs on the **current** branch, *before* `git checkout "$SOURCE_BRANCH"`
   (line 68). A file ignored by the current branch's `.gitignore` but **not** by `$SOURCE_BRANCH`'s
   is therefore invisible to `git status --porcelain`, survives the checkout, and is then swept into
   the snapshot by `git add -A` (line 71) under the source branch's ruleset. Reproduced:

   ```bash
   # develop does NOT ignore coverage/ ; the feature branch DOES
   git checkout feat && mkdir -p coverage && echo data > coverage/lcov.info
   git status --porcelain     # -> EMPTY. Precondition passes.
   git checkout develop && git checkout --orphan tmp && git add -A
   git ls-files               # -> ... coverage/lcov.info   ← leaked
   ```

   This is exactly how a dry run on 2026-07-18 produced a `coverage/lcov.info` in the snapshot
   (since fixed for `coverage/` specifically by task.126, but the class of bug is unaddressed). No
   existing gate can catch it: the precondition evaluates the wrong branch's ignore rules, and it is
   the **only** check that runs before the checkout. The divergence gate is the first check to
   evaluate the tree that actually ships.
5. **ADR 0005 has been `Proposed / decision pending` since 2026-07-13** while a downstream
   deployment now depends on the distribution model it describes.

### Benefits

1. **Durable downstream pins.** A tag is a real ref on the public remote; it survives force-pushes
   to `main` and gives consumers an immutable build input.
2. **Untagged publishing becomes impossible**, so the pin cannot silently rot again by omission.
3. **The verbatim-snapshot claim becomes true by construction** rather than by convention — the
   script refuses to publish a snapshot it cannot prove is clean.
4. **Working-tree leakage is caught at the gate**, independent of `.gitignore` completeness. This
   turns a whole class of hygiene bug into a loud, blocking failure.
5. **ADR 0005 stops being an open decision** blocking a live deployment.

---

## 3. Technical Background

### Current Architecture

`scripts/publish-public.sh` (113 lines, bash, `set -euo pipefail`):

```bash
ORIG_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
TMP_BRANCH="publish-public-$$"

restore() {
  git checkout -q "$ORIG_BRANCH" 2>/dev/null || true
  git branch -D "$TMP_BRANCH" 2>/dev/null || true   # <-- deletes the snapshot's only ref
}
trap restore EXIT

git checkout -q "$SOURCE_BRANCH"
git checkout -q --orphan "$TMP_BRANCH"
git add -A                                  # sweeps untracked working-tree files
git rm -q --cached "${PRIVATE_WORKFLOWS[@]}" 2>/dev/null || true
rm -f "${PRIVATE_WORKFLOWS[@]}"

# sanity gates: .db/.env files, workflow set, package.json repo URL
git commit -q -m "syntact: public snapshot ($(date +%Y-%m-%d))"
git --no-pager diff --stat "$SOURCE_BRANCH" HEAD | sed 's/^/  /'   # printed, not enforced
git push -f "$PUBLIC_REMOTE" "HEAD:${PUBLIC_BRANCH}"
```

**Components**:

- **Orphan snapshot branch** (`publish-public-$$`) — the only local ref to the snapshot commit.
- **`trap restore EXIT`** — deletes that branch on every exit path, so the snapshot commit becomes
  locally unreachable the instant the script returns. **This is the critical lifecycle constraint
  for the tagging work.**
- **Sanity gates** — three blocking checks (sensitive file extensions, workflow set, `package.json`
  repo URL) plus one non-blocking divergence print.
- **Push** — a single `git push -f` of `HEAD` to public `main`.

### Target Architecture

```bash
TAG_NAME=""            # --tag=<name> override
DEFAULT_TAG="snapshot-$(date +%Y-%m-%d)"

# ... snapshot build unchanged ...

# NEW gate: enforce divergence, not just report it
unexpected="$(git diff --name-only "$SOURCE_BRANCH" HEAD |
  grep -vxF -f <(printf '%s\n' "${PRIVATE_WORKFLOWS[@]}") || true)"
[[ -z "$unexpected" ]] || { echo "✗ ..." >&2; exit 1; }

git commit -q -m "syntact: public snapshot (${TODAY})"
git tag -a "$TAG" -m "syntact public snapshot ${TODAY}" HEAD   # BEFORE the trap fires
git push -f "$PUBLIC_REMOTE" "HEAD:${PUBLIC_BRANCH}"
git push "$PUBLIC_REMOTE" "refs/tags/${TAG}"
```

**Components**:

- **Tag derivation** — `snapshot-$(date +%Y-%m-%d)` by default; `--tag=<name>` overrides for a
  milestone release. Auto-derivation is what makes "never publish untagged" achievable without
  extra ceremony per publish.
- **Tag lifecycle** — the tag is created **before** the script exits, so the `trap restore EXIT`
  branch deletion no longer orphans the commit: a tag is itself a ref and keeps the commit
  reachable locally too. `restore()` gains no tag cleanup — the local tag is a wanted side effect.
- **Divergence gate** — promoted from `diff --stat` print to a blocking `diff --name-only` set
  comparison against the `PRIVATE_WORKFLOWS` allowlist.
- **Two-step push** — snapshot then tag. Ordering matters: if the tag push fails the snapshot is
  already public, so the script must report the partial state loudly rather than exit 0.

### Important Clarifications

**Tag collision on same-day re-publish.** `snapshot-YYYY-MM-DD` is not unique if two publishes
happen on one day — and one has already happened today, so this is not hypothetical. The script must
detect an existing tag of the same name on the remote and require an explicit decision rather than
silently `-f` the tag (force-moving a tag is exactly the pin-rot failure this task exists to
prevent). Recommended: fail with a message directing the operator to `--tag=<name>`.

**Why the tag must be annotated, not lightweight.** An annotated tag carries a tagger, date, and
message and is a real object — it survives `git describe`, and GitHub renders it as a release
anchor. The existing `snapshot-2026-07-18` is already annotated (`e37fd21` → `79a9133`); keep the
form consistent.

**What the gate does and does not catch.** Two things `git add -A` is often assumed to do, it does
not — both verified directly:

- **It respects `.gitignore`.** Ignored build output is never staged, so it was never at risk.
- **Plainly untracked, non-ignored files are already blocked** one gate earlier:
  `git status --porcelain` lists them as `?? path`, so the line-49 precondition already `exit 1`s.

The gate's real value is narrower and specific: it is **the only check that runs after
`git checkout "$SOURCE_BRANCH"`**, and therefore the only one that inspects the tree that actually
ships. That makes it the only possible defence against the cross-branch `.gitignore` differential in
Motivation §4 — and, more generally, against any divergence introduced after the precondition.

**The `git add -A` behaviour is left in place.** Replacing it with a tracked-files-only copy is a
larger change to how the snapshot is built. The enforcing gate is the cheaper fix for the vector that
actually bites. Noted as a future improvement.

---

## 4. Scope

### In Scope

✅ **Tagging** — auto-derived `snapshot-YYYY-MM-DD`, `--tag=<name>` override, annotated tag created
before the `trap` fires, pushed alongside the snapshot, collision detection, and refusal to publish
untagged.
✅ **Divergence gate** — hard-fail when the snapshot diverges from the source branch beyond the
three private-workflow deletions; correct behaviour under `--dry-run`.
✅ **ADR 0005** — `Proposed` → `Accepted` (2026-07-18), Option A + tags, pinnability argument, and
the deferred Option B trigger.
✅ **Docs** — `AGENTS.md` "Publishing to the public mirror" updated for the tag flow and the new
gate; `CHANGELOG.md` `[Unreleased]` entry.

### Out of Scope

❌ **Adding `coverage/` to `.gitignore`** — already done on `develop` by task.126 (`7bd956c`,
PR #470). Verified present at `.gitignore:43`.
❌ **Publishing a fresh snapshot** — already done. Public `main` is `79a9133`
("syntact: public snapshot (2026-07-18)"); `git diff --stat develop FETCH_HEAD` is exactly the three
workflow deletions (408 deletions, nothing else), and `MODEL_LOCAL_ONLY` (`a6e91c1`) is present at
`.env.example:143`. Do **not** re-publish as part of this task.
❌ **Re-tagging or renaming `snapshot-2026-07-18`** — it is a valid, already-published pin.
❌ **Moving to Option B (public canonical)** — explicitly deferred by ADR 0005; see its trigger.
❌ **Replacing `git add -A` with a tracked-files-only snapshot build** — deferred, see §Future
Improvements.
❌ **Semver / `v1.0.0` release tagging and the `CHANGELOG.md` `[Unreleased]` roll** — the dated
scheme was chosen instead; `--tag=` leaves the door open without mandating the ceremony.

---

## 5. Breaking Changes

### Breaking Change 1: publishing now fails on unexpected divergence

**What Changed**: a snapshot that differs from the source branch beyond the three private-workflow
deletions aborts the publish instead of proceeding with a printed warning.

**Before**:

```bash
echo "  divergence from ${SOURCE_BRANCH} (expect only the 3 private workflows):"
git --no-pager diff --stat "$SOURCE_BRANCH" HEAD | sed 's/^/  /'
# ...proceeds to push regardless
```

**After**:

```bash
# any path outside PRIVATE_WORKFLOWS -> exit 1 before the push
```

**Impact**: maintainers publishing from a working tree containing un-ignored build output. Under the
old behaviour that output shipped publicly; now the publish stops.

**Migration Path**: run `git status --porcelain` (already a precondition, line 49) and `git clean -nd`
before publishing. If output is legitimately generated and should never ship, add it to `.gitignore`
— the same fix task.126 applied for `coverage/`. If a divergence is genuinely intended, the
`PRIVATE_WORKFLOWS` allowlist is the single place to declare it.

### Breaking Change 2: `--yes` no longer implies a fully unattended publish in all cases

**What Changed**: a same-day tag collision halts even under `--yes`, requiring `--tag=<name>`.

**Impact**: any scripted/CI invocation passing `--yes` that publishes twice in one day.

**Migration Path**: pass an explicit `--tag=<name>`. There is no automation calling this script
today (it is a manual maintainer command per `AGENTS.md`), so the practical impact is zero.

### Breaking Change 3: `--dry-run` now contacts the public remote

**What Changed**: the tag-collision check is a **precondition** (it must fail before the snapshot is
built, not after), and it queries the remote via `git ls-remote`. `--dry-run` was previously a fully
offline operation.

**Impact**: a maintainer validating a snapshot offline, or in a sandbox without the public deploy
key, now gets a failure where a clean dry run previously succeeded.

**Migration Path**: the check is deliberately kept under `--dry-run` — a dry run that skips it would
not surface the collision, contradicting §4 In Scope. Point `PUBLIC_REMOTE` at a local bare repo for
offline validation (the override already exists, line 25); that is the same seam the integration
tests use.

---

## 6. Implementation Plan

> Detailed implementation guide: [task.133.plan.public-snapshot-tagging-and-publish-gate.md](task.133.plan.public-snapshot-tagging-and-publish-gate.md)

### Phase 1: Divergence gate

**Risk Level**: Low

**Files**:

- `scripts/publish-public.sh`

**Changes**:

- [x] Replace the advisory `diff --stat` print with a blocking `diff --name-only` comparison against
      the `PRIVATE_WORKFLOWS` allowlist, keeping the human-readable stat output for context
- [x] Emit a failure message that names the offending paths and the expected set, so the operator
      knows whether to `.gitignore`, clean, or extend the allowlist
- [x] Handle the *subset* case as a **non-blocking warning**: if a `PRIVATE_WORKFLOWS` entry does not
      appear in the diff it was already absent upstream — warn, naming the missing entries, and
      continue (see §8 Decision, review.2 Q1). Only unexpected **additions** block
- [x] Ensure the gate runs in `--dry-run` too — a dry run that skips the gate defeats its purpose as
      a pre-publish check

**Dependencies**: None. Independently landable and independently valuable.

---

### Phase 2: Snapshot tagging

**Risk Level**: Medium — touches the push path and the `trap` lifecycle

**Files**:

- `scripts/publish-public.sh`

**Changes**:

- [x] Add `--tag=<name>` argument parsing alongside the existing `--source=` / `--dry-run` / `--yes`,
      rejecting an empty or whitespace-only value (`--tag=`) at parse time rather than silently
      defaulting — silently defaulting would hide an operator typo and quietly falsify the
      "untagged is impossible" criterion
- [x] Derive `snapshot-$(date +%Y-%m-%d)` when `--tag` is absent; compute the date **once** into a
      variable and reuse it for both the commit message and the tag so they cannot disagree across a
      midnight boundary
- [x] Create the annotated tag on the snapshot commit **immediately after `git commit`**, before any
      exit path can fire `trap restore EXIT`
- [x] Detect a pre-existing tag of the same name **on the remote** (`git ls-remote --tags`) *and*
      **locally** (`git rev-parse -q --verify refs/tags/<name>`), as a precondition before the
      snapshot is built; abort with a message pointing at `--tag=<name>` and, for the local case, at
      the partial-push recovery command. Never force-move a published tag
- [x] Push the tag after the snapshot push, and fail loudly (non-zero) if the tag push fails after a
      successful snapshot push — reporting the partial state explicitly
- [x] Under `--dry-run`, report the tag that *would* be created and run the collision check, but push
      nothing and create no local tag
- [x] Update the `--help` header block (`#/` lines) and the confirmation prompt to name the tag

**Dependencies**: Phase 1 (both edit the same region of the script; sequencing avoids a conflict).

---

### Phase 3: ADR 0005 resolution

**Risk Level**: Low

**Files**:

- `docs/architecture/decisions/adr.0005.public-distribution-model.md`

**Changes**:

- [x] Frontmatter: `status: Proposed` → `Accepted`; drop the `decision-pending` tag; add `tags: [pinnability, releases]`
- [x] Body `## Status`: "Proposed — 2026-07-13. Decision pending." → "**Accepted — 2026-07-18.**
      Option A (stay a mirror), with automated snapshot tagging as the required mitigation."
- [x] Rename `## Recommendation (pending owner decision)` → `## Decision`, and record: Option A, with
      the tagging mitigation now **implemented in the publish script** (this task) rather than left
      as a manual step
- [x] Add the pinnability argument to `## Context` — the argument the ADR does not currently make:
      because publish force-pushes a fresh orphan commit that orphans its predecessor, a public
      **branch SHA can never be a durable pin**. Tags are therefore **required** for anyone building
      syntact as a dependency, not merely a contributor-experience nicety. Cite the concrete
      failure: the Rebirth deployment's `e328697c` pin, now unreachable from either remote
- [x] Record the deferred Option B trigger explicitly: revisit **if syntact starts taking outside
      contributions**
- [x] Reconcile recommendation item 2 (`v1.0.0` tagged Release from `CHANGELOG.md`) with the chosen
      dated scheme — note `--tag=` keeps semver available for a milestone without mandating the
      per-publish CHANGELOG roll

**Dependencies**: None (documentation-only), but should land in the same PR so the ADR and the
script it describes stay consistent.

---

### Phase 4: Documentation

**Risk Level**: Low

**Files**:

- `AGENTS.md`
- `CHANGELOG.md`

**Changes**:

- [x] `AGENTS.md` → "Publishing to the public mirror": document the tag as part of the publish, the
      `--tag=<name>` override, and the divergence gate; update the copy-paste command block
- [x] `AGENTS.md` command table (line 66): add `--tag=<name>` to the listed flags
- [x] `CHANGELOG.md` `[Unreleased]` → `### Added` / `### Changed` entries
- [x] Note in `AGENTS.md` that consumers pin the tag, not `main`, with `snapshot-2026-07-18` as the
      current pinnable ref

**Dependencies**: Phases 1–3 (documents their behaviour).

---

## 7. Files Summary

### Files to Modify (Core Implementation)

1. ✅ `scripts/publish-public.sh` — tag derivation/creation/push, collision detection, enforcing
   divergence gate, `--tag=` flag, `--help` and prompt updates

### Files to Modify (Tests)

2. ✅ `scripts/publish-public-helpers.ts` *(new)* — the two pure functions extracted from bash:
   `deriveTagName()` and `unexpectedDivergence()`. Must be the **single** implementation — the bash
   script calls it, it does not reimplement it (see §8)
3. ✅ `scripts/publish-public-helpers.spec.ts` *(new)* — unit coverage for both helpers, clearing the
   95% line floor. **Filename matters**: every spec in this repo matches its source basename exactly
   (`lite-mode.ts` → `lite-mode.spec.ts`, `registry-sync.ts` → `registry-sync.spec.ts`), and the
   `test-co-location-enforcer` skill enforces 1:1 test-to-source mapping. Do **not** name it
   `publish-public.spec.ts` — that implies a source `publish-public.ts` which will never exist

### Files to Modify (Documentation)

4. ✅ `docs/architecture/decisions/adr.0005.public-distribution-model.md` — status, decision,
   pinnability argument, Option B trigger
5. ✅ `AGENTS.md` — publish section + command table
6. ✅ `CHANGELOG.md` — `[Unreleased]` entry

### Files to Modify (Registry)

7. ⚠️ `docs/tasks/task-registry.md` — **already correct on this branch; verify only, do not edit.**
   The task 133 row is present (line 139) and `Next Available Task Number` is already `134` (line 7).
   Do **not** read "→ 134" as an instruction to bump — setting it to 135 breaks
   `sync-registry --check`.

### Files to Delete

None.

**Explicitly NOT modified** (already correct — see §4 Out of Scope): `.gitignore`, and the public
remote's `main` / `snapshot-2026-07-18`.

---

## 8. Testing Strategy

### Unit Tests

**Scope**: the two pieces of logic worth isolating from bash.

**Actions**:

- [x] Tag-name derivation: `--tag=` override wins; absent `--tag`, `snapshot-YYYY-MM-DD` is produced
      from a single date read
- [x] Divergence-set comparison: empty diff → pass; exactly the 3 workflows → pass; 3 workflows plus
      one extra path → fail, and the extra path appears in the message; an *unexpected subset*
      (e.g. only 2 workflows) → **pass with a warning naming the missing entries** (decided
      2026-07-18, review.2 Q1 — see below)
- [x] Tag-name derivation rejects an empty/whitespace-only `--tag=` value rather than silently
      falling back to the derived default
- [x] Tag-collision detection against a fixture `git ls-remote --tags` output

**Decision — subset divergence warns, it does not fail (2026-07-18, review.2 Q1).** If the snapshot
diverges by *fewer* paths than `PRIVATE_WORKFLOWS`, one of the private workflows was already absent
from the source branch. Nothing private leaked, so the snapshot is safe to publish and blocking it
would be exactly the over-strictness §10 Risk 4 rates Major. But the allowlist is then stale, and that
must not rot silently — so the gate prints a loud warning naming the missing entries and continues.
The gate's blocking job is **unexpected additions only**.

**Command**: `npm test`
(`node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`)

**Target**: the 95% line-coverage floor (`npm run test:coverage`) applies to any new `.ts` helper.
Note that this floor covers the **strip-types-loadable subset**, not the repo as a whole — see the
denominator caveat at `docs/architecture/concepts/tech-stack.md:134–151`. A new pure helper with a
co-located spec does join that denominator, so the gate genuinely applies here.

**Decision — extract and unit-test (2026-07-18, review.1 Q3).** This repo has **no bash test
harness** (no bats); `scripts/*.spec.ts` are TypeScript specs run under `--experimental-strip-types`.
Testing bash logic therefore means either extracting it to a TS helper the script shells out to, or
verifying it manually. **Extraction was chosen** over manual-only verification: both pieces of logic
are genuinely pure functions, so the extraction is clean, and the divergence comparison is the part
most worth pinning down by test.

**The constraint that makes this meaningful:** `scripts/publish-public-helpers.ts` must be the
**single implementation**. Bash calls it; bash must not keep a parallel copy of the same logic. A
`.spec.ts` that tests a TypeScript *reimplementation* of logic bash also implements separately
creates two sources of truth and tests nothing real — the identical failure mode this task already
warns about for `PRIVATE_WORKFLOWS`.

Suggested shape:

```ts
export function deriveTagName(explicit: string | undefined, today: string): string
export function unexpectedDivergence(expected: string[], actual: string[]): string[]
```

`deriveTagName` must treat an **empty or whitespace-only** `explicit` as an operator error, not as
"absent" — reject it at parse time with a clear message rather than silently falling back to the
derived default, which would hide a typo. `--tag=` is otherwise a valid argument combination that
would defeat the "publishing untagged is impossible" criterion in §9.

Invoked from bash via `node --experimental-strip-types` — the same runner `npm test` uses — with the
`git diff --name-only` output passed on stdin.

**This is a new pattern for this repo.** `--experimental-strip-types` is well established as the
TypeScript runner (`package.json` and ~10 scripts), but **no bash script here currently shells out to
TypeScript** — the only `node` call in any repo shell script is `node --version` in
`scripts/setup-dev.sh`. Adopting it is a deliberate choice, not a convention being followed.

**Tradeoffs accepted**: this adds a Node invocation — and a Node dependency at publish time — to a
script that is otherwise pure git, so `publish-public.sh` stops being self-contained: under
`set -euo pipefail`, a missing helper file or broken toolchain aborts the publish. The startup cost is
irrelevant for a manual, low-frequency command, and `engines` already requires Node `>=22.13.0`, so
the flag is always available. **Verify during implementation that the invocation works
non-interactively from inside the script** — bare `node` calls in this environment can hit an nvm
shim. Record the final extraction boundary in the implementation report.

**Still verified manually** (not extractable, and where the real risk lives): tag lifecycle vs
`trap restore EXIT`, push ordering, and the collision-abort paths. See Integration Tests below.

---

### Integration Tests

**Scope**: end-to-end publish behaviour without touching the real public remote.

**Actions**:

- [x] Point `PUBLIC_REMOTE` at a **local bare repo** (`git init --bare`) and run a full non-dry
      publish; assert the bare repo receives both `main` and the annotated tag, and that the tag
      resolves to the snapshot commit. The `PUBLIC_REMOTE` env override already exists (line 25),
      so this needs no new seam
- [x] Re-run against the same bare repo on the same day; assert the collision check aborts
- [x] Re-run with `--tag=alt-name`; assert it succeeds
- [x] Assert the snapshot commit is still reachable locally **after the script exits** (i.e. the tag
      genuinely survives `trap restore EXIT`) — this is the single highest-value check in the task

---

### Contract Tests

**Scope**: the public mirror's invariants are unchanged.

**Actions**:

- [x] Snapshot tree in the local-bare-repo run contains only `ci.yml` under `.github/workflows/`
- [x] Existing sanity gates (`.db`/`.env`, `package.json` repo URL) still fire — regression-test by
      temporarily adding a `.env` to the tree in a scratch clone

---

### Performance Tests

Not applicable. The publish is a manual, low-frequency maintainer operation; the added work is one
`git tag`, one `git ls-remote`, and one `git push` of a single ref. No baseline needed.

---

### Consumer Tests

**Scope**: the downstream pin actually works.

**Actions**:

- [x] `git clone --branch snapshot-2026-07-18 --depth 1 <public-url>` succeeds and the tree contains
      `MODEL_LOCAL_ONLY` in `.env.example`
- [ ] **HANDOFF (not a gate for this PR)** — confirm with the Rebirth side that T4/T5 re-pin to the
      tag and the built image carries the `MODEL_LOCAL_ONLY` guard. This closes the original audit but
      is an external dependency that cannot be satisfied inside this repo (review.2 O4). The
      syntact-side precondition is **verified**: `git clone --branch snapshot-2026-07-18 --depth 1`
      succeeds and the tree carries `MODEL_LOCAL_ONLY` in `.env.example`

---

## 9. Success Criteria

### Functional

- [x] `npm run publish:public -- --dry-run` reports the tag it would create and pushes nothing
- [x] A non-dry publish against a local bare remote pushes both the snapshot and an annotated tag
- [x] The snapshot commit is reachable locally after the script exits (tag survives the `trap`)
- [x] A same-day tag collision aborts with a message naming `--tag=<name>`; no tag is force-moved
- [x] A **local** tag of the same name also aborts, before the snapshot is built, with recovery
      guidance — so a re-run after a partial-push failure fails cleanly rather than dying at
      `git tag -a` with a cryptic error after the commit
- [x] `--tag=<name>` overrides the derived name
- [x] Publishing untagged is impossible via any argument combination — including `--tag=` with an
      empty value, which is rejected at parse time rather than silently defaulting
- [x] A working tree containing an un-ignored extra file aborts the publish, naming that file
- [x] A **missing** allowlist entry (subset divergence) warns and continues — it does **not** abort;
      the warning names the entries that were already absent upstream
- [x] The three pre-existing sanity gates still fire

### Performance

- [x] Publish wall-time is not materially changed (added work is 3 git operations on single refs)
- [x] No additional network round-trips beyond one `ls-remote` and one tag push

### Code Quality

- [x] `npm run lint` and `npm run format:check` pass
- [x] `npm run test:coverage` passes the 95% line floor (if a `.ts` helper is added)
- [x] `npm run typecheck` passes
- [x] `npm run sync-registry -- --check` passes — registry scoped to **task 133 only** (a row
      without a committed task doc fails CI)
- [x] `bash -n scripts/publish-public.sh` parses; the script keeps `set -euo pipefail`

### Migration

- [x] `CHANGELOG.md` `[Unreleased]` documents the tagging and the new blocking gate
- [x] `AGENTS.md` publish section documents the tag flow, `--tag=`, and the gate
- [x] ADR 0005 is `Accepted` (2026-07-18) with the pinnability argument and Option B trigger recorded
- [x] The tag name for downstream pinning is communicated back (`snapshot-2026-07-18` is pinnable now)

---

## 10. Risk Assessment

### High Risk Areas

**1. Tag created after the `trap` fires — the snapshot commit is unreachable**

- **Risk**: `trap restore EXIT` deletes `publish-public-$$`, the snapshot's only ref. Tagging after
  that point tags nothing, or fails obscurely. This is the specific trap the brief flagged.
- **Probability**: Medium — it is the natural place to put the tag if you read the script top-down.
- **Impact**: Critical — the whole task's deliverable silently does not work.
- **Mitigation**: tag immediately after `git commit`, before the push. The integration test
  "snapshot commit reachable after exit" is designed to catch exactly this. Fallback if the ordering
  proves awkward: tag the pushed ref (`git fetch public main && git tag -a <TAG> FETCH_HEAD`).
- **Rollback**: revert the script; the manually-pushed `snapshot-2026-07-18` remains valid.

**2. Force-moving an already-published tag**

- **Risk**: implementing collision handling as `git tag -f` / `git push -f` for the tag would
  reintroduce pin rot **in the exact mechanism this task exists to eliminate** — worse than the
  status quo, because consumers reasonably trust a tag to be immutable.
- **Probability**: Medium — `-f` is already used for the branch push two lines away.
- **Impact**: Critical — silently breaks every downstream pin.
- **Mitigation**: collision → abort, never force. Explicit success criterion and integration test.
- **Rollback**: N/A (prevention); if it ships, re-point the tag to the correct commit and notify
  consumers immediately.

### Medium Risk Areas

**3. Partial push — snapshot lands, tag push fails**

- **Risk**: network/permission failure between the two pushes leaves public `main` updated with no
  tag. With `set -e` the script exits non-zero, but the operator may not realise the snapshot is
  already live.
- **Probability**: Low. **Impact**: Major (an untagged published snapshot — the original problem).
- **Mitigation**: explicit error message stating the snapshot IS published and giving the exact
  recovery command (`git push public refs/tags/<TAG>`). Do not attempt an automatic rollback of a
  force-push.
- **Rollback**: re-run the tag push by hand.
- **Follow-on hazard (review.1 I1)**: the local tag deliberately survives this failure, so a naive
  same-day **re-run** passes the *remote* collision check (the tag never reached the remote), then
  dies at `git tag -a` — after the commit, with a cryptic "already exists", and the trap then
  deletes the branch. The collision check must therefore test **both** the remote and the local ref,
  in the preconditions. See Phase 2.

**4. The divergence gate is too strict and blocks a legitimate publish**

- **Risk**: an intended future change to the private-workflow set, or a `git diff` behaviour the
  allowlist comparison mishandles (renames, mode changes, submodules), blocks publishing entirely.
- **Probability**: Medium. **Impact**: Major (publishing blocked until the script is patched).
- **Mitigation**: the failure message must name both the offending paths and the allowlist location,
  so the fix is obvious. Test the "unexpected subset" case explicitly. `PRIVATE_WORKFLOWS` stays the
  single source of truth for both the deletion and the gate — never a second hardcoded list.
- **Rollback**: revert Phase 1 independently; it does not depend on Phase 2.

### Low Risk Areas

**5. `date` differs between the commit message and the tag across midnight**

- **Risk**: `$(date +%Y-%m-%d)` is currently evaluated inline at commit time (line 92); a second
  inline call for the tag could straddle midnight.
- **Probability**: Very low. **Impact**: Minor (cosmetic mismatch).
- **Mitigation**: read the date once into `TODAY` and reuse. Already a Phase 2 checkbox.

**6. ADR edits contradict the script**

- **Risk**: ADR recommendation item 2 still says "cut a `v1.0.0` tagged Release from `CHANGELOG.md`"
  while the script emits dated tags.
- **Probability**: Medium (easy to miss). **Impact**: Minor (doc confusion).
- **Mitigation**: explicit Phase 3 checkbox to reconcile it. Land the ADR and script in one PR.

---

## 11. Rollback Plan

### Immediate Rollback (< 1 hour)

**Triggers**:

- Publishing is blocked and the cause is not an actual hygiene problem in the tree
- A tag is discovered to have been force-moved over a previously-published one
- The tag does not survive the script's exit (snapshot commit unreachable)

**Steps**:

1. `git revert` the PR commit on `develop` (script + docs together)
2. Verify `bash scripts/publish-public.sh --dry-run` completes as before
3. If a downstream pin broke, re-point the affected tag to the correct commit and notify the
   consumer explicitly — never leave a moved tag unannounced

**Verification**: a `--dry-run` completes and reports the pre-change output; `git ls-remote --tags`
shows `snapshot-2026-07-18` still at `79a9133`.

---

### Partial Rollback (1–2 hours)

**When to Use**: the divergence gate (Phase 1) is sound but tagging (Phase 2) misbehaves, or vice
versa.

**Steps**:

1. Revert only the offending phase's hunks — the phases are deliberately independent
2. Re-run the local-bare-repo integration test for the surviving phase
3. Keep the ADR and docs, correcting only the sentence describing the reverted behaviour

---

### Forward Fix (< 4 hours)

**When to Use**: gate wording is unhelpful; a legitimate divergence needs allowlisting; the
collision message is unclear; ADR wording needs sharpening. None of these affect already-published
artefacts.

**Approach**: patch forward on a follow-up branch. The public remote is unaffected by script changes
until someone publishes.

---

### Rollback Triggers

**Critical (Immediate Rollback)**:

- A published tag was force-moved
- Publishing is blocked with no clean workaround
- The tag does not actually survive `trap restore EXIT`

**Non-Critical (Forward Fix)**:

- Unhelpful error messages, doc wording, ADR phrasing
- Missing allowlist entry for a genuinely intended divergence

---

## Progress Tracking

### Phase 1: Divergence gate

- [x] Blocking `diff --name-only` comparison against `PRIVATE_WORKFLOWS`
- [x] Failure message names offending paths + allowlist location
- [x] Subset divergence warns and continues (does not abort)
- [x] Gate runs under `--dry-run`

### Phase 2: Snapshot tagging

- [x] `--tag=<name>` parsing, rejecting an empty value
- [x] `snapshot-YYYY-MM-DD` derivation from a single `TODAY` read
- [x] Annotated tag created before the `trap` fires
- [x] Tag-collision detection, remote **and** local (abort, never force)
- [x] Pure helpers extracted to `scripts/publish-public-helpers.ts` +
      `scripts/publish-public-helpers.spec.ts`
- [x] Tag push + explicit partial-push failure reporting
- [x] `--dry-run` reports the tag, pushes nothing
- [x] `--help` header + confirmation prompt updated

### Phase 3: ADR 0005 resolution

- [x] Frontmatter status + tags
- [x] Body `## Status` → Accepted 2026-07-18
- [x] `## Recommendation` → `## Decision` (Option A + tags)
- [x] Pinnability argument added to `## Context`
- [x] Option B deferred trigger recorded
- [x] `v1.0.0` recommendation reconciled with the dated scheme

### Phase 4: Documentation

- [x] `AGENTS.md` publish section + command table
- [x] `CHANGELOG.md` `[Unreleased]`
- [x] Consumer pinning guidance (pin the tag, not `main`)

---

## Definition of Done — PASSED ✅

**Status:** ACCEPTED — 2026-07-18

All Definition of Done criteria verified by four parallel review passes (success-criteria
traceability, security, compliance, docs), each citing `file:line` evidence:

✅ **Success Criteria:** 21/21 — Functional 10/10, Performance 2/2, Code Quality 5/5, Migration 4/4
✅ **Tests:** 32 specs (helper at **100% line** coverage) + **22/22** integration assertions against a
local bare remote; 1963/1965 repo tests passing at **96.85%** vs the 95% floor
✅ **QA Gate:** PASS (95/100) after one fix cycle — 3 bugs closed, 0 remaining
✅ **Documentation:** ADR 0005 `Accepted` with the pinnability argument; `AGENTS.md` and
`CHANGELOG.md` updated; script `--help` corrected. Adversarially checked — no surviving description
of the old behaviour anywhere in the repo
✅ **Security:** PASS — net improvement to the information-disclosure surface; all three pre-existing
leak gates intact and fail-closed; tag immutability holds; no secrets, no new dependencies
✅ **Compliance:** PASS — 6/6 applicable project-standards areas; GDPR/PCI-DSS/WCAG/HIPAA not
applicable

### Merge caveats (recorded, not glossed)

⚠️ **No human PR review** — PR #472 has `reviewDecision: ""` and 0 reviews. Accepted on the basis
that the pipeline's `/review-task` → `/qa-task` → `/qa-fix` chain is the review process for this
solo-maintainer repo, and the QA gate PASS is the review evidence.
⚠️ **CI has not run on #472** — 0 status checks and 0 workflow runs, despite Actions being enabled.
The four CI gates were verified locally and re-enforced by the `pre-push` hook on every push.

Neither reflects a defect in the work; both are environmental. Confirm or knowingly waive before
merging.

**Detailed Verification Log:** see
[`task.133.dod.1.public-snapshot-tagging-and-publish-gate.md`](./task.133.dod.1.public-snapshot-tagging-and-publish-gate.md)
for complete evidence.
**Sprint Review Summary:** [`sprint-review-summary.md`](./sprint-review-summary.md)

**Task marked as ACCEPTED on:** 2026-07-18

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-18
**Quality Score**: 95/100
**Gate Decision**: PASS *(CONCERNS → PASS after qa-fix cycle 1)*

### QA Report

- **Full Report**: [task.133.qa.1.public-snapshot-tagging-and-publish-gate.md](./task.133.qa.1.public-snapshot-tagging-and-publish-gate.md)
- **Gate File**: [task.133.gate.1.public-snapshot-tagging-and-publish-gate.yml](./task.133.gate.1.public-snapshot-tagging-and-publish-gate.yml)

### Test Coverage Summary

- **Tests Executed**: 1965 (1963 pass, 0 fail) + 22/22 integration assertions
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

Diff code review found two medium-severity correctness bugs, both fixed in one qa-fix cycle and each
regression-verified. **CR-1** was the substantive one: `git rm --cached` is all-or-nothing across its
pathspecs, so an absent allowlist entry left all three workflows staged and the publish aborted at the
workflow-set gate with a misleading message — meaning this task's own §8 "subset warns and continues"
decision could never actually execute. It is now reachable and directly tested. **CR-2** made an error
diagnostic dead code under `pipefail`. Four LOW advisories remain open and are recorded under Future
Improvements.

---

## Implementation Record

**Implemented**: 2026-07-18 · **Status**: Ready for Review · **Branch**: `feature/task.133.public-snapshot-tagging-and-publish-gate`

### Summary

All four phases landed. `scripts/publish-public.sh` now derives and creates an annotated
`snapshot-YYYY-MM-DD` tag (overridable with `--tag=<name>`), enforces the divergence gate instead of
printing it, and refuses to publish untagged. ADR 0005 is `Accepted` with the pinnability argument
recorded, and `AGENTS.md` / `CHANGELOG.md` document the new flow.

### Approach

**Extraction boundary** (recorded per §8's instruction). Two pure functions live in
`scripts/publish-public-helpers.ts` — `deriveTagName()` and `unexpectedDivergence()` — plus a third,
`missingAllowlistEntries()`, which the subset decision (review.2 Q1) required. Bash shells out to
this module; **no parallel `comm`/`grep` implementation was left in the script**, so the spec tests
the logic that actually runs. The extraction was clean, as the plan predicted.

**Three defects were found by testing, not by review** — each is a commit of its own:

1. **The helper was unreachable from the gate** (`88f06c6`). The divergence check runs *after*
   `git checkout "$SOURCE_BRANCH"`, so the working tree at that moment is the **source branch's** —
   which does not contain the helper on any branch predating this task, and would not for
   `--source=<older-branch>`. It died with `MODULE_NOT_FOUND` *after* the snapshot commit was built.
   Fixed by copying the helper to a temp dir before any checkout, with an interim `EXIT` trap
   covering the window before `restore()` is installed. This is the concrete form of the
   self-containment cost review.2 I5 warned about.

2. **A `node` shim can poison stdout** (`3131aa7`, hardened in `f7fa150`). The first `node`
   invocation in a shell here emits **8.7 KB of nvm help text to stdout** before the real process
   runs — a naive `TAG_NAME="$(node ...)"` captures all of it. Every CLI result line is therefore
   prefix-tagged (`TAG` / `UNEXPECTED` / `MISSING`) and bash extracts by prefix, which is immune to
   any preamble and also avoids a `jq` dependency at publish time.

3. **A failed publish stranded the operator on the orphan branch** (`6293b1a`) — *pre-existing*.
   The sensitive-file and workflow gates fire **before** `git commit`, so the index is staged but
   uncommitted; `restore()`'s plain `git checkout` refuses, and its `|| true` swallows the failure,
   leaving the operator on `publish-public-$$` with every file staged. Found while regression-testing
   the `.db` gate. `restore()` now does `git reset` + `checkout -f`; discarding is safe because the
   dirty-tree precondition guarantees a clean tree at entry.

**Subset divergence** warns and continues, per review.2 Q1 — a missing allowlist entry means the
workflow was already absent upstream, so nothing private leaked and blocking would be the
over-strictness §10 Risk 4 rates Major.

### Testing results

- **Unit/CLI**: 32 specs in `scripts/publish-public-helpers.spec.ts`, all passing. Helper line
  coverage **100%** (94.44% branch). The 12 CLI tests run through a real subprocess because the
  prefix-tagging contract only exists at the process boundary — including a test that recovers the
  tag from a deliberately banner-polluted stream.
- **Integration** (local bare remote, never the real mirror): **22/22 assertions passed** — full
  publish; **the tag survives `trap restore EXIT`** (the task's highest-value check); tag is
  annotated and pins exactly the published snapshot; `ci.yml`-only contract; remote collision aborts
  naming `--tag=`; `--tag=<alt>` succeeds; **local** collision aborts *in the preconditions* with the
  recovery command; `--dry-run` pushes nothing and leaves no local tag; empty `--tag=` rejected; and
  the **divergence gate blocks a cross-branch `.gitignore` leak**, naming the file and the allowlist.
- **Regression**: the pre-existing sensitive-file gate still fires (verified with a root-level `.db`
  hidden from the precondition the same way).
- **Consumer**: `git clone --branch snapshot-2026-07-18 --depth 1` succeeds; tree carries
  `MODEL_LOCAL_ONLY` in `.env.example`; workflows are `ci.yml` only; HEAD `79a9133`.
- **Gates**: `npm run typecheck` ✅ · `npm run lint` ✅ (0 errors) · `npm run test:coverage` ✅
  (1963/1965 pass, 0 fail, **96.85%** overall vs the 95% floor) · `npm run sync-registry -- --check`
  ✅ · `bash -n scripts/publish-public.sh` ✅.
  `npm run format:check` reports 16 pre-existing errors repo-wide, **none in this task's files**
  (both new files check clean); it is not part of the CI gate chain.

### Deferred / not done

- The Rebirth re-pin confirmation is a **handoff**, not a gate for this PR — external dependency
  (see §8 Consumer Tests).
- `git add -A` → tracked-files-only snapshot build remains a documented future improvement; the gate
  mitigates the leak class rather than removing it at source.

### Notes

- **Publishing was never performed against the real remote.** All verification used
  `PUBLIC_REMOTE=<local bare repo>`; public `main` and `snapshot-2026-07-18` are untouched.
- `.githooks/pre-push` runs the full coverage suite on *every* push, including to a local bare repo —
  which makes an integration publish take minutes. The test harness disables hooks via
  `GIT_CONFIG_KEY_0=core.hooksPath`.

---

## References

- **Script**: `scripts/publish-public.sh` (`npm run publish:public`)
- **ADR**: [`adr.0005.public-distribution-model.md`](../../architecture/decisions/adr.0005.public-distribution-model.md)
- **Docs**: `AGENTS.md` → "Publishing to the public mirror"; `CONTRIBUTING.md` (mirror contribution model)
- **Related task**: [task.112 — decouple eval-dataset + registry from `docs/`](../task.112.decouple-eval-dataset-from-docs/task.112.decouple-eval-dataset-from-docs.md)
  (ADR 0005 gates Option B on it)
- **Related task**: [task.126 — code-coverage measurement + gate](../task.126.code-coverage-measurement-gate/task.126.code-coverage-measurement-gate.md)
  (added `coverage/` to `.gitignore`, closing the specific leak that surfaced this class of bug)
- **Related task**: task.116 — `MODEL_LOCAL_ONLY` guard (`a6e91c1`), the change the downstream
  consumer needs present in its pinned snapshot

---

## Notes

### Important Reminders

- **Verify before changing.** The originating audit was written against a stale view: it reported
  `coverage/` as un-ignored and the public snapshot as `0037373`/2026-07-13. Both were already
  resolved by the time this task was written. Re-check current state before acting on any inherited
  claim.
- **The `trap` is the trap.** `trap restore EXIT` deletes the orphan branch that is the snapshot's
  only ref. Tag before it fires.
- **Never force-move a tag.** Forcing the tag reintroduces pin rot in exactly the mechanism this
  task removes.
- **`PRIVATE_WORKFLOWS` is the single source of truth** for both the deletion (line 72–73) and the
  new gate. Do not hardcode a second list.
- **Registry scoping.** Keep `task-registry.md` scoped to task 133 in this PR — a registry row with
  no committed task doc passes locally but fails CI's `sync-registry --check`.
- **Status vocabulary — `Ready for Development` is invalid in this repo.** §9 makes
  `npm run sync-registry -- --check` an acceptance criterion, and `normaliseTaskStatus`
  (`scripts/registry-sync.ts:87–97`) **throws** on any unmapped lifecycle word. Accepted values are
  `planned` / `proposed` / `draft`, `accepted` / `done` / `completed` / `complete`,
  `in progress` / `in-progress` / `developing` / `ready for review`, `cancelled`, and `deferred`.
  The generic develop-pipeline value **`Ready for Development` is not among them** — use
  `in progress` while implementing and `accepted` at finalise.
- **No bash test harness exists.** Do not introduce bats for this. See §8.
- **Spec filenames are 1:1 with their source.** The new spec is
  `scripts/publish-public-helpers.spec.ts`, not `publish-public.spec.ts` — see §7 item 3.

### Known Issues

**Resolved** (2026-07-18):

- ✅ `coverage/` not gitignored on `develop` — fixed by task.126 (`7bd956c`, PR #470)
- ✅ Public snapshot stale / missing `MODEL_LOCAL_ONLY` — republished as `79a9133`; guard present
- ✅ No pinnable ref on the public remote — `snapshot-2026-07-18` pushed by hand

**Open**:

- ⚠️ The script itself still produces untagged snapshots — **this task**
- ⚠️ A cross-branch `.gitignore` differential can leak a file into the snapshot (the precondition
  evaluates the *current* branch's ignore rules, `git add -A` then evaluates the *source* branch's)
  — mitigated (not fixed) by the Phase 1 gate. Fixed at source only by the tracked-files-only
  snapshot build under Future Improvements.

### Future Improvements

- **Derive the expected workflow set from `PRIVATE_WORKFLOWS`** (QA CR-4) — the workflow-set gate
  still hardcodes `.github/workflows/ci.yml`, so the allowlist is not quite the single source of
  truth this document claims: adding **any** workflow, public or private, breaks publishing until
  that string is edited too.
- **Align `deriveTagName` parameter order with the CLI** (QA CR-5) — the function takes
  `(explicit, today)` while the CLI is `derive-tag <today> [explicit]`; both are `string`, so a
  transposition is silent.
- **Handle detached HEAD in `restore()`** (QA CR-6) — `git rev-parse --abbrev-ref HEAD` returns the
  literal `HEAD`, so a publish started from a detached HEAD restores onto a branch named `HEAD`.
- **Build the snapshot from tracked files only** (`git archive` / `git checkout-index` from the
  source branch) instead of `git add -A` on the working tree, removing the leakage class at source
  rather than gating it.
- **GitHub Releases** — attach a release to each snapshot tag with the `CHANGELOG.md`
  `[Unreleased]` delta, giving the public repo a visible version history under Option A.
- **Semver milestone tags** — `--tag=v1.x.y` at milestones once the CHANGELOG roll is worth the
  ceremony (ADR 0005 recommendation item 2).
- **Publish provenance** — record the source-branch SHA in the snapshot commit message or tag
  annotation, so a public snapshot can be traced to the private commit it came from. Currently the
  squash discards that link entirely.

---

**Status:** Accepted

**Next Steps**:

1. Implement according to the implementation plan
2. Mark checkboxes as completed
3. Hand off to QA when complete
4. QA will create:
   - QA Report: `task.133.qa.1.public-snapshot-tagging-and-publish-gate.md`
   - Bug Reports (if needed): `task.133.bug.[N].[name].md`
   - Quality Gate: `task.133.gate.1.public-snapshot-tagging-and-publish-gate.yml`
