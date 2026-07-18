---
id: task.115.review.1
title: "Task Review Report: Task 115 — Behavior-preserving decomposition of the QA-loop body god-function"
type: review
task-ref: task.115.qa-loop-body-decomposition.md
reviewed: 2026-07-14
review_depth: thorough
---

# Task Review Report: Task 115 — Behavior-preserving decomposition of the QA-loop body god-function

**Reviewed:** 2026-07-14
**Review Depth:** Thorough
**Task Status:** planned
**Overall Assessment:** NEEDS IMPROVEMENT

> **Implementation Status**: ✅ All 9 critical + important recommendations implemented — 2026-07-14

---

## Decisions Log

```
Branch setup:
  - Started on: develop
  - Now on:     feature/task.115.qa-loop-body-decomposition
  - Base:       develop
  - Epic branch: N/A
  - Auto-skip:  false
```

---

## Executive Summary

Task 115's **premise is sound and its factual claims are unusually accurate** — a targeted verification of 43 named identifiers found **zero hallucinations**, and the headline metrics (file length 1,894; `createQaLoopBodyStep` at L396; "36 `=>`/`function` tokens"; harness at exactly 1,270 lines) are precise. The structural problem it describes is real.

The defects are all in the **plan's model of the code**, not its facts. The task read the file at a coarser resolution than the refactor requires, and three of the resulting design decisions would actively cause the failure the task names as its own HIGH RISK #1: the illustrative orchestrator encodes a control flow that re-runs the QA agents on resume; `runGatePhase(): Promise<QaGate>` cannot express the eight `onHaltAt` early-returns living inside the region it would extract; and Phase 2's "report phase leaf" is not a contiguous block of code — reporting is cross-cutting across all 12 steps.

**Critical Issues:** 3 🚨
**Important Issues:** 6 ⚠️
**Optional Improvements:** 5 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 5/10 (pre-fix) → 8/10 (post-fix)
**Recommendation:** NEEDS REVISION → **READY TO IMPLEMENT** after the applied fixes

---

## User Decisions & Clarifications

**Q1 — Phase model.** The task plans 5 phases keyed to `// Step 1/2/3/4` comments, but the live file has 12 numbered steps + 8 sub-steps; `runGatePhase` (Steps 1–3) would be ~729 lines vs the task's own ~250-line cap.
- **User Decision**: **Re-plan to finer phases** — rewrite the phase map against the real inventory so each function can land under ~250 lines. Keep the quality criterion; grow the plan and effort.
- **Impact**: Plan §Phase-by-Phase rewritten around a 12-unit extraction map anchored to measured line ranges. Effort re-estimated.

**Q2 — Report phase.** Phase 2's "terminal side-effect leaf" does not exist as a liftable block.
- **User Decision**: **Re-order — commit phase first.** Phase 2 becomes the Step 9 commit block (L1734–L1795), which *is* contiguous, as the low-risk pattern validator. Reporting stays cross-cutting and is threaded via the context.
- **Impact**: Phases 2 and 4 swapped and rewritten; the "reportPhase" abstraction is dropped in favour of a narrow Steps 11–12 tail extraction.

**Q3 — Orchestrator sketch.** The sketch's control flow breaks resume idempotency; `runGatePhase`'s return type can't carry the early-return sentinels.
- **User Decision**: **Fix both in the plan.** Preserve the `if/else-if/else` shape and the `skipToCommit` fall-through; give the gate phase a discriminated-union return. Mark the sketch **normative**, not illustrative.
- **Impact**: Both the task's §3 target-architecture sketch and the plan's Phase-5 sketch replaced with control-flow-faithful versions.

**Q4 — Tests, effort, graphify.** (multi-select — all three chosen)
- **User Decision**: Add the 3 missing harnesses; raise effort to 16–24h; flag the graphify success criterion.
- **Impact**: Files Summary + Phase-0 baseline extended; `estimated_effort_hours` 8 → 20; the graphify criterion downgraded to advisory with the `--update` corruption bug called out.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking). No placeholders (`[TBD]`/`[TODO]`/`???`) found. Filename `task.115.qa-loop-body-decomposition.md` follows the dots-as-separators convention. Co-located plan correctly cross-linked in both directions.

