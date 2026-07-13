---
type: review
review-ref: task.90.story-epic-branch-remote-push.md
review-number: 1
reviewed: 2026-07-09
depth: standard
task-status: Planned
assessment: GOOD
recommendation: READY TO IMPLEMENT
readiness-score: 8
---

# Task Review Report: Task 90 — Push the parent epic branch to the remote before opening the story PR

> **Implementation Status**: ✅ All 5 important + 2 optional recommendations implemented in the task & plan docs — 2026-07-09

**Reviewed:** 2026-07-09
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 90 is an unusually well-grounded fix: every code reference was verified precise against the live
source (no hallucinations), the root cause is real and correctly diagnosed, and scope is crisply bounded
against its sibling tasks (91–93). The findings below are refinements to the implementation plan — one
subtle-but-serious push-semantics trap, one over-optimistic "idempotent" claim, and the concretisation
of Phase 2's recording sink — none of which block a developer from proceeding correctly if heeded.

**Critical Issues:** 0 🚨
**Important Issues:** 5 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (fold the Important items into the plan first)

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report.
- **Impact:** This file.

**Q2 — Branch:** Create feature branch.
- **Impact:** Review runs on `feature/task.90.review`; all doc mutations land there, not on `develop`.

**Q3 — PR-miss semantics:** *Loud + recorded, `accepted` stays true.*
- **Impact:** Confirms Phase 2 as written is the intended behaviour — a PR-open miss is surfaced via a
  warning + report note (and optionally a `warnings[]` entry), but the run's `accepted`/terminal outcome
  is **not** flipped. This resolves the Success-Criteria ambiguity (see Finding I-4) in favour of
  "no longer *silent*" rather than "no longer *accepted*." The external e2e structural gate
  (`prUrl expected true`) remains the hard backstop.

**Q4 — Push seam:** `create-pr-step` (before `openPR`), as planned.
- **Impact:** `ensureBranches` and its 8 specs stay untouched; the epic-branch publish is co-located with
  the create-pr stage that needs the base ref. Finding O-3 (the alternative seam) is closed as
  "considered and rejected."

---

## 1. Template Structure Compliance

**Status:** PASS (minor gaps)

- ✅ Frontmatter is OKF-conformant: `type: task`, `description`, `tags` (list), `github_issue: 373`,
  `status: planned`, `priority: High`, `estimated_effort_hours: 4`, `risk_level: medium`.
- ✅ File naming correct (`task.90.story-epic-branch-remote-push.md`, dots as separators).
- ✅ Tracker linkage verified: GitHub issue **#373 is OPEN** with the matching title `[Task 90] …`.
- ✅ Core sections all present: Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan.
- ✅ Body `**Status:** Planned` is consistent with frontmatter `status: planned`.

### Optional

- **O-1** — No explicit **Progress Tracking** section and no **References** section (references are inline
  links instead). Low impact: `finalise`'s `scaffoldProgressTracking` adds Progress Tracking at accept
  time, and the inline links cover References. Add a stub Progress Tracking section if you want the
  DoD-bookkeeping checkbox present from the start.

---

## 2. Technical Accuracy

**Status:** ACCURATE — Hallucinations detected: 0

Every code claim was verified against the working tree:

| Claim (task/plan) | Verified |
|---|---|
| `branch.ts:99-102` — `git branch <epicBranch> <baseBranch>`, local only, no push | ✅ line 100 exact |
| `create-pr-step.ts:183` — `commitAndPush({ branch: headBranch, … })` pushes only head | ✅ exact |
| `create-pr-step.ts:198-203` — `openPRHook(…, { head, base })` | ✅ exact |
| `create-pr-step.ts:73-74` — `baseBranch = state.epicBranch ?? state.baseBranch ?? 'develop'` | ✅ exact |
| `create-pr-step.ts:137` — `credential = requestContext.get('gitCredential')` | ✅ exact |
| `commit.ts` has `commitAndPush` / `pushExisting`, no `pushBranch` yet | ✅ confirmed |
| Task path base = `develop` (already remote) → `openPR` succeeds | ✅ consistent with code |

