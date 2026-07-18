# QA Report: Task 133 — Public snapshot tagging + publish divergence gate

**Task**: [task.133.public-snapshot-tagging-and-publish-gate.md](./task.133.public-snapshot-tagging-and-publish-gate.md)
**Gate File**: [task.133.gate.1.public-snapshot-tagging-and-publish-gate.yml](./task.133.gate.1.public-snapshot-tagging-and-publish-gate.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-18
**PR**: [#472](https://github.com/Gamaroff/syntact/pull/472) (OPEN)
**Gate Status**: PASS *(was CONCERNS — see Bug Resolution Summary)*

---

## Executive Summary

All four phases are implemented and verified end-to-end. The load-bearing constraint — that the
annotated tag is created before `trap restore EXIT` deletes the orphan branch — is proven, as is the
divergence gate's ability to block a real cross-branch `.gitignore` leak. All four CI gates are green
and the extracted helper has 100% line coverage.

Diff code review found **two medium-severity correctness bugs**, both confirmed by isolated repro.
Neither can leak content into the public repo; both degrade an intended *graceful* path into an abort
or a silent exit. One of them (CR-1) specifically defeats the "subset divergence warns and continues"
decision this task made in review.2 Q1 — the design is correct but unreachable as implemented.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL — fix CR-1 and CR-2 (both one-line changes)

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All 4 implementation phases completed and checkboxes marked
- [x] Tests passing
- [x] Breaking changes documented (3, each with a migration path)
- [x] Code on feature branch with open PR (#472)

### Testing Approach

- [x] Automated testing (unit + CLI subprocess + integration)
- [x] Performance assessment (analytical — manual, low-frequency command)
- [x] Regression testing
- [x] Security review
- [x] Code review (Step 3b)

### Review Methodology

**Direct tools + one code-review subagent.** Standard mode (not lite): 4 phases across `scripts/`,
`docs/architecture/decisions/`, and repo-root docs. Below the >5-phase threshold for full parallel
agents, but the change touches a **publish path to a public repository**, so the diff code review was
run as a full pass rather than a light one. Fresh review — no prior gate existed.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|---|---|---|---|
| Phase 1: Divergence gate | PASS | Verified | Blocking `diff --name-only` set comparison against `PRIVATE_WORKFLOWS`; runs under `--dry-run`; integration TEST 9 confirms it blocks a real cross-branch `.gitignore` leak, aborts *at the gate* (not the precondition), and names both the offending file and the allowlist |
| Phase 2: Snapshot tagging | CONCERNS | Verified w/ issues | Tag created before the trap and proven to survive it; collision checked remote **and** local as preconditions; never force-moved; `--dry-run` leaves no tag. **CR-1/CR-2 land here** |
| Phase 3: ADR 0005 | PASS | Verified | `status: Accepted`, `decided: 2026-07-18`, `decision-pending` tag dropped; `## Recommendation` → `## Decision`; pinnability argument added to `## Context`; `v1.0.0` item reconciled; Option B trigger narrowed |
| Phase 4: Documentation | PASS | Verified | `AGENTS.md` command table + "Pin the tag, not `main`" + divergence gate + dry-run caveat; `CHANGELOG.md` Added + Changed entries |

**Overall Phase Completion**: 4/4 implemented; 1 phase carries non-blocking defects.

---

## Success Criteria Verification

### Functional

| Criterion | Target | Actual | Status |
|---|---|---|---|
| `--dry-run` reports the tag, pushes nothing | Yes | Yes | PASS |
| Non-dry publish pushes snapshot + annotated tag | Yes | Yes (bare remote) | PASS |
| Snapshot commit reachable after script exits | Yes | Yes | PASS |
| Same-day collision aborts naming `--tag=`; no force-move | Yes | Yes | PASS |
| **Local** tag collision aborts in preconditions w/ recovery guidance | Yes | Yes | PASS |
| `--tag=<name>` overrides the derived name | Yes | Yes | PASS |
| Publishing untagged impossible via any argument combination | Yes | Yes | PASS |
| Un-ignored extra file aborts the publish, naming it | Yes | Yes | PASS |
| Three pre-existing sanity gates still fire | Yes | Yes | PASS |

### Performance

| Criterion | Target | Actual | Status |
|---|---|---|---|
| Publish wall-time not materially changed | Yes | 2 node invocations + 3 single-ref git ops | PASS |
| No extra network round-trips beyond 1 ls-remote + 1 tag push | Yes | Exactly that | PASS |

### Code Quality

| Criterion | Target | Actual | Status |
|---|---|---|---|
| `npm run lint` | 0 errors | 0 errors | PASS |
| `npm run format:check` | pass | 16 pre-existing repo-wide errors, **0 in this task's files** | PASS (scoped) |
| `npm run test:coverage` ≥95% line floor | 95% | **96.85%** (1963/1965, 0 fail) | PASS |
| `npm run typecheck` | 0 errors | 0 errors | PASS |
| `npm run sync-registry -- --check` | pass | in sync, scoped to task 133 only | PASS |
| `bash -n scripts/publish-public.sh`; keeps `set -euo pipefail` | pass | parses; retained | PASS |

### Migration

| Criterion | Status |
|---|---|
| `CHANGELOG.md` documents tagging + the blocking gate | PASS |
| `AGENTS.md` documents tag flow, `--tag=`, the gate | PASS |
| ADR 0005 Accepted with pinnability argument + Option B trigger | PASS |
| Pinnable tag name communicated | PASS — `snapshot-2026-07-18` in AGENTS.md, ADR, CHANGELOG |

---

## Breaking Changes Validation

### Breaking Change 1: publishing fails on unexpected divergence
Documented: Yes · Migration path: Yes (`git status`/`git clean`, `.gitignore`, or extend `PRIVATE_WORKFLOWS`) · Tested: Yes (integration TEST 9) · **PASS**

### Breaking Change 2: `--yes` no longer implies fully unattended
Documented: Yes · Migration path: Yes (pass `--tag=<name>`) · Tested: Yes (TEST 4) · Consumer impact: none — no automation calls this script · **PASS**

### Breaking Change 3: `--dry-run` contacts the public remote
Documented: Yes · Migration path: Yes (point `PUBLIC_REMOTE` at a local bare repo) · Tested: Yes (the entire integration suite uses exactly that seam) · **PASS**

**Overall Breaking Changes Assessment: PASS** — all three declared, each with an actionable and
independently exercised migration path.

---

## Issues Found

### HIGH Severity (0)

None.

### MEDIUM Severity (2)

**CR-1 — `git rm --cached` is all-or-nothing, making the subset-warning path unreachable**
- **Severity**: MEDIUM · **Category**: Functional · **Confidence**: High
- **Location**: `scripts/publish-public.sh` (the `git rm -q --cached "${PRIVATE_WORKFLOWS[@]}"` line)
- **Observation**: `git rm --cached` fails atomically if *any* pathspec is absent. Verified:
  `git rm -n --cached <present> <absent>` prints `fatal: pathspec ... did not match any files` and
  removes **nothing**. The trailing `2>/dev/null || true` swallows this completely.
- **Impact**: If a private workflow is ever absent from the source branch, all three stay staged and
  the publish aborts at the workflow-set gate with the misleading message *"Unexpected workflow set
  in snapshot"*. This is precisely the scenario the task deliberately designed to **warn and
  continue** (review.2 Q1) — so the `missingAllowlistEntries` warning path, its success criterion,
  and its unit tests describe behaviour that cannot occur in practice.
- **Recommendation**: add `--ignore-unmatch` and drop the `2>/dev/null || true` masking.
- **Priority**: P2

**CR-2 — the tag-derivation error guard is dead code**
- **Severity**: MEDIUM · **Category**: Quality/Reliability · **Confidence**: High
- **Location**: `scripts/publish-public.sh` (the `TAG_NAME="$(... | grep '^TAG\t' | cut -f2-)"` line)
- **Observation**: under `set -euo pipefail`, a non-matching `grep` fails the pipeline, so the
  assignment fails and `set -e` aborts before the `if [[ -z "$TAG_NAME" ]]` guard below. Confirmed
  by isolated repro: the guard never executes and the script exits 1 silently.
- **Impact**: the operator gets a bare non-zero exit instead of the intended *"Could not derive a tag
  name … check that the helper exists and node is on PATH"* guidance. Fails safe (no publish
  proceeds), but the diagnostic that exists specifically for this case never runs.
- **Recommendation**: append `|| true` to the pipeline inside the command substitution.
- **Priority**: P2

### LOW Severity (4 — advisory, documented here only)

- **CR-3** — the `--tag=` failure handler prints *"(--tag= was given an empty value…)"* for **any**
  helper failure, so a missing `node`, a Node without `--experimental-strip-types`, or a corrupt
  helper are all misdiagnosed as an operator typo.
- **CR-4** — the workflow-set gate hardcodes `.github/workflows/ci.yml`, so `PRIVATE_WORKFLOWS` is
  not the single source of truth the task documents it to be: adding any workflow, public or
  private, breaks publishing until this string is edited too. (Pre-existing.)
- **CR-5** — `deriveTagName(explicit, today)` takes parameters in the opposite order to the
  documented CLI (`derive-tag <today> [explicit]`); both are `string`, so transposition is silent.
- **CR-6** — `restore()` captures `$ORIG_BRANCH` via `--abbrev-ref HEAD`, which yields the literal
  `HEAD` on a detached HEAD, so the restore silently no-ops. (Pre-existing.)

**Total Issues**: HIGH: 0, MEDIUM: 2, LOW: 4

> No bug report files were created: per the skill's severity guidance these are MEDIUM, and both are
> single-line fixes being handled immediately in the qa-fix cycle rather than tracked separately.

---

## NFR Assessment

### Security — PASS
The change is a net improvement to the public boundary. The divergence gate is the only check that
evaluates the tree that actually ships, and it demonstrably blocks a cross-branch `.gitignore` leak
(TEST 9) — the exact vector that put `coverage/lcov.info` into a snapshot on 2026-07-18. Tag pushes
are deliberately un-forced, so a published pin cannot be silently moved. No secrets introduced; the
pre-existing sensitive-file gate was regression-verified with a root-level `.db`. Neither open defect
can cause content to leak.

### Performance — PASS
Added work on a manual, low-frequency maintainer command: two `node --experimental-strip-types`
invocations (~50 ms each) and three single-ref git operations. Exactly one extra network round-trip
(`ls-remote`) plus the tag push, as specified. *Note:* local integration publishes appear slow
because `.githooks/pre-push` runs the full coverage suite on every push — unrelated to this change.

### Reliability — CONCERNS
The core lifecycle is sound and proven: the tag is created before any exit path fires
`trap restore EXIT` and survives it (verified, including under SIGTERM); collisions abort as
preconditions against both remote and local refs; partial-push failure reports the exact recovery
command; a latent `restore()` stranding bug was found and fixed during development. **CONCERNS** is
assigned for CR-1 and CR-2: one makes an intended graceful degradation path unreachable, the other
makes an error diagnostic dead. Both fail *safe*, but both mean the script behaves differently from
what its own tests and documentation claim.

### Maintainability — PASS
Helper at **100% line / 94.44% branch** coverage across 32 specs, 12 of which pin the bash-facing CLI
contract through a real subprocess — including recovery from a banner-polluted stdout, which is the
non-obvious hazard that motivated the prefix-tagged format. The single-implementation constraint is
honoured: no parallel bash copy of the extracted logic. Comments explain the ordering and
prefix-tagging rationale rather than restating the code. CR-4 is the one blemish — the hardcoded
`ci.yml` undercuts the documented single-source-of-truth invariant.

---

## Code Review

Step 3b, full pass (public-facing publish path). Advisory findings recorded in full; the two
high-confidence bugs were promoted to gate `top_issues` under the pipeline's
`code_review_blocking=true`.

**Correctness bugs (3):**
- [medium/high] `scripts/publish-public.sh` (`git rm --cached` line) — all-or-nothing pathspec removal makes the MISSING/stale-allowlist warning unreachable → add `--ignore-unmatch` · **promoted to gate as CR-1**
- [medium/high] `scripts/publish-public.sh` (`TAG_NAME=` assignment) — `pipefail` aborts before the diagnostic guard, making it dead code → add `|| true` inside the substitution · **promoted to gate as CR-2**
- [low/high] `scripts/publish-public.sh` (`--tag=` failure handler) — misdiagnoses every helper failure as an empty `--tag=` → make the message generic

**Cleanups (3):**
- [medium] `scripts/publish-public.sh` (workflow-set gate) — hardcoded `ci.yml` defeats the PRIVATE_WORKFLOWS single-source-of-truth invariant → derive the expected set
- [low] `scripts/publish-public-helpers.ts` (`deriveTagName`) — parameter order inverted vs the documented CLI → reorder or take an options object
- [low] `scripts/publish-public.sh` (`restore()`) — detached-HEAD invocation restores onto a branch literally named `HEAD`

---

## Regression Testing

| Area | Result |
|---|---|
| Pre-existing sensitive-file gate (`.db`/`.env`) | PASS — fires correctly (verified with a root-level `.db` hidden from the precondition) |
| Workflow-set gate (`ci.yml` only) | PASS — snapshot tree contains only `ci.yml` |
| `package.json` repo-URL gate | PASS — unchanged, still reached |
| Existing `scripts/*.spec.ts` suites | PASS — 1963/1965, 0 failures, no regressions |
| Registry drift | PASS — in sync, scoped to task 133 only |
| Public remote state | PASS — untouched; all verification used a local bare repo. `main` = `79a9133`, `snapshot-2026-07-18` intact |

---

## Test Artifacts

### Files Reviewed
`scripts/publish-public.sh`, `scripts/publish-public-helpers.ts`,
`scripts/publish-public-helpers.spec.ts`,
`docs/architecture/decisions/adr.0005.public-distribution-model.md`, `AGENTS.md`, `CHANGELOG.md`,
`docs/tasks/task-registry.md`

### Test Commands Executed
```bash
npm run typecheck
npm run lint
npm run sync-registry -- --check
npm run test:coverage
bash -n scripts/publish-public.sh
# integration: 22 assertions against a local bare remote (PUBLIC_REMOTE override)
# consumer:    git clone --branch snapshot-2026-07-18 --depth 1 <public-url>
```

### Coverage Report
Lines: **96.85%** | Branches: 91.71% | Functions: 93.64% — 1963/1965 tests passing, 0 failures.
`scripts/publish-public-helpers.ts`: **100%** lines, 94.44% branches.

---

## Recommendations

### Immediate Actions (Blocking)
1. **CR-1** — add `--ignore-unmatch` to `git rm --cached` (P2, one line)
2. **CR-2** — add `|| true` inside the `TAG_NAME` command substitution (P2, one line)

### Short-term Actions (Non-Blocking)
1. CR-3 — generic tag-derivation failure message
2. CR-4 — derive the expected workflow set from `PRIVATE_WORKFLOWS`
3. CR-5 — align `deriveTagName` parameter order with the CLI
4. CR-6 — handle detached HEAD in `restore()`
5. Build the snapshot from tracked files only, removing the leak class at source

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Every success criterion is met and independently verified, including the two the task
identified as make-or-break (tag survives the trap; the gate catches a cross-branch `.gitignore`
leak). Two medium-severity correctness bugs prevent a clean PASS — notably CR-1, which makes this
task's own review.2 Q1 decision unreachable in practice. Neither risks a public leak and both are
single-line fixes.
**Quality Score**: 80/100

**Deployment Recommendation**: CONDITIONAL
**Conditions**: fix CR-1 and CR-2.

---

**Next Steps**: → `/finalise`. Both blocking issues are closed and regression-verified.

---

## Bug Resolution Summary

**Fix cycle**: 1 · **Date**: 2026-07-18 · **Bugs fixed**: 3 · **Remaining**: 0
**Gate**: CONCERNS → **PASS** · **Quality score**: 80 → **95**

| ID | Severity | Fix | Verification |
|---|---|---|---|
| CR-1 | MEDIUM | Added `--ignore-unmatch` to `git rm --cached`; dropped the `2>/dev/null \|\| true` masking | Dedicated regression test: publish with `--source=<branch missing e2e-live.yml>` now **warns naming the absent entry and continues (exit 0)**, with no "Unexpected workflow set" abort. 3/3 assertions. The same test fails against the pre-fix script. |
| CR-2 | MEDIUM | Added `\|\| true` inside the `TAG_NAME` command substitution | Isolated repro of the fixed construct reaches the guard and exits 2 with the diagnostic; the pre-fix construct exited 1 silently. |
| CR-3 | LOW | Made the tag-derivation failure message generic (fixed opportunistically — same code region as CR-2) | Integration TEST 8 still confirms empty `--tag=` exits 2, with the specific cause on the helper's stderr. |

**The CR-1 fix is the substantive one.** Before it, this task's own review.2 Q1 decision — that a
subset divergence should *warn and continue* — could never actually execute: `git rm --cached` failed
atomically, left all three workflows staged, and the workflow-set gate aborted first with a
misleading message. The `missingAllowlistEntries` helper, its unit tests, and its success criterion
all described behaviour unreachable in practice. It is now reachable and directly exercised.

### Post-fix regression

| Check | Result |
|---|---|
| Integration suite (local bare remote) | **22/22 pass** — identical to pre-fix |
| `restore()` stranding test | PASS — returns to the invoking branch, 0 staged files |
| CR-1 dedicated regression | 3/3 pass |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS — 0 errors |
| `npm run test:coverage` | PASS — 1963/1965, 0 failures, **96.85%**; helper still **100%** lines |
| `npm run sync-registry -- --check` | PASS — in sync |
| `bash -n scripts/publish-public.sh` | PASS |

> One intermediate integration run reported 16/22. That was an `index.lock` collision at TEST 1
> startup (concurrent git access), not a regression — TESTS 2–4 cascade from TEST 1's failure, and a
> clean re-run returned 22/22. Recorded here so the log is not mistaken for a real failure.

**Remaining advisories (not blocking, carried to the task's Future Improvements):** CR-4 (workflow-set
gate hardcodes `ci.yml`, undercutting the PRIVATE_WORKFLOWS single-source-of-truth invariant), CR-5
(`deriveTagName` parameter order inverted vs the CLI), CR-6 (detached-HEAD `restore()`), and the
tracked-files-only snapshot build.
