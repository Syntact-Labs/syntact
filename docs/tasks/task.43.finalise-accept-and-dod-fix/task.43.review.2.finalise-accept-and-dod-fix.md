# Task Review Report: Task 43 — Finalise must accept the item and emit a DoD artifact (Review #2)

**Reviewed:** 2026-06-26
**Review Depth:** Standard (re-review, code-verification focus)
**Task Status:** ready-for-development
**Overall Assessment:** GOOD (sharpened)

> **Implementation Status**: ✅ Both review #2 findings (1 important diagnosis fix + 1 important Phase-2 refinement) applied to the task document — 2026-06-26.

---

## Executive Summary

This is a re-review following review #1 (which created GitHub issue #259, decided the stage-side fix locus, and enriched the diagnosis). Review #2 re-verified every code claim against the current tree and surfaced **two findings that both review #1 and the task itself got wrong**:

1. The task's Technical Background claim #3 says the step "only uses `out.dodBody` to build a tracker comment string." It does not. `finalise-step.ts:193` builds a **hardcoded** stub string; `out.dodBody` **and** `out.accepted` are **never read anywhere** in `src/mastra/pipeline*`.
2. Two pure, unit-tested deterministic helpers — `evaluateAcceptance()` and `buildDodBody()` — already exist in `finalise-output.ts`, but are currently only **described in prose to the agent** (`instruction-templates.ts:442`), never **called** in production code. The stage-side rewrite should call them directly rather than depend on the agent-produced `out.accepted`/`out.dodBody` fields the step has always ignored.

Both findings strengthen (do not contradict) the task's core thesis and ADR 0001 stage-side decision. With them applied, the task is ready to implement.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both applied)
**Optional Improvements:** 1 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9.5/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: Output format
- **Decision:** Comprehensive report → this file (`task.43.review.2.*.md`).

### Q2: Phase 2 approach
- **Decision:** **Adopt deterministic helpers** — Phase 2 rewritten to call `evaluateAcceptance(dimensions, gate)` to gate `success` and `buildDodBody(...)` to produce the DoD artifact content, instead of depending on the agent's `out.accepted`/`out.dodBody`.
- **Impact:** The step reuses already-unit-tested logic (`finalise-output.spec.ts`) and is fully deterministic per ADR 0001. Removes the dependency on two agent-produced structured-output fields that the step has never read and that merely *replicate* the tested helpers in LLM prose.

---

## Code Re-Verification (current tree, branch `feature/task.43.finalise-accept-and-dod-fix`)

| Claim in task | Verified? | Notes |
|---|---|---|
| Finalise stage at `finalise-step.ts` (Stage 7) | ✅ | 199 lines; accept path at 183–197. |
| Wired via `task-descriptor.ts` (`finalise: finaliseTaskAgent`) | ✅ | Present. |
| `finaliseTaskAgent` holds `storyStatusTool` + `storyEditTool` | ✅ | `finalise-task-agent.ts` tools block. |
| Step returns `{ ok: true }` whenever `out.blocker.halted` is false | ✅ | `finalise-step.ts:197`. |
| `out.accepted` is ignored | ✅ | **Never referenced** in `finalise-step.ts` (grep confirms 0 hits). |
| DoD artifact naming supported | ✅ | `task-artifact-naming.ts` present. |
| **Step uses `out.dodBody` for the tracker comment** | ❌ | **Incorrect.** `finalise-step.ts:193` builds a hardcoded string: `` `✅ Definition of Done verified — accepted.${prUrl…}` ``. `out.dodBody` is **never read** anywhere in `src/mastra/pipeline*`. |

---

## 1. Technical Accuracy

**Status:** ISSUES FOUND (1 important diagnosis inaccuracy)
**Hallucinations Detected:** 0

#### Important — Technical Background claim #3 is inaccurate
- **Location:** §3 Technical Background, confirmed-root-cause item 3; mirrored in review #1.
- **Issue:** Claims the step "only uses `out.dodBody` to build a tracker comment string (`finalise-step.ts:193`)." In reality the step builds a **hardcoded** one-line comment and ignores `out.dodBody` entirely. `out.dodBody` is `z.string().nullable()` (`finalise-output.ts`) and is currently **unwired across the whole pipeline**.
- **Why it matters:** An implementer reading "the step uses `out.dodBody`" would assume that field is already plumbed and reliable, then write the artifact from it — but it is nullable and never populated into the step today. The artifact-write must source its content deterministically (see Finding 2), not from an assumed-live `out.dodBody`.
- **Recommendation (applied):** Reword to: "the step builds a **hardcoded** stub comment (`finalise-step.ts:193`); `out.dodBody` **and** `out.accepted` are produced by the agent but **never read** by the step."

---

## 2. Implementation Plan Completeness

**Status:** GAPS FOUND → resolved by Q2