No invented libraries, APIs, or paths. The only cosmetic note: the fullspine harness lives at
`src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts` (**`pipelines`**, plural), a
different tree from `src/mastra/pipeline/steps/…` — the task references it by filename only, so this is
fine, but keep the two trees straight when writing the test.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (all Important — refinements, not blockers)

### Important

- **I-1 — `pushBranch` must push the epic-branch *ref*, not `HEAD`. (Correctness trap.)**
  The plan sketches `pushBranch` and says "reuse the same authenticated-remote pattern `commitAndPush`
  uses (credential → remote URL/env)" with the credentialed line elided as `…`. The obvious sibling to
  copy, **`pushExisting`, pushes `HEAD:${branch}`** (`commit.ts:559`). At `create-pr` time **HEAD is the
  *story* branch**, so copying that shape would push the story HEAD *onto the epic branch* — a real bug
  that would still let the PR "open" against a wrong base. The non-credentialed sketch
  (`['push', '--set-upstream', 'origin', branch]`) is correct because it names the ref; the **credentialed
  path must do the same** — `git push <authed> refs/heads/<branch>:refs/heads/<branch>` (or `<branch>`),
  **never `HEAD:<branch>`**. Recommendation: make the helper push the branch *by name* on both paths, and
  add a spec asserting the pushed refspec is the epic branch (see I-5 / O-2).

- **I-2 — "Idempotent / no-op-safe" is optimistic for a diverged remote ref.**
  A non-`--force` `git push origin <epicBranch>` is a clean no-op only when the remote ref is absent or
  fast-forwardable. If the remote epic branch has **diverged**, the push is **rejected (non-fast-forward)**
  and — following `pushExisting`'s `catch → throw CommitToolError` — would **hard-fail create-pr**, which
  contradicts the "idempotent" framing in Phase 1 and the Risk section. For the dogfood single-run +
  reset-sweep flow this never triggers (the epic branch is created locally-from-base and pushed once), so
  hard-fail is an acceptable posture — but the Risk section should **state** that the diverged case
  hard-fails rather than implying it silently no-ops.

- **I-3 — Phase 2's recording sink (`RunReport.warnings[]`) does not exist yet.**
  A grep of the pipeline state/report surfaces found **no `warnings[]` field**; the plan itself hedges
  it as "optionally … RunReport volatile.warnings[] (v6)." Given your Q3 decision (loud + recorded,
  accepted stays true), the *recording* half needs a concrete home. What already exists:
  `appendStageTransition(reportPath, …)` (report note) and `console.warn` — those cover "loud + recorded
  in the report." A machine-readable `warnings[]` entry the trend/gate can read is **net-new work**, not
  an existing field — call that out in Phase 2 so it isn't assumed present. Also note `prUrl` already
  propagates to state (`create-pr-step.ts:222`) and the external structural gate reads it, so external
  detection already works; Phase 2 is purely about *internal* visibility.

- **I-4 — Success-Criteria wording contradicts the chosen semantics.**
  SC (Functional, line 165) reads "*A run that fails to open an expected PR no longer reports a silent
  `accepted=true` success*" — which reads as if acceptance must flip. Per Q3, acceptance **stays true**;
  only the silence is removed. Reword to remove the trap that would otherwise let QA fail the task for
  "still accepting": e.g. *"…no longer **silently** accepts — a warning + report note record the PR-miss;
  `accepted` may remain true, and the loud signal plus the external structural gate catch the regression."*

- **I-5 — Cited test file `create-pr-step.spec.ts` does not exist.**
  Files Summary item #3 marks `src/mastra/pipeline/steps/create-pr-step.spec.ts` with ✅ as though present;
  it is **net-new**. `commit.spec.ts` (item #4) **does** exist. The task already offers "(or the fullspine
  story harness)" — the existing `develop-story-fullspine.harness.ts` is the pragmatic home for the
  push-order assertion. Clarify #3 as *new file OR harness*, and don't imply the spec already exists.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Motivation, Scope, and the two-phase plan align; the three "Current problems" map 1:1 to the
  three "Key deliverables."
