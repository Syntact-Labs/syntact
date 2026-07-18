---
id: task.32.review.1
title: "Task Review Report: Task 32 — Interactive CLI Pipeline Runner"
type: review
task-ref: task.32.clarification-cli-runner.md
github_issue: 240
---

# Task Review Report: Task 32 — Interactive CLI Pipeline Runner (Developer-in-the-Loop)

> **Implementation Status**: ✅ All 4 actioned recommendations implemented — 2026-06-24

**Reviewed:** 2026-06-24
**Review Depth:** Standard
**Task Status:** draft
**Overall Assessment:** GOOD (after fixes)

---

## Executive Summary

Task 32 is a well-scoped, accurate task: every API it leans on — `resumeDevelopStoryRun`, `mapClarificationsToResume`, `renderClarificationsComment`, the two gate resume schemas, the `Clarification`/`ClarificationSelection` types, and the workflow registration — was verified to exist with the claimed signatures. The singular `pipeline/` vs plural `pipelines/` path split is real and used correctly. No hallucinations were found.

Two real design problems were corrected during review: an **undefined cross-process resume mechanism** (Critical) and a **harness-derived start-call shape** that put `approvalGates` in the wrong place (Important). Both are now fixed in the task + plan, the parser gained free-text support, and the task was linked to GitHub issue #240.

**Critical Issues:** 1 🚨 (resolved)
**Important Issues:** 2 ⚠️ (resolved)
**Optional Improvements:** 1 💡 (actioned)

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — Cross-process `pipeline:resume` scope
- **Decision:** Scope to single-session only.
- **Impact:** `pipeline:resume -- --runId` removed as a deliverable and moved to Out of Scope as a deferred follow-up. The runner now does start→suspend→answer→resume in one process, passing the in-memory `state` back as `snapshotState`. Keeps the 8h estimate honest.

### Q2 — Start-call shape (`approvalGates` placement)
- **Decision:** Fix to `inputData`.
- **Impact:** Target section + plan corrected to pass `inputData` shaped to `developStoryInputSchema`/`developTaskInputSchema` (gates + repo/cred/baseBranch inside the input), and to omit `initialState`. `buildInitialState` removed in favour of `buildInput`.

### Q3 — Tracker linkage
- **Decision:** Sync to GitHub now.
- **Impact:** Created issue **#240**, added to project board (priority P2), wrote `github_issue: 240` to frontmatter, added a References cross-link.