**OKF frontmatter:** conformant. `type: task` present; `description` present and substantive; `tags` is a YAML list; `updated` present. Tracker URL derives from `github_issue: 442` — no explicit `resource` needed.

**Tracker linkage:** ✅ `github_issue: 442` — verified OPEN, title matches (`[Task 115] Behavior-preserving decomposition of the QA-loop body god-function`). Body cross-reference link at L24 matches frontmatter. Registry row present at `docs/tasks/task-registry.md:122` with status `📋 Planned`.

**Status vocabulary:** `status: planned` is valid for this repo's `registry-sync.ts` (planned / in progress / accepted / cancelled / deferred). Note for the pipeline: the generic `Ready for Development` value is **invalid here** and would break `sync-registry --check` — status is deliberately left at `planned`.

---

## 2. Technical Accuracy

**Status:** ACCURATE (facts) / ISSUES FOUND (model of the code)
**Hallucinations Detected:** 0

This is the task's strongest dimension. A verification pass over every named identifier — 43 functions across imports, locals, and the `resolve*Policy` family — found **no invented libraries, no invented functions, and no wrong file paths**. Verified exact: file length 1,894; `createQaLoopBodyStep` declared at L396; `execute` spanning L419–L1893 (1,475 lines, 78% of the file); the "36 `=>`/`function` tokens" claim (27 + 9, exact); `onHaltAt` at L503 and `persistGateOnce` at L580; `WorkItemPipelineState` at `work-item-extension.ts:273`; the `.dountil` consumption at `create-develop-pipeline.ts:176`; `qa-loop-body-step.harness.ts` at exactly 1,270 lines.

The issues below are all **under-descriptions that became design errors** — the task read the file accurately but at too coarse a resolution to plan an extraction against.

### Important

- **`withStepInfraBoundary` region misdescribed.** Task §3 and plan §Key Patterns say it "wraps the model-calling work". It actually opens at **L597** and closes at **L1892** — it wraps the *entire* remainder of `execute` (~1,295 lines: all gates, git I/O, commits, and both suspend points), with a degrade callback at L1857–L1891 emitting `terminalReason: 'infra-error'`.
  - **Why it matters**: the plan's guidance "keep the wrapped region identical — a phase must not silently escape the boundary" is right in spirit but unactionable against a wrong region. The real constraint is simpler and stricter: **every phase function is called from inside the boundary**, and the orchestrator body *is* the boundary callback. The Phase-5 sketch showed a flat `execute` with the boundary demoted to a parenthetical.
  - **Recommendation** _(per user decision on Q3)_: correct the region in both docs; make the boundary explicit in the normative sketch.

- **Step inventory understated 4 → 20.** Task §3 says phase boundaries are "marked by `// Step 1/2/3/4` comments". Actual: **12 numbered steps + 8 sub-steps** (2b, 2c, 2d, 2e, 2f, 5a, 5b, 8b) plus 2 suspend markers. `Step 3` appears **twice** (L1053 guard region, L1278 agent invocation); there is no distinct numbered `Step 6` marker beyond the escape at L1573.
  - **Why it matters**: the plan states "the **exact** phase boundaries are dictated by the existing `// Step` comments". Getting the inventory wrong by 5× under-scopes the entire task and produces the 250-line contradiction below.
  - **Recommendation** _(per user decision on Q1)_: re-plan against the measured inventory.

