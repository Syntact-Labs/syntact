# QA Traceability Matrix

**Story**: story.13.7.review-clarifications-gate.md
**Generated**: 2026-06-12

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: reviewAgent emits clarifications as structured output (`{ question, header, options }[]`) | `review-clarifications-payload.spec.ts` (buildReviewClarificationsPayload test, lines 33-38) | `review-clarifications-payload.ts` (buildReviewClarificationsPayload, lines 24-32); `review-story-step.ts` (agent call + gate branch, lines 88-131) | full | — |
| AC2: Stage suspends with questions payload; answers feed both review + develop (FR6) | `review-clarifications-payload.spec.ts` (reviewClarificationsResumeSchema + extractAnswers, lines 59-97); `review-clarifications-gate.harness.ts` (ambiguous round-trip assertion, lines 256-270) | `review-story-step.ts` (suspendForApproval call + onResolve hook, lines 119-131, 64-78); `develop-loop-body-step.ts` (answer threading at iteration 1, lines 250-255) | full | — |
| AC3: Clean document proceeds without suspending; skipped review never suspends | `review-clarifications-gate.harness.ts` (clean-doc scenario, lines 281-288); implicit structural guard: skipReviewStep never runs agent | `review-story-step.ts` (gate guard: `out.clarifications.length > 0`, line 117); `develop-story-workflow.ts` (Stage-2a skip arm, lines 115-127) | full | — |
| AC4: Answers recorded in `approvalLog` + audit report | `review-clarifications-gate.harness.ts` (ambiguous round-trip, assertion line 265: `approvalLog.length === 1`; assertion line 266: decision='approve') | `review-story-step.ts` (onResolve hook with appendApprovalLog, lines 69-76); `state.ts` (approvalLog field, lines 265-275); `approval-decision.ts` (appendApprovalLog reducer, imported) | full | — |
| AC5: With gate unset, runs fully autonomously (FR19) — byte-behaviour-identical to HEAD | `review-clarifications-gate.harness.ts` (gate-unset scenario, lines 299-305) | `review-story-step.ts` (gate guard: `gatesForStage('review-story', state.approvalGates).includes('review-clarifications')`, line 116); `develop-loop-body-step.ts` (filter(Boolean) on answers block, line 255); no registration in `src/mastra/index.ts` | full | — |
| IV1: Ambiguous scenario suspends → resume persists answers, approvalLog[approve], markers cleared, develop prompt threaded | `review-clarifications-gate.harness.ts` (ambiguous round-trip, lines 236-270: suspend state assertions, resume success, develop body prompt check) | `review-story-step.ts` (suspendForApproval + onResolve, lines 64-78, 119-131); `review-clarifications-payload.ts` (buildReviewClarificationsPayload + extractAnswers, lines 24-57); `develop-loop-body-step.ts` (threading, lines 250-255) | full | Branch-arm suspend round-trip verified in harness; highest-risk scenario GO |
| IV2: Clean-doc fixture (empty clarifications) never suspends, develop runs, approvalLog empty | `review-clarifications-gate.harness.ts` (clean-doc, lines 281-288) | `review-story-step.ts` (length check, line 117) | full | — |
| IV3: Default run (`approvalGates: []`) unchanged — no suspend, byte-identical to HEAD | `review-clarifications-gate.harness.ts` (gate-unset, lines 299-305) | `review-story-step.ts` (gate guard, line 116); `develop-loop-body-step.ts` (empty block, line 255); `src/mastra/index.ts` (no new registration, verified via `git diff`) | full | No new step in spine; gate lives inside reviewStoryStep only |
| IV4: `tsc --noEmit` clean | — | All implementation files (`.ts` only, no `.spec.ts` under strip-types) pass `tsc --noEmit` exit 0 | full | Verified pre-submission |

## Coverage Summary

**Total Criteria**: 9 (5 ACs + 4 IVs)
**Full Coverage**: 9
**Partial Coverage**: 0
**No Coverage**: 0

All Acceptance Criteria (AC1–AC5) and Integration Verification scenarios (IV1–IV4) have **full traceability** to specification files (`.spec.ts` unit tests + `.harness.ts` integration tests) and implementation files (`.ts` source code). The harness validates the branch-arm suspend round-trip risk (highest-risk unknown in IV1), proving the design decision documented in the story.
