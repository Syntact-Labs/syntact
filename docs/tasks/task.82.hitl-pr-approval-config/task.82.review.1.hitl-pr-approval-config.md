---
id: task.82.review.1
title: "Task Review Report: Task 82 — Easy-to-configure HITL for PRs (reuse pre-finalise gate)"
type: review
task-ref: task.82.hitl-pr-approval-config.md
reviewed: 2026-07-05
review-depth: standard
---

# Task Review Report: Task 82 — Easy-to-configure HITL for PRs

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-07-05

**Reviewed:** 2026-07-05
**Review Depth:** Standard
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 82 is an unusually well-researched, implementation-ready plumbing task. Every one of the 12
codebase claims cross-checked against the live source resolved as accurate — file paths, exported
symbols, line references, gate names, the reused-seam inventory, and the `resolve-approval-gates.ts`
"does-not-exist-yet" assumption all held. Scope is tightly bounded (5 files + 2 specs + 1 doc, additive,
opt-in, byte-identical autonomous default). The only substantive finding is documentation staleness: the
runbook contradiction the task's Motivation and Phase 4 target has already been resolved in the
uncommitted working tree.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered (output format + apply-fixes)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

**Q1 (Output & fixes): How would you like the review output, and should I apply the doc-accuracy corrections?**
- **User Decision:** Comprehensive report + apply fixes.
- **Impact:** This report saved; Findings 1–3 applied as edits to the task + plan docs on branch
  `feature/task.82.hitl-pr-approval-config`; task status promoted to Ready for Development.

No design-level ambiguities required clarification — the findings were factual corrections, not
open design choices.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan.
- Frontmatter (OKF): `type: task` ✅, `description` ✅, `status: planned` ✅ (valid vocabulary),
  `github_issue: 348` ✅ (verified OPEN; body cross-reference link matches), `estimated_effort_hours: 8`
  ✅, `tags` well-formed list ✅.
- Filename convention ✅ — dots as structural separators, hyphens within the descriptive name.
- No unfilled placeholders (`[TBD]` / `[TODO]` / `???`) detected.
- Companion plan file (`task.82.plan.hitl-pr-approval-config.md`) present and cross-linked.

No template issues.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

All 12 verified claims (independent Explore pass + direct grep/sed confirmation):

| # | Claim | Verdict |
|---|-------|---------|
| 1 | `input-schema.ts:43` — `approvalGates` run input, default `[]` | ✅ (schema `.default([])`) |
| 2 | `approval-gates.ts` exports `APPROVAL_GATE_NAMES`/`approvalGateEnum`/`gatesForStage`/`isGateActive`; 4 gate names | ✅ all present |
| 3 | `approval-gate-step.ts` exports `suspendForApproval` | ✅ (line 76) |
| 4 | `approval-decision.ts` exports `approvalResumeSchema`/`resolveApprovalOutcome`/`ApprovalOutcome` | ✅ |
| 5 | `finalise-step.ts` pre-finalise gate suspends before accept, PR comment on `prUrl`, deny→`bail()` | ✅ (see Finding 3 line-range) |
| 6 | `pipeline.ts` resume loop handles only clarification gates; errors on `pre-finalise`/`on-halt` (exit 2) | ✅ (see Finding 2 on parse default) |
| 7 | `run-e2e-live.ts` omits `approvalGates`; `teardownDogfood` in unconditional `finally` (:351) | ✅ |
| 8 | `dogfood-cycle-core.ts` `parseCycleArgs` + co-located spec | ✅ |
| 9 | `dogfood-cycle.ts` forwards `E2E_LIVE_MAX_TOKENS` from `--max-tokens` | ✅ |
| 10 | `pre-finalise-payload.ts` exists (`buildPreFinalisePayload`, `dodSummary`/`prUrl`) | ✅ |
| 11 | `pipelines/develop-story/pre-finalise-gate.harness.ts` exists (`pipelines`, plural) | ✅ path correct |
| 12 | `resolve-approval-gates.ts` does not yet exist | ✅ absent — safe to create |

The plan's in-session resume via `resumeDevelopStoryRun` (plan lines 27, 85) was also confirmed against
`scripts/pipeline.ts:~208`.

### Optional Findings

**Finding 3 (Optional, cosmetic — line-range slip):** §3 cited the pre-finalise gate at
`finalise-step.ts:97-130`; the block actually spans ~98–162 (guard :99, `suspendForApproval` :109, PR
comment :122–127, deny→`bail()` :156–159).
- **Fix applied:** ✅ Corrected to `98-162` with sub-line anchors in both the task doc §3 and the plan's
  Reused-seams list.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Four phases, each with explicit files, checkboxed changes, and a risk level.