- **`resolve*Policy` family is 4 members, not 1 — and they are not resolved at one point.** Plan Phase 1 sketches `policies: ReturnType<typeof resolveCodeReviewPolicy> & /* the family */` and instructs "build it once at the top of `execute`". Actual: `resolveLintPolicy` (L842), `resolveFormatPolicy` (L1032), `resolveCodeReviewPolicy` (L1322), `resolveQaEarlyAcceptPolicy` (L1501) — resolved at **four different points**, interleaved with the gates they govern.
  - **Why it matters**: hoisting all four to the top of `execute` changes evaluation timing — which is precisely the plan's own **MEDIUM RISK #3** ("threading state through a context object changes evaluation timing"). Phase 1 as written *causes* the risk Phase 1 is supposed to avoid. This is an internal contradiction, not just an omission.
  - **Recommendation**: the context carries policy *inputs*, not resolved policies; each policy stays resolved at its current call site.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

### Critical

- **🚨 C1 — The orchestrator sketch encodes the exact behavior change the task calls HIGH RISK #1.**
  - **Location**: task §3 "Target architecture"; plan §Phase 5 step 1.
  - **The sketch**: `const resumed = handleResume(ctx); if (resumed?.done) return resumed.statePatch; const gate = await runGatePhase(ctx); ...`
  - **The code** (L609–L1397): `if (resumingClar && state.qaResumePoint === 'qa-gate') { ... } else if (resumingClar && state.qaResumePoint === 'qa-fix') { ... } else { /* Steps 1–3 */ }`. The gate phase **is the `else` branch**. Resume branches **never return** — they set `gate`, `resolved`, `cycleNum`, `storyFileAbs`, `storyDirAbs`, `storyText`, and fall *through* to Step 4 (L638: `// FALL THROUGH to Step 4 onward`).
  - **Failure**: an implementer following the sketch calls `runGatePhase` unconditionally after a resume → re-increments the cycle counter (L672) and re-runs `qaStoryAgent`/`qaFixAgent` — the corruption of the human-in-the-loop contract that HIGH RISK #1 names, delivered by the plan's own target state. The in-code comment at L600–L608 exists specifically to prevent this: *"Branch on `state.qaResumePoint` BEFORE Step 1 so the counter is NOT re-incremented and qaStoryAgent/qaFixAgent are NOT re-run — the central idempotency guard."*
  - **Also missing**: `skipToCommit` (L668) — the qa-fix resume sets it to jump straight to Step 9, bypassing Steps 4–8 (`if (!skipToCommit)` at L1405). The `QaDecision` descriptor has no representation for this.
  - **Recommendation** _(per user decision on Q3)_: replace both sketches with control-flow-faithful, **normative** versions preserving the if/else-if/else shape, the fall-through, and `skipToCommit`. ✅ Applied.

- **🚨 C2 — `runGatePhase(ctx): Promise<QaGate>` cannot express the early-returns inside its own region.**
  - **Location**: plan §Phase 3 step 1 ("Return `gate` rather than assigning a closure local").
  - **The code**: the region the plan assigns to `runGatePhase` contains **8 `onHaltAt` call sites** (L678, L802, L1454, L1599, L1657, L1714, L1807 …), each of the form `return (await onHaltAt(...)) as never` — a return from **`execute`**, not from a gate helper — plus the qa-gate suspend at L1362 returning a suspend sentinel (`as never // first pass — propagate the suspend sentinel`).
  - **Failure**: a `Promise<QaGate>` return type has nowhere to put "halt-terminal" or "suspend". An implementer would either drop the early-returns (silently changing terminal behavior) or bolt on exceptions (changing the `withStepInfraBoundary` interaction — non-infra throws are rethrown unchanged per L594–L596).
  - **Note**: the plan half-sees this — its Phase-3 "Watch" note flags the budget/time-cap preserve-RETURN terminals — but treats it as one boundary question rather than a return-type design constraint affecting 9 sites.
  - **Recommendation** _(per user decision on Q3)_: give every phase that can halt/suspend a discriminated-union return, `{ kind: 'gate' | 'halt' | 'suspend' | 'terminal', ... }`, and have the orchestrator propagate the sentinel. ✅ Applied.

