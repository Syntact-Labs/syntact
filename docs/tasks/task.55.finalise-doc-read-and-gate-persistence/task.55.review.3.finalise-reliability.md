# Task Review Report: Task 55 — Finalise reliability (doc-body read + durable QA gate artifact)

**Reviewed:** 2026-06-29
**Review Depth:** Standard (pipeline gate pass — targeted re-verification)
**Task Status:** 📋 Planned → Ready for Development
**Overall Assessment:** EXCELLENT

> **Context:** Third review pass, invoked by the `/develop-task` pipeline (Step 2 gate). The task already
> carried two thorough, independent reviews — `review.1` and `review.2` (both 9/10, READY TO IMPLEMENT,
> review.2 re-verified against current code on 2026-06-29). This pass performs a targeted re-verification
> of the two core defect claims against current `HEAD` (3715b7d) and promotes status for development.

---

## Executive Summary

The task's diagnosis remains accurate and unimplemented at current `HEAD`. Both structural defects in the
finalise stage are confirmed real: (1) the finalise agents cannot read the work-item document body, and
(2) the QA loop's `onHaltAt` return paths persist no gate artifact. The plan's line references match the
live code, scope preserves the acceptance bar, and reproduction (Phase 1) is correctly sequenced before
the risky QA-loop edit (Phase 3).

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 0 💡 (immaterial line/shorthand drift noted in review.2 — not material to implementation)

**User Clarifications:** 0 (autonomous pipeline pass)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Re-Verification Against Current Code (HEAD 3715b7d)

### Defect 1 — Finalise agents are doc-body-blind (CONFIRMED real, unimplemented)

| Claim | Verified at | Result |
|---|---|---|
| `finalise-agent.ts` tools lack a file-read tool | `src/mastra/agents/develop-story/finalise-agent.ts:53-58` | ✅ Tools = `alwaysLoadContextTool, storyStatusTool, storyEditTool, artifactVerificationTool, qaCycleTool` — no `readFileTool` |
| `finalise-task-agent.ts` tools lack a file-read tool | `src/mastra/agents/develop-task/finalise-task-agent.ts:26-31` | ✅ Same five tools — no `readFileTool` |
| `storyStatusTool` returns status only (not content) | `src/mastra/tools/develop-story/story-status-tool.ts:17-25` | ✅ Output schema = `{ documentFile, status, source }` — no body content |
| Instruction wrongly promises content via `storyStatusTool` | `src/mastra/pipeline/agents/instruction-templates.ts:413` | ✅ "Use storyStatusTool to obtain the full … document content" — tool cannot deliver |
| `readFileTool` already exists (the right tool) | `src/mastra/pipeline/tools/file-edit-tools.ts:68` | ✅ `id: 'read-repo-file'` present |

### Defect 2 — QA `onHaltAt` paths persist no gate artifact (CONFIRMED real, unimplemented)

| Claim | Verified at | Result |
|---|---|---|
| `onHaltAt` builds `haltedOutput` without `writeGateFile` | `qa-loop-body-step.ts:439-479` | ✅ `haltedOutput = { qaCycleCount, qaHalted: true, lastQaGate }`; returns on proceed/halt/teardown without persisting |
| `writeGateFile` only on exit + Step 11 continue | `qa-loop-body-step.ts:1112`, `:1314` | ✅ Only two write sites |
| Every `onHaltAt` site bypasses persistence | `qa-loop-body-step.ts:561, 635, 1101, 1172, 1229, 1305` | ✅ All six call `onHaltAt` and return without a prior write |
| No `persistGateOnce` choke point yet | (negative grep) | ✅ Not present — Phase 3's proposed fix is unimplemented |

The plan's stated line numbers (`onHaltAt` ~439; sites 561/635/1101/1172/1229/1305; writes 1112/1314) are accurate
against current code. No drift material to implementation.

---

## 1. Template Structure Compliance — PASS

All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan (4 phases with files/risk/checkboxes), Files Summary, Testing Strategy, Success
Criteria, Risk Assessment, Rollback Plan. Filename follows `task.55.{name}.md`. Frontmatter complete
(`github_issue: 288`, `risk_level: medium`, `priority: High`). Body cross-reference link to #288 present.

## 2. Technical Accuracy — ACCURATE

0 hallucinations. Every file path and symbol referenced (`readFileTool`/`read-repo-file`, `storyStatusTool`,
`writeGateFile`, `onHaltAt`, `loadFinaliseGate`, `GATE_FILE_RE`) exists at the stated location. No invented
libraries; the fix reuses existing seams (ADR-0001 tool-based, not prompt injection).

## 3. Implementation Plan Completeness — COMPLETE

Four phases with explicit files, per-phase risk, and concrete checkboxes. Phase 1 (reproduce/pin) gates
Phase 3 (the risky edit) by design — the exact `onHaltAt` trigger is pinned before code changes. Phase 2
(additive tool + instruction) is independently shippable. Phase 3 prefers a single idempotent
`persistGateOnce(cycleNum)` choke point over N scattered writes — the correct low-risk approach.

## 4. Consistency & Completeness — CONSISTENT

Overview, scope, files summary, and success criteria align. Out-of-scope is explicit (no acceptance-policy
change; CONCERNS still halts). Testing strategy covers unit + harness + live dogfood proof.

## 5. Risk & Rollback Assessment — ADEQUATE

MEDIUM risk correctly localized to the `qa-loop-body-step` gate-write change (suspend/resume-sensitive);
mitigated by the idempotent single-choke-point approach + `onHaltAt`-boundary spec + Resume Artifact
Contract check. Rollback is a clean `git revert` (change is additive). Partial-ship path (Phase 2 alone)
documented.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10 (Phase 3's exact edit gated on Phase 1 reproduction — by design)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical, zero important; both defects
re-verified real and unimplemented at HEAD 3715b7d; nothing pre-implemented.

---

## Next Steps

1. Proceed to `/develop` (Step 3). Phase 1 reproduces and pins the exact `onHaltAt` site before any edit.
2. Phase 2 (read access) is safe to land independently.
3. Adopt the single idempotent `persistGateOnce(cycleNum)` choke point for Phase 3.
4. Close task.53.bug.4 / issue #288 on the live dogfood re-run that commits the finalisation artifacts.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, pass 3 — develop-task pipeline gate)
- **Review Date:** 2026-06-29
- **Review Depth:** Standard (targeted re-verification; full pre-passes done in review.1/review.2)
- **Task File:** `docs/tasks/task.55.finalise-doc-read-and-gate-persistence/task.55.finalise-doc-read-and-gate-persistence.md`
- **Method:** Direct spot-checks of `finalise-agent.ts`, `finalise-task-agent.ts`, `story-status-tool.ts`,
  `instruction-templates.ts:413`, `file-edit-tools.ts:68`, and `qa-loop-body-step.ts` (onHaltAt + writeGateFile sites)
  against current `HEAD`; cross-referenced review.1 + review.2.
- **Prior reviews:** `task.55.review.1.finalise-reliability.md`, `task.55.review.2.finalise-reliability.md` (both 9/10, READY)