- Out-of-scope correctly fences off the sibling defects (task.91 staging-drop, .92 gate-artifact, .93 Dev
  Agent Record) and the FR16 non-blocking contract.
- Testing Strategy (unit → harness → live) maps to Success Criteria. The live `dogfood:cycle:story` from a
  clean reset is correctly named as *the* acceptance proof.

### Optional

- **O-2 — `expectedPr` predicate is redundant.** Phase 2's
  `expectedPr = Boolean(state.epicBranch) && commitHash /* something shipped */` — in the
  committed-and-pushed no-op path (`create-pr-step.ts:191-193`) `commitHash` is set via `resolveHead`, so
  it's always truthy at that point. The predicate reduces to `Boolean(state.epicBranch)`. Either drop the
  `&& commitHash` or fix the misleading "something shipped" comment.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- MEDIUM risk (racing a shared `feature/epic.{n}.*` push) is correctly identified with a reasonable
  mitigation (single-run dogfood, reset serialises, non-force + set-upstream).
- LOW risk (over-escalating a benign tracker outage into a hard fail, regressing FR16) is correct and its
  mitigation — escalate only the *expected-PR-missing* case — is sound and consistent with Q3.
- Rollback is realistic: single-commit revert returns to prior behaviour (PR fails to open on a clean
  remote, but no *new* failure mode). Partial rollback (keep Phase 1, drop Phase 2) is sensible.

### Important (fold into Risk)

- **I-2 (restated)** — add the diverged-epic-ref hard-fail note to the MEDIUM risk entry so the
  "idempotent" claim isn't read as "never fails."

---

## Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 5

1. **I-1** — Specify `pushBranch` pushes the epic branch **by ref name on both the plain and credentialed
   paths** — never `HEAD:<branch>`. _Per Q4 (create-pr seam)._
2. **I-4** — Reword Success Criterion 4 so "surface" means loud+recorded, not "flip acceptance." _Per Q3._
3. **I-3** — Make Phase 2's recording sink concrete: `console.warn` + `appendStageTransition` exist;
   `RunReport.warnings[]` is net-new — label it so. _Per Q3._
4. **I-2** — Note in the Risk section that a diverged remote epic ref hard-fails (non-fast-forward),
   qualifying "idempotent."
5. **I-5** — Mark `create-pr-step.spec.ts` as net-new (or route the assertion through the existing
   `develop-story-fullspine.harness.ts`).

### Consider (Optional) — 3

1. **O-1** — Add a stub Progress Tracking section (else `finalise` scaffolds it).
2. **O-2** — Simplify the `expectedPr` predicate / fix its comment.
3. **O-3** — _(closed by Q4)_ create-branch-step seam considered and rejected in favour of create-pr-step.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 10/10
- Implementation Clarity: 7/10 (I-1 push-ref trap + I-3 sink undocumented)
- Consistency: 8/10 (I-4 SC wording)
- Risk Management: 8/10 (I-2 diverged-ref caveat)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the plan is accurate and actionable.
Fold the five Important refinements in first (especially I-1, which is a genuine correctness trap a naive
copy of `pushExisting` would hit).

---

## Next Steps

1. Apply the Important fixes to the task/plan docs (offered next).
2. Implement Phase 1 with `pushBranch` pushing the epic **ref by name**; add the harness push-order spec.
3. Implement Phase 2 as loud warning + report note (per Q3); treat any `warnings[]` field as new work.
4. Gate acceptance on a green clean-remote `npm run dogfood:cycle:story` (`prUrl` non-empty, exit 0).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standard depth)
- **Review Date:** 2026-07-09
- **Task File:** docs/tasks/task.90.story-epic-branch-remote-push/task.90.story-epic-branch-remote-push.md
- **Plan File:** docs/tasks/task.90.story-epic-branch-remote-push/task.90.plan.story-epic-branch-remote-push.md
- **Source Consulted:** `src/mastra/pipeline/tools/branch.ts`, `…/tools/commit.ts`,
  `…/steps/create-pr-step.ts`, `…/state/pipeline-state.ts`
- **Branch:** feature/task.90.review