- **🚨 C3 — Phase 2's "report phase" is not a contiguous block; the extraction it describes is impossible under the plan's own rules.**
  - **Location**: task §Phase 2; plan §Phase 2 ("Move it verbatim"; "a terminal side-effect leaf with no suspend, no early return, no control-flow branches").
  - **The code**: reporting is **cross-cutting across all 12 steps**, not a tail block:
    | Call | Sites |
    |---|---|
    | `appendToReport` | L512, 700, 727, 767, 939, 1011, 1018, 1024, 1043, 1137 (10 — most inside the *gate* region) |
    | `persistGateOnce` | L1408, 1465, 1506, 1733, 1816 (5) |
    | `appendQaCycleLog` | L1466, 1507, 1549, 1598, 1819 (5) |
    | tracker comments | L1131 (`wireQaCodeReviewComment`), L1427 (`wireQaCycleComment`), L1790 (`wireQaFixComment`) |
    | bug reports | L1415 (`upsertBugReports`), L1628 (`openBugReports`) |
    | `appendGitLedgerRow` | L1000, L1779 |
  - **Failure**: there is nothing to "move verbatim". The only ways to honour Phase 2 as written are (a) extract nothing, or (b) rewrite 25+ call sites to funnel through `reportPhase` — which violates the plan's golden rule ("if a diff hunk *changes* a line rather than *relocating* it, stop") and voids the zero-behavior-change safety argument. Worse, Phase 2 is chosen *specifically* to "validate the approach at minimum risk" — so the plan's confidence-building step is the one that cannot be executed.
  - **Recommendation** _(per user decision on Q2)_: Phase 2 becomes the **Step 9–10 commit block (L1734–L1814)**, which is genuinely contiguous and control-flow-simple. Reporting is threaded via the context and only the Steps 11–12 tail (L1815–L1856) is extracted. ✅ Applied.

### Important

- **⚠️ The ~250-line success criterion is arithmetically incompatible with the 5-phase plan.** `execute` is 1,475 lines. Measured regions:

  | Plan's phase | Real region | Lines |
  |---|---|---|
  | `runGatePhase` (Steps 1–3) | L669–L1397 | **~729** — 2.9× the cap |
  | `evaluateDecision` (Step 4+) | L1438–L1607 | ~170 ✓ |
  | `commitPhase` (Step 9) | L1734–L1795 | ~62 ✓ |
  | "report phase" | *non-contiguous* | n/a |

  Five phases over 1,475 lines averages ~295 lines each *before* accounting for the uneven distribution. The criterion and the phase count cannot both hold. **Recommendation** _(per user decision on Q1)_: keep the criterion, re-plan to ~12 finer units. ✅ Applied.

- **⚠️ `skipToCommit` is unmodelled.** L668 sets it on the qa-fix resume; L1405 (`if (!skipToCommit)`) gates the whole Steps 4–8 region (L1405–L1733). Neither `QaDecision` nor the orchestrator sketch represents this branch. ✅ Applied (context field + normative sketch).

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important

- **⚠️ Test surface omits 3 harnesses that drive this step.** Files Summary lists the 5 in-directory tests (all verified to exist; line counts: harness 1,270 / qa-loop-check 506 / qa-loop-diff 202 / qa-decision-ledger 177 / ledger-debug-gate 51). Missing:
  - `src/mastra/pipelines/develop-story/qa-clarifications-gate.harness.ts` — **replicates the Task-4 two-suspend-point logic** (L10, L210, L384). This covers precisely the Phase-4 (now Phase 5) idempotency area the task calls HIGH RISK #1. Omitting it from the Phase-0 baseline means the highest-risk extraction ships without its most relevant test in the gate.
  - `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts` (L540)
  - `src/mastra/pipeline/gates/on-halt-gate-step.harness.ts` (L161) — covers the `onHaltAt`/`suspendOnHalt` seam central to C2.
  - **Recommendation** _(per user decision on Q4)_: add all three to Files Summary and the Phase-0 baseline. ✅ Applied.

