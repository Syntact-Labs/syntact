---
id: task.133.review.1
title: "Task Review Report: Public snapshot tagging + publish divergence gate"
type: review
task-ref: task.133.public-snapshot-tagging-and-publish-gate.md
reviewed: 2026-07-18
---

# Task Review Report: Task 133 — Public snapshot tagging + publish divergence gate

**Reviewed:** 2026-07-18
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD (with one critical factual correction)

---

## Executive Summary

This is an unusually well-researched task. Every one of the ~20 line-number references in the task
and plan was checked against the current `scripts/publish-public.sh` and **all resolved correctly** —
rare, and a direct payoff of the document's own "verify before changing" discipline. The risk
analysis correctly identifies the `trap restore EXIT` ordering hazard as the make-or-break constraint,
and the plan's target code is concrete enough to implement directly.

One critical problem: **the mechanism the task gives for Phase 1's motivating bug is factually wrong,
and the plan's verification test for that phase is a false pass.** The gate itself is still correct
and still worth building — but for a different, narrower reason than the document states, and the
test as written would prove nothing. Both were confirmed by direct experiment (below).

**Critical Issues:** 1 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 7/10
**Recommendation:** NEEDS REVISION — fixes are surgical, ~30 minutes of document edits

---

## User Decisions & Clarifications

### Q1: Review output format
- **User Decision**: Comprehensive report
- **Impact**: This file.

### Q2: Phase 1's stated leak mechanism is wrong, and its verification test is a false pass. How to handle?
- **User Decision**: Fix mechanism **and** test recipe
- **Impact**: Motivation §2.4, §Known Issues, and plan Testing Approach step 5 are all corrected to the
  cross-branch `.gitignore` differential (the vector actually reproduced). The gate's target code is
  unchanged — it was always correct; only the justification and the test were wrong.

### Q3: §7 lists `scripts/publish-public.spec.ts` as a deliverable; §8 and the plan say no spec file. Which?
- **User Decision**: **Require the spec file** (overriding the plan's recommendation)
- **Impact**: §8 Testing Strategy and the plan's "Testing Approach" must be rewritten from
  "prefer manual verification" to "extract and test". This is a real design change, not just
  bookkeeping — see Important Issue I3 for the constraint that makes it meaningful rather than
  theatre.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback
Plan, Progress Tracking, References). No placeholders or TBD markers in core sections.

**OKF frontmatter**: conformant — `type: task` present, `description` present and substantive,
`tags` is a YAML list, `updated` present.

**Filename**: `task.133.public-snapshot-tagging-and-publish-gate.md` — correct dot/hyphen convention.

**Tracker linkage**: `github_issue: 471` → issue #471 verified OPEN, title
`[Task 133] Public snapshot tagging + publish divergence gate`. Body cross-reference at line 21
(`[#471](https://github.com/Gamaroff/syntact/issues/471)`) matches frontmatter. No action needed.

**Status vocabulary**: frontmatter `status: planned` is valid for this repo's `registry-sync.ts`.
Note for the pipeline: do **not** promote this to `Ready for Development` — that value is rejected by
`sync-registry --check` in this repo.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0
**Factual errors:** 1 (critical)

Line-reference verification (all confirmed against `scripts/publish-public.sh` at `develop` `1d5963d`):

| Claim | Verified |
|---|---|
| Header divergence claim, lines 20–21 | ✅ |
| `PUBLIC_REMOTE` env override, line 25 | ✅ |
| `PRIVATE_WORKFLOWS` array, lines 28–32 | ✅ |
| Arg-parse loop, lines 34–44 | ✅ |
| Dirty-tree precondition **with `exit 1`**, line 49 | ✅ |
| `restore()` / `trap`, lines 61–64 | ✅ |
| `git add -A`, line 71; `git rm --cached` / `rm -f`, 72–73 | ✅ |
| `remaining_wf` workflow check, lines 83–86 | ✅ |
| Inline `$(date +%Y-%m-%d)` in commit msg, line 92 | ✅ |
| Advisory divergence print, lines 97–98 | ✅ |
| Dry-run block, line 101 | ✅ |
| ADR 0005 `## Status` / `## Context` / `## Recommendation (pending owner decision)` (line 69) | ✅ |
| ADR frontmatter `status: Proposed`, `decision-pending` tag | ✅ |
| `AGENTS.md` command table line 66, publish section line 78 | ✅ |
| `CHANGELOG.md` `[Unreleased]` line 8 | ✅ |
| `coverage/` in `.gitignore` line 43 (task.126) | ✅ |
| tech-stack.md coverage denominator caveat, line 128 | ✅ |
| Public `main` = `79a9133`; annotated tag `snapshot-2026-07-18` (`e37fd21`) → `79a9133` | ✅ (live `ls-remote`) |
| `Next Available Task Number` → 134 | ⚠️ **already 134** (see I4) |

