# Task Review Report: Task 80 — develop-task acceptance reliability (re-review / pipeline pre-flight)

**Reviewed:** 2026-07-06
**Review Depth:** Standard (confirming re-review; direct code-reference verification)
**Task Status:** Planned → (promoting to Ready for Development)
**Overall Assessment:** GOOD — READY TO IMPLEMENT

> This is the develop-task Step 2 pre-flight re-review. It confirms that all `task.80.review.1.acceptance-reliability.md` recommendations landed and re-verifies the code references the task depends on, then promotes the task for development.

---

## Executive Summary

The task was already reframed and hardened in review.1 (QA-gate root cause; DoD bookkeeping demoted to advisory/non-blocking; Success Criteria added; §4 Q2 resolved; gate-message quote corrected). This re-review verified every cited code reference against the live tree — all accurate — and found no new critical or important issues. The task is a well-evidenced, correctly-scoped diagnosis-first spike and is ready to implement.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡

**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Code Reference Verification

All source references the task relies on were verified directly (grep/sed against the working tree):

| Task claim | Verified location | Result |
|---|---|---|
| Acceptance = `acceptByGate` only; AC dimension advisory | `pipeline/steps/finalise-step.ts` — `acceptByGate(gate)` is authoritative; `evaluateAcceptance(...)` computed for advisory logging only | ✅ Accurate |
| `finalise-ac.ts` "Advisory only" | `pipeline/steps/finalise-ac.ts` — "Advisory only: acceptance stays gate-authoritative (`acceptByGate`, task.52)" | ✅ Accurate |
| Gate-block message string | `agents/shared/finalise-output.ts:136` — "QA gate: {gate} — gate must be PASS or WAIVED (with active waiver) to accept" | ✅ Exact match |
| Shared factory `createDevelopPipeline` | `pipeline/factory/create-develop-pipeline.ts` present | ✅ Exists |
| Kind-parametrized doc-completion fragments | `pipeline/agents/instruction-templates.ts` — Task variant supplies 'Progress Tracking' / 'Implementation Record' sections | ✅ Accurate (parity is structural) |
| `concerns-unfixable` (task.58) + `non-acceptance` (task.43) terminals | `pipeline/agents/run-outcome.ts:27,31`; `pipeline/state/pipeline-state.ts:71,77-79` | ✅ Both exist as distinct terminals |
| qa-fix loop + iteration cap | `pipeline/loops/qa-loop-check.ts` — `MAX_QA_CYCLES`, `shouldExitQaLoop`; `pipeline/loops/qa-loop-body-step.ts` | ✅ Exists |

**Note on verification method:** the parallel Explore verifier returned no usable output (it emitted a spurious injected "System:" tool-preference line instead of the requested table — disregarded as non-authoritative). Verification was completed directly via grep/sed, which is authoritative here.

---

## Findings

### 💡 Optional (1)

- **§6 path imprecision.** §6 References says the gate/acceptance files are "all under `src/mastra/pipelines/`" (plural). The actual paths are `src/mastra/pipeline/steps/` (finalise-step, finalise-ac) and `src/mastra/agents/shared/` (finalise-output). Non-blocking — an implementer starting from these filenames will find them immediately, and this task will re-explore the pipeline anyway. Left as-is; noted here for accuracy.

### ✅ Confirmed from review.1 (all landed)

- Title + §2 reframed to QA-gate CONCERNS/FAIL recovery as the primary (only) acceptance blocker; DoD bookkeeping explicitly marked advisory/non-blocking since task.52.
- Success Criteria section present (2 measurable acceptance targets + 3 investigation deliverables + 2 guardrails).
- §4 Q2 replaced with the resolved "parity is structural — nothing to port" finding.
- Gate-message quote corrected to include "(with active waiver)".
- Frontmatter OKF-conformant: `type: task`, `description`, `tags` (list), `status: planned`, `estimated_effort_hours: 8`, `created`/`updated` present.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Evidence Accuracy: 10/10
- Root-cause Accuracy: 10/10 (correctly attributes to QA gate)
- Investigation Clarity: 9/10 (clear primary/secondary questions + deliverables)
- Acceptance Measurability: 8/10 (numeric target + deliverables; deliverables are diagnosis writeups, inherently qualitative)
- Scope Currency: 9/10 (one optional path nit)

**Recommendation:** ✅ **READY TO IMPLEMENT** — diagnosis-first; the develop step will produce the root-cause writeup and qa-fix-recovery analysis deliverables, then decide on pipeline-change / fixture-correction / no-change.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, develop-task pipeline Step 2)
- **Review Date:** 2026-07-06
- **Task File:** `docs/tasks/task.80.task-path-acceptance-reliability/task.80.task-path-acceptance-reliability.md`
- **Code verified:** `src/mastra/pipeline/steps/{finalise-step,finalise-ac}.ts`, `src/mastra/agents/shared/finalise-output.ts`, `src/mastra/pipeline/factory/create-develop-pipeline.ts`, `src/mastra/pipeline/agents/{instruction-templates,run-outcome}.ts`, `src/mastra/pipeline/state/pipeline-state.ts`, `src/mastra/pipeline/loops/qa-loop-*.ts`