- **⚠️ Effort estimate ~2.5× low.** `estimated_effort_hours: 8` covers: 1,475 lines across (now) 6 phases at `risk_level: high`, **two live dogfood `--kind all` runs** (each with a ~45-min ceiling per the task.105 cost controls, plus report write-up), a Phase-0 coverage checklist across 11 branches, characterization tests for whatever that checklist finds uncovered, and a Phase-5 one-branch-at-a-time suspend/resume extraction with full-harness reruns between micro-steps. The rubric (15 success criteria, 6 phases, high risk) lands at 16–24h.
  - **Recommendation** _(per user decision on Q4)_: `estimated_effort_hours: 20`. ✅ Applied.

### Optional

- 💡 **No diagram.** A `flowchart` of the resume-demux → gate → decision → commit → report control flow, with the `withStepInfraBoundary` region as a subgraph and the halt/suspend early-exits as edges, would make C1/C2 self-evident to the implementer. The prose alone has already failed once to convey the fall-through. Recommended in the plan's Landmarks section.
- 💡 **Harness pins `execute`'s inferred type.** `qa-loop-body-step.harness.ts` reaches into `ReturnType<typeof createQaLoopBodyStep>['execute']` at L83, L693, L1174, and imports exactly the 3 exports (`buildGateFromTestVerdict`, `createQaLoopBodyStep`, `writeGateFile`). §5 Breaking Changes says "No consumer sees any difference" — true at runtime, but the *type-level* coupling is a real constraint: an `initCycleContext(args)` that reshapes the destructured arg would break the harness at compile time.
- 💡 **Runner scripts are glob-wide.** `npm run harness` runs **every** `*.harness.ts` in `src/` (`RESUME_WARM_BUDGET_MS=15000 node --import tsx --experimental-test-module-mocks`); `npm test` runs every `*.spec.ts` under `--experimental-strip-types`. There is no file-scoped script, so each per-phase gate is a full-suite run — a real cost multiplier across ~12 extraction commits worth noting in the plan.
- 💡 **The strip-types note may be misapplied.** Plan §Testing Approach warns the new phase functions "must remain loadable under `node --experimental-strip-types`". But `qa-loop-body-step.ts` imports `@mastra/core` (via `createStep`), which per the `test-runner-strip-types-constraints` memory does **not** load under strip-types — this file is harness-only (tsx) regardless. The constraint applies to the `*.spec.ts` siblings, not to the extracted phases.
- 💡 **Third constructor param undocumented.** `createQaLoopBodyStep` takes `testTriageAgent` (L399, defaulted to `defaultTestTriageAgent`), but `create-develop-pipeline.ts:176` passes only 2 args. Task.99 made this injectable deliberately; the decomposition must not drop the default.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Genuinely strong, and better than the plan it guards. Risks are correctly ranked (suspend/resume idempotency first), probability/impact are calibrated, each risk has an actionable mitigation and a named rollback, and the phase ordering is explicitly low→high risk with per-phase revertability. The three-tier rollback (immediate / partial / forward-fix) with explicit triggers is exactly right for a behavior-preserving refactor.

The one gap is **reflexive**: the plan's own HIGH RISK #1 (suspend/resume idempotency) is realized *by the plan's own orchestrator sketch* (C1), and MEDIUM RISK #3 (evaluation-timing drift from context threading) is realized by Phase 1's "resolve policies once at the top" instruction. The risk register is sound; the plan body contradicts it. Fixing C1 and the policy-hoisting instruction closes both — no change to the register itself is needed.

---

## Summary of Recommendations

### Must Fix (Critical) — 3