### Critical

#### C1 — Phase 1's motivating mechanism is wrong, and its verification test is a false pass

**Location:** Task §2 Motivation item 4; §3 "Important Clarifications" (`git add -A` paragraph);
§Known Issues (Open, item 2); Plan "Testing Approach" step 5.

**Claim:** *"`git add -A` sweeps untracked working-tree files. Line 71 stages everything in the tree,
not just what is tracked on the source branch. Any build output not covered by `.gitignore` ships to
the public repo."*

**Both halves are false.** Confirmed by direct experiment:

1. **`git add -A` respects `.gitignore`.** An ignored file is *not* staged. So "build output covered
   by `.gitignore`" was never at risk — the gate adds nothing there.
2. **Build output *not* covered by `.gitignore` is already blocked**, one gate earlier.
   `git status --porcelain` lists untracked files as `?? path` by default, so the line-49
   dirty-tree precondition **already `exit 1`s** on exactly the case described.

**Consequence for the plan's test.** Plan Testing Approach step 5:

```bash
touch dist-junk.txt
PUBLIC_REMOTE="$BARE" bash scripts/publish-public.sh --dry-run  # expect exit 1 naming dist-junk.txt
```

This exits 1 — but at the **precondition** (`✗ Working tree is dirty`), never reaching the divergence
gate. It is a **passing test that proves nothing about Phase 1**, and would give false confidence
that the gate works.

**The real vector (reproduced).** The gate *is* worth building; the leak is a cross-branch
`.gitignore` differential. The precondition runs on the **current** branch, before
`git checkout "$SOURCE_BRANCH"` (line 68) — so a file ignored by the current branch's `.gitignore`
but **not** by `$SOURCE_BRANCH`'s is invisible to `git status --porcelain`, survives the checkout, and
is then swept by `git add -A` under develop's ruleset:

```bash
# develop does NOT ignore coverage/ ; feat DOES
git checkout feat                # .gitignore contains coverage/
mkdir -p coverage && echo data > coverage/lcov.info
git status --porcelain           # -> EMPTY. Precondition PASSES.
git checkout develop             # develop's .gitignore does not cover it
git checkout --orphan tmp && git add -A
git ls-files                     # -> a.txt, coverage/lcov.info   ← LEAKED
```

This reproduces the 2026-07-18 `coverage/lcov.info` incident precisely, and it is a class the
precondition structurally cannot catch. **The gate is the right fix — the document just names the
wrong cause.**

**Recommendation** (per user decision on Q2):
- Rewrite Motivation §2.4 and the §3 `git add -A` clarification around the cross-branch differential.
- Correct §Known Issues → Open item 2 for the same reason.
- Replace plan Testing Approach step 5 with the two-branch recipe above, which genuinely exercises
  the gate.
- Also worth stating explicitly in §3: **the gate's value is that it is the only check that runs
  after `checkout $SOURCE_BRANCH`**, and therefore the only one evaluating the tree that actually
  ships.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (minor — the plan is otherwise exemplary)

Phase definitions carry risk levels, explicit files, concrete target code, and dependency ordering.
The plan's implementation notes (`comm -13` vs `grep -vxF`, `set -e` behaviour inside `if`
conditions, `if ! git push` to keep the recovery message reachable) are correct and non-obvious.

### Important

#### I1 — Local tag collision is unhandled; the documented partial-push recovery leaves a broken re-run

**Location:** Plan Step 2b (collision check), Step 2d (partial-push recovery); Task §10 Risk 3.

The collision check queries **only the remote**:

```bash
git ls-remote --exit-code --tags "$PUBLIC_REMOTE" "refs/tags/${TAG_NAME}"
```

Now trace the partial-push failure the task itself documents as Medium Risk 3 (snapshot pushed, tag
push failed). The plan correctly notes *"the local tag survives this script — it is not deleted by
the trap"*. So on a same-day re-run:

1. Remote collision check → **passes** (tag never reached the remote).
2. Snapshot rebuilt, `git commit` succeeds.
3. `git tag -a "$TAG_NAME"` → **fails**: `tag 'snapshot-2026-07-18' already exists`.
4. `set -e` aborts with a cryptic git error, *after* the commit, with no recovery guidance — and the
   trap then deletes the branch.

**Recommendation:** add a local check next to the remote one, with a message pointing at the actual
remedy (push the existing local tag, or `git tag -d` if the commit is stale):