- File changes are specific (exact paths + symbol-level edits), not vague.
- Dependencies are sensible (resolver → drivers → docs) and the headless-constraint design driver
  (pause-and-leave-open vs full interactive approve/deny) is clearly reasoned.
- Companion plan carries concrete code sketches for each phase, keyed to real line numbers.

### Optional Finding

**Finding 2 (Optional — `undefined` vs `[]` micro-inaccuracy):** Plan Phase 1 described the current
`pipeline.ts` parse as `gatesArg ? split : []`; it is actually `: undefined`, normalised to `[]` by the
run-input schema's `.default([])`. No behavioural impact; the "identical to today" guarantee holds via
the schema default.
- **Fix applied:** ✅ Plan Phase 1 now states the absent branch yields `undefined`, normalised by
  `.default([])`.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (1 Important — documentation staleness)

**Finding 1 (Important — stale premise):** The task's Motivation (§2, "The runbook contradicts itself")
and Phase 4 ("Fix the … contradiction") target a runbook self-contradiction that **has already been
resolved** in the uncommitted working tree of `docs/runbooks/live-e2e-dogfood-run.md` (shown as `M` in
git status):
- At `HEAD`, lines 147–148 said "the pipeline's PR … remains for human review/merge" while teardown
  deletes branches — the genuine contradiction.
- In the working tree, lines 39 + 147–149 now consistently state the PR **auto-closes**, and lines
  150–151 add a forward-reference to this task's keep-open path.

Left unfixed, an implementer would chase a contradiction that no longer exists. The real remaining Phase 4
scope is: document the new knobs (`--gates` / `--keep-branches`, `PIPELINE_APPROVAL_GATES` / `E2E_LIVE_*`),
the pause-and-leave-open semantics, and exit `4`; and promote the existing forward-reference to a
documented, implemented option.
- **Fix applied:** ✅ Rewrote the §2 Motivation bullet and both the task-doc and plan Phase 4 lines to
  reflect that the contradiction is resolved and to re-scope Phase 4 to knob documentation.

Testing Strategy is complete: dedicated unit spec for the resolver, extended `dogfood-cycle-core.spec.ts`,
two live integration flows (interactive approve+deny; dogfood pause-and-leave-open with PR verified OPEN),
an autonomous parity/regression check, and the existing harness. Success Criteria are measurable and map
to the deliverables.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risks are correctly rated (MEDIUM overall): the suspended-run misclassification risk is the real one,
  with the right mitigation (branch on `result.status === 'suspended'` before the accept/regression gate).
- Rollback is realistic — all changes are additive plumbing across 5 files + 1 doc; the reused gate
  subsystem is untouched, so a revert fully restores today's behaviour. A partial-rollback seam
  (keep Phases 1–2, revert Phase 3) is called out.
- FR19 byte-equivalence baseline is explicitly protected by the empty-resolver default + a parity test.

No gaps.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **Finding 1** — Re-scope §2 Motivation + Phase 4 away from "fix the runbook contradiction" (already
   done in the working tree) toward documenting the new knobs. ✅ **Applied.**

### Consider (Optional) — 2
1. **Finding 2** — `undefined` vs `[]` in the plan's Phase 1 "currently" description. ✅ **Applied.**
2. **Finding 3** — `finalise-step.ts` line-range `97-130` → `98-162`. ✅ **Applied.**

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 8/10 (docked for the stale runbook premise — now corrected)
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical or blocking issues; all three findings were
factual doc corrections and have been applied.

**Justification:** The task is exceptionally well-grounded in the actual codebase and tightly scoped; the
only real issue was documentation staleness relative to an uncommitted working-tree edit, now reconciled.

---

## Next Steps

Task is ready for implementation:
1. `/develop-task docs/tasks/task.82.hitl-pr-approval-config/task.82.hitl-pr-approval-config.md`
2. Follow the four phases; the companion plan carries per-phase code sketches.
3. Verify the live integration flows (interactive approve/deny; dogfood pause-and-leave-open with the PR
   confirmed OPEN on the pulls page) and the autonomous parity run before finalise.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-07-05
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.82.hitl-pr-approval-config/task.82.hitl-pr-approval-config.md
- **Branch:** feature/task.82.hitl-pr-approval-config (from develop)
- **Sources Consulted:** input-schema.ts, approval-gates.ts, approval-gate-step.ts, approval-decision.ts,
  finalise-step.ts, pre-finalise-payload.ts, scripts/pipeline.ts, scripts/e2e/{run-e2e-live,
  dogfood-cycle,dogfood-cycle-core}.ts, docs/runbooks/live-e2e-dogfood-run.md, GitHub issue #348.