#### Important — Phase 2 should call the existing deterministic helpers
- **Location:** §6 Phase 2 ("Gate `success` on acceptance" / "Write the DoD artifact in the step ... using `out.dodBody` as the content").
- **Finding:** `finalise-output.ts` already exports two pure, `@mastra/core`-free, **unit-tested** helpers:
  - `evaluateAcceptance(dimensions, gate)` → `{ accepted, gaps }` (the FR10 acceptance matrix).
  - `buildDodBody(dimensions, gate, storyTitle, prNumber)` → full markdown DoD table with the `<!-- finalise-canonical-summary -->` marker.
  Both are covered by `finalise-output.spec.ts`. **Neither is called in production** — they are only *described in prose to the agent* (`instruction-baselines.ts:324`, `instruction-templates.ts:442`: "Then call buildDodBody logic: produce a markdown string …"). The agent is trusted to replicate tested logic in its head, then the step ignores the result.
- **Why it matters:** The task currently tells the implementer to gate on `out.accepted` and write `out.dodBody`. Both are agent replicas of the tested helpers, are nullable/ignored today, and re-introduce the non-determinism ADR 0001 wants removed. Calling the helpers directly in the step is strictly better: deterministic, already-tested, single source of truth.
- **Recommendation (applied):** Rewrite Phase 2 to:
  - Gate `success` by computing acceptance **in the step** via `evaluateAcceptance(out.dimensions, gate)` (treat `out.accepted` as a cross-check at most). On non-acceptance set a distinct terminal reason (not `success`) and return a blocking outcome.
  - Produce DoD artifact content **in the step** via `buildDodBody(out.dimensions, gate, title, prNumber)` (fall back to `out.dodBody` only if a helper input is unavailable). Reuse the same body for the tracker comment so the comment and artifact match.
  - **Input availability check:** confirm the `gate`, `storyTitle`/task title, and `prNumber` inputs that the helpers require are in step scope (`qaCycleTool` supplies the gate; `state.prUrl`/`prNumber` available). Add this as an explicit sub-step.

---

## 3. Consistency, Risk & Rollback

**Status:** CONSISTENT / ADEQUATE (unchanged from review #1)

Success Criteria still map to scope. The new finding does not change risk: MEDIUM (terminal-contract change → task.37 harness). Idempotency-on-re-entry (review #1 optional #3) remains the key resume-safety mitigation and is reinforced — calling `buildDodBody` deterministically makes the artifact content stable across re-runs (same inputs → same bytes), which helps the "no double-written/divergent artifact" guarantee.

#### Optional
1. **Tracker-comment unification** — once `buildDodBody(...)` is computed in the step, replace the hardcoded `dodBody` stub at `finalise-step.ts:193` with the same string so the PR comment and the `*.dod.*.md` artifact are byte-identical. (Net simplification; removes the divergent stub.)

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 2 (both applied)
1. **Fix diagnosis** — Technical Background #3: the step builds a hardcoded stub; `out.dodBody`/`out.accepted` are never read.
2. **Phase 2 → deterministic helpers** — call `evaluateAcceptance()` to gate success and `buildDodBody()` for the artifact content; add an input-availability sub-step. _Per Q2._

### Consider (Optional) — 1
1. Unify the tracker comment with the `buildDodBody()` output (drop the hardcoded stub at line 193).

---

## Implementation Readiness Assessment

**Score:** 9.5/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 10/10 (after diagnosis fix)
- Implementation Clarity: 10/10 (helpers named; deterministic path concrete)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — with the diagnosis correction and the deterministic-helper Phase 2 applied, the implementer has a concrete, tested-code-reusing path with no remaining guesswork.

---

## Next Steps

1. Implement Phase 2 stage-side using `evaluateAcceptance()` + `buildDodBody()`; write `task.{id}.dod.{N}.{name}.md` via `task-artifact-naming.ts`; re-read to verify; keep both side-effects idempotent.
2. Update the task.37 harness for the tightened terminal contract.
3. Re-run the task.39 controlled item; confirm `task.1` reaches `accepted` with a DoD artifact on the pushed branch.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, review #2)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard (re-review)
- **Task File:** `docs/tasks/task.43.finalise-accept-and-dod-fix/task.43.finalise-accept-and-dod-fix.md`
- **Code Consulted:** `finalise-step.ts`, `finalise-task-agent.ts`, `shared/finalise-output.ts` (+ `.spec.ts`), `instruction-templates.ts`, `instruction-baselines.ts`, `task-descriptor.ts`, `task-artifact-naming.ts`
- **Architecture Consulted:** ADR 0001 (engine-owned lifecycle; stage-owned deterministic side-effects)
- **Supersedes wording in:** review #1 §2 (repeated the `out.dodBody` comment-source claim)