```bash
if git rev-parse -q --verify "refs/tags/${TAG_NAME}" >/dev/null; then
  echo "✗ Local tag '${TAG_NAME}' already exists." >&2
  echo "  If a previous publish pushed the snapshot but failed the tag push, recover with:" >&2
  echo "    git push ${PUBLIC_REMOTE} refs/tags/${TAG_NAME}" >&2
  echo "  Otherwise delete the stale local tag (git tag -d ${TAG_NAME}) or use --tag=<name>." >&2
  exit 1
fi
```

Add a matching Success Criterion and a step to the plan's verification script.

#### I2 — `--dry-run` gains a network dependency; not declared as a breaking change

**Location:** Plan Step 2b ("place this with the other preconditions"); Task §5 Breaking Changes.

Placing the collision check in the preconditions is the right call (fail before wasting the build).
But it makes `--dry-run` — today a fully offline operation — require SSH reachability of
`PUBLIC_REMOTE`. A maintainer validating a snapshot offline, or in a sandbox without the deploy key,
now gets a failure where they previously got a clean dry run.

§5 declares two breaking changes; this is a third and is not mentioned.

**Recommendation:** add "Breaking Change 3: `--dry-run` now contacts the public remote" with the
rationale, or explicitly decide to skip the collision check under `--dry-run` and note the tradeoff
(a dry run would then not catch the collision — which contradicts Task §4 In Scope, so declaring the
breaking change is the more consistent option).

#### I3 — §7 / §8 test-file contradiction — resolved to "require the spec", which needs a design constraint

**Location:** Task §7 item 2 (`scripts/publish-public.spec.ts` *(new)* ✅) vs §8 Constraint
("prefer manual `--dry-run` verification over restructuring the script to be unit-testable") and plan
Testing Approach ("Recommended: … no new spec file").

§7 asserts the spec as a committed deliverable; §8 and the plan recommend against it. Per user
decision on Q3, **the spec file is required** — so §8 and the plan's Testing Approach must be
rewritten to match, rather than §7 trimmed.

**Critical constraint to record when doing so:** the spec is only meaningful if the TypeScript helper
is the **single implementation** that bash calls out to. Writing a `.spec.ts` that tests a TS
*reimplementation* of logic bash also implements separately creates two sources of truth and tests
nothing real — the same failure mode the plan already warns about for `PRIVATE_WORKFLOWS`.

Suggested shape (both are genuinely pure functions, so this extracts cleanly):

- `scripts/publish-public-helpers.ts` exporting:
  - `deriveTagName(explicit: string | undefined, today: string): string`
  - `unexpectedDivergence(expected: string[], actual: string[]): string[]`