### Q4 — Free-text "Other" answers
- **Decision:** Support free text too.
- **Impact:** `parseClarificationAnswers` now emits `{ text }` for an `Other: <text>` line (exercising the gate's always-available free-text path) in addition to `{ label }` for numbered/label picks. Signature aligned to `rawLines: string[]` (one line per question, so free text may contain commas).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References). Filename follows `task.{n}.{descriptive-name}.md`. No unfilled placeholders. Metadata complete (status/priority/effort/epic).

- **Important (resolved):** No tracker linkage in frontmatter → created and linked GitHub #240.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against the live codebase:

| Claim | Verdict |
|---|---|
| `resumeDevelopStoryRun({ workflow, runId, snapshotState, resumeData, outputOptions })` | ✅ `pipeline/workspace/resume-run.ts:101` |
| `mapClarificationsToResume(batches, selections, resumeSchema)` | ✅ `clarification-surface.ts:122` (arg order matches) |
| `renderClarificationsComment(payload, { footer: 'runner' })` | ✅ footer `'runner'` exists (`ClarificationFooter`) |
| `ClarificationSelection = { label?, text? }` | ✅ `clarification-surface.ts:54` |
| `reviewClarificationsResumeSchema` / `qaClarificationsResumeSchema` | ✅ payload modules export both |
| `Clarification` type, `{ question, header, options:[{label,description}] }` | ✅ matches payload schema |
| Workflow registration `{ developStoryWorkflow, developTaskWorkflow }` | ✅ `src/mastra/index.ts:71` |
| Payload shape `state.pendingApproval.payload = { gate, questionCount, batches }` | ✅ confirmed in harness + schema |
| Storage `file:./mastra.db` (file-backed) | ✅ `src/mastra/index.ts:92` |

- **Important (resolved):** The Target/plan start call put `approvalGates` in `initialState`, copied from the throwaway gate harness (a passthrough-input workflow that skips provisioning). The real spine (`create-develop-pipeline.ts:152-160`) provisions from `inputData`, where `approvalGates` actually lives (`develop-story/input-schema.ts:45`). Corrected.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

- **Critical (resolved):** `pipeline:resume -- --runId` had no defined way to obtain `snapshotState`. `resumeDevelopStoryRun` requires the caller to *pass* the suspended state; it never loads it from storage by `runId`, and every existing caller gets it from an in-process `run.start`. The plan's `startOrAttach` was a placeholder and its "rebuild from `--file` initialState" note was incorrect (a start `initialState` is not a suspended snapshot). Resolved by scoping to single-session and deferring cross-process resume.
- **Optional (actioned):** Parser signature reconciled — the task referenced `parseClarificationAnswers(rawLines, …)` while the plan defined `(input: string, …)`. Now both use `rawLines: string[]`, which also removes the free-text-with-commas ambiguity.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

- Scope, Deliverables, Files Summary, Success Criteria, and Progress Tracking were all updated together so the single-session decision is reflected uniformly (no lingering `pipeline:resume` references).
- Testing strategy is appropriate: the only unit-testable logic (`parseClarificationAnswers`) is strip-safe and spec-covered; the I/O shell is intentionally thin and exercised by the existing gate harnesses + a documented manual dogfood run. This matches the project's test-runner strip-types constraints.
- Mermaid runner-loop diagram remains accurate for the single-session flow.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risks identified (resume snapshot fidelity, node/tsx invocation, non-clarification gate suspend) are the right ones and have actionable mitigations. The largest unknown (cross-process snapshot reconstruction) was eliminated by descoping rather than mitigated — the cleanest outcome.
- Rollback is trivial and correct (remove the one script; Studio + harness unaffected).

---

## Summary of Recommendations

### Must Fix (Critical) — 1, resolved
1. ✅ Define or descope cross-process resume → **descoped to single-session**, deferred follow-up documented.

### Should Fix (Important) — 2, resolved
1. ✅ Move `approvalGates` to `inputData`; drop `initialState`; rename `buildInitialState`→`buildInput`.
2. ✅ Add tracker linkage → GitHub #240 created, boarded, frontmatter written.

### Consider (Optional) — 1, actioned
1. ✅ Free-text "Other" support + parser signature reconciliation (`rawLines: string[]`).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues remain; the design now matches the real workflow's input contract and the proven in-process resume round-trip.

**Justification:** The task was already accurate against the codebase; the fixes removed the one genuine unknown (storage-backed cross-process resume) and corrected the harness-vs-real start shape, leaving a thin, well-understood shell over verified mechanics.

---

## Next Steps

1. Implement Phase 1 (`parseClarificationAnswers` + spec) — strip-safe, the only unit-tested unit.
2. Implement Phase 2 (`scripts/pipeline.ts`) using `inputData`-only start + in-memory `snapshotState` resume; mirror `review-clarifications-gate.harness.ts` for the round-trip.
3. Implement Phase 3 (`pipeline` script + `docs/development/pipeline-runner.md`).
4. Run `npm run typecheck && npm run lint && npm test`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-24
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.32.clarification-cli-runner/task.32.clarification-cli-runner.md
- **Sources Consulted:** `pipeline/workspace/resume-run.ts`, `pipeline/gates/clarification-surface.ts`, `pipeline/gates/payloads/{review,qa}-clarifications-payload.ts`, `pipelines/develop-story/{input-schema,review-clarifications-gate.harness}.ts`, `pipeline/factory/create-develop-pipeline.ts`, `src/mastra/index.ts`