1. **C1** — Replace both orchestrator sketches with normative, control-flow-faithful versions: preserve `if (resume-qa-gate) / else if (resume-qa-fix) / else { gate phase }`, the fall-through to Step 4, and `skipToCommit`. _(Q3)_ ✅
2. **C2** — Give halt/suspend-capable phases a discriminated-union return; document the 8 `onHaltAt` sites + the L1362 suspend sentinel as the constraint. _(Q3)_ ✅
3. **C3** — Drop the non-existent "report phase leaf"; make Phase 2 the contiguous Step 9–10 commit block. _(Q2)_ ✅

### Should Fix (Important) — 6

4. Re-plan to ~12 finer extraction units against the measured 12-step + 8-sub-step inventory; keep the ~250-line cap. _(Q1)_ ✅
5. Correct the `withStepInfraBoundary` region (L597–L1892 = the whole body, not "the model-calling work"). ✅
6. Correct the `resolve*Policy` family (4 members at 4 sites); the context carries policy *inputs*, not resolved policies. ✅
7. Model `skipToCommit` in the context and the orchestrator. ✅
8. Add the 3 out-of-directory harnesses to Files Summary + the Phase-0 baseline. _(Q4)_ ✅
9. Raise `estimated_effort_hours` 8 → 20. _(Q4)_ ✅

### Consider (Optional) — 5

10. Add a control-flow `flowchart` (recommended in the plan's Landmarks). ✅ Applied.
11. Downgrade the graphify cohesion criterion to advisory — `graphify --update` has a known open silent-corruption bug (replace-on-re-extract deletes referenced files' nodes), so a DoD checkbox that requires running it is both unverifiable and risky. _(Q4)_ ✅ Applied.
12. Note the harness's `ReturnType<typeof createQaLoopBodyStep>['execute']` type coupling in §5. ✅ Applied.
13. Note the glob-wide runner cost and correct the misapplied strip-types constraint. ✅ Applied.
14. Note the defaulted `testTriageAgent` third param (task.99). ✅ Applied.

---

## Implementation Readiness Assessment

**Score:** 5/10 (pre-fix) → **8/10** (post-fix)

| Dimension | Pre-fix | Post-fix |
|---|---|---|
| Template Compliance | 10/10 | 10/10 |
| Technical Accuracy | 6/10 | 9/10 |
| Implementation Clarity | 3/10 | 8/10 |
| Consistency | 4/10 | 8/10 |
| Risk Management | 8/10 | 8/10 |

**Confidence Level for Successful Implementation:** Medium-High (post-fix)

**Recommendation:** ✅ **READY TO IMPLEMENT** (post-fix)

**Justification:** The task's factual foundation is excellent (zero hallucinations across 43 verified identifiers) and its risk/rollback design is genuinely strong. Every critical defect was a wrong *model* of the code — a coarse read that produced sketches contradicting the file's real control flow — and all three are now corrected against measured line ranges. Residual risk concentrates where the task already says it does: Phase 5's suspend/resume extraction.

---

## Next Steps

1. Implement phase-by-phase per the revised plan; **do not** deviate from the normative orchestrator sketch — it is now the control-flow contract, not a suggestion.
2. Phase 0's coverage checklist is the real gate. Any `?` resolving to "no" — especially on the resume branches — must be pinned with a characterization test *before* Phase 5 touches it.
3. Re-anchor all line numbers against the live file at implementation time (`docs-truth-pass-decay`); this review's numbers are 2026-07-14 readings of `feature/task.115.qa-loop-body-decomposition`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, thorough)
- **Review Date:** 2026-07-14
- **Task File:** `docs/tasks/task.115.qa-loop-body-decomposition/task.115.qa-loop-body-decomposition.md`
- **Plan File:** `docs/tasks/task.115.qa-loop-body-decomposition/task.115.plan.qa-loop-body-decomposition.md`
- **Verification basis:** direct read of `src/mastra/pipeline/loops/qa-loop-body-step.ts` (1,894 lines) + `create-develop-pipeline.ts` + `package.json`; 43-identifier existence check; brace-depth and region measurement at 11 landmark lines.
- **Branch:** `feature/task.115.qa-loop-body-decomposition` (base: `develop`)
</content>