- Bash invokes it via `node --experimental-strip-types` (matching `npm test`'s runner), passing the
  `git diff --name-only` output on stdin.
- `scripts/publish-public.spec.ts` covers both, clearing the 95% line floor.

**Tradeoffs to note in the task** so the implementer isn't surprised: this adds a Node invocation to
a previously pure-git script (startup cost, and a Node dependency at publish time). §8's existing
Constraint paragraph should be rewritten to record *why* the extraction was chosen over manual
verification, not deleted.

#### I4 — Registry bookkeeping is already done; §7 item 6 is a trap

**Location:** Task §7 item 6; §Notes "Registry scoping".

§7 lists `docs/tasks/task-registry.md` as a file to modify — "task 133 row, `Next Available Task
Number` → 134". Both are **already true on this branch**: the row exists at `task-registry.md:139`
and Next Available is already `134` (line 7). An implementer following §7 literally makes a no-op
edit, or — worse — reads "→ 134" as "bump it" and sets it to 135, breaking
`sync-registry --check`.

**Recommendation:** change §7 item 6 to "✅ already present — verify only, do not edit", and keep the
existing §Notes scoping warning.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after I3/I4)

Overview, Scope, phases, Files Summary, and Progress Tracking align. Progress Tracking checkboxes map
1:1 onto the phase checkboxes. Rollback plan covers all four phases and correctly exploits their
independence. Success Criteria are measurable and mostly mechanically checkable.

Scope/complexity: 4 phases, ~45 net lines of bash plus docs — **appropriately sized**, no split
warranted. `estimated_effort_hours: 4` is reasonable for the bash + ADR + docs; note that the Q3
decision to add a TS helper and spec pushes this closer to 6h.

### Optional

- **O2 — Consumer test has an external dependency.** §8 Consumer Tests: *"Confirm with the Rebirth
  side that T4/T5 re-pin to the tag…"* — this cannot be satisfied within this repo or gate this PR.
  Recommend marking it explicitly as a follow-up/handoff item rather than an acceptance signal, or
  moving it to §Notes.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE — genuinely strong

The two Critical risks are the right two. Risk 1 (tag after the trap fires) correctly identifies the
single ordering constraint that decides whether the deliverable works at all, and pairs it with the
one test that proves it (`git rev-parse --verify "<tag>^{commit}"` after the script exits). Risk 2
(force-moving a published tag) correctly frames forcing as *worse than the status quo*. Both have
concrete mitigations and the plan's target code implements them.

Missed: the local-tag collision path (I1), which is a concrete consequence of the plan's own
Medium Risk 3 mitigation.

### Optional

- **O1 — `sort` locale.** Plan Step 1 pipes both sides through `sort` before `comm`. `comm` warns and
  can mis-compare if the inputs are ordered under a different collation than it assumes. All current
  paths share a `.github/workflows/` prefix so it cannot bite today, but `LC_ALL=C sort` on both
  sides makes it robust for free.
- **O3 — unquoted `printf '    %s\n' $unexpected`.** The plan already flags this and offers a
  `while IFS= read -r` alternative. Worth noting it word-splits on spaces *and* tabs, not just
  newlines — so a path with a space produces misleading output in the very message meant to diagnose
  the problem. Recommend just taking the `read -r` form.

---

## Summary of Recommendations

### Must Fix (Critical) — 1

1. **C1** — Rewrite the Phase 1 leak mechanism (Motivation §2.4, §3 clarification, §Known Issues) to
   the cross-branch `.gitignore` differential, and replace plan Testing Approach step 5 with the
   two-branch recipe that actually reaches the gate. *Per user decision on Q2.*

### Should Fix (Important) — 4

1. **I1** — Add a local tag-collision check with recovery guidance; add matching Success Criterion
   and verification step.
2. **I2** — Declare "`--dry-run` now contacts the public remote" as Breaking Change 3.
3. **I3** — Rewrite §8 Constraint and plan Testing Approach to require the spec file, recording the
   single-implementation constraint and the Node-dependency tradeoff. *Per user decision on Q3.*
4. **I4** — Mark §7 item 6 (registry) as already-done / verify-only.

### Consider (Optional) — 3

1. **O1** — `LC_ALL=C sort` on both `comm` inputs.
2. **O2** — Move the Rebirth confirmation out of acceptance criteria into a handoff note.
3. **O3** — Use the `while IFS= read -r` form for the offending-path print.

---

## Implementation Readiness Assessment

**Score:** 7/10

| Dimension | Score | Note |
|---|---|---|
| Template Compliance | 9/10 | All sections; OKF-conformant; tracker verified |
| Technical Accuracy | 6/10 | ~20/20 line refs correct; one false central mechanism |
| Implementation Clarity | 9/10 | Target code is directly implementable |
| Consistency | 7/10 | §7↔§8 contradiction; registry no-op |
| Risk Management | 9/10 | Strong; missed the local-tag collision path |

**Confidence Level for Successful Implementation:** High (once C1 and I1 land)

**Recommendation:** ⚠️ **NEEDS REVISION**

**Justification:** The document is accurate and implementable everywhere except its Phase 1
justification, where a false mechanism is paired with a verification test that passes for the wrong
reason — a combination that would ship an unvalidated gate. The fixes are localised prose and one
test recipe; the gate's design needs no change.

---

## Next Steps

1. Apply C1 (mechanism + test recipe) — task §2.4, §3, §Known Issues, plan Testing Approach step 5
2. Apply I1 (local tag collision) — plan Step 2b, task §9 + §10, plan verification script
3. Apply I2 (Breaking Change 3) — task §5
4. Apply I3 (require spec + extraction design) — task §7/§8, plan Testing Approach
5. Apply I4 (registry verify-only) — task §7 item 6
6. Re-run `/review-task` or proceed to `/develop`

---

## Review Metadata

- **Reviewer:** Claude (review-task)
- **Review Date:** 2026-07-18
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.133.public-snapshot-tagging-and-publish-gate/task.133.public-snapshot-tagging-and-publish-gate.md`
- **Verification performed:** live `git ls-remote` against `Syntact-Labs/syntact`; two scratch-repo
  experiments confirming `git add -A` gitignore behaviour and the cross-branch `.gitignore` leak
  vector; full line-reference audit of `scripts/publish-public.sh` at `1d5963d`
- **Docs consulted:** `adr.0005.public-distribution-model.md`, `AGENTS.md`, `CHANGELOG.md`,
  `.gitignore`, `docs/architecture/concepts/tech-stack.md`, `docs/tasks/task-registry.md`,
  `package.json`
