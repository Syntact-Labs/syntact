# Story Review Report: Story 11.1 — Snapshot persistence on existing LibSQL store

**Reviewed:** 2026-06-10
**Review Depth:** Standard
**Story Status:** Draft → **Ready for Development** (promoted by this review)
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-10

---

## Executive Summary

Story 11.1 is a verification-first, thin-wiring story whose entire technical surface was cross-checked against the live codebase and the installed `@mastra/*` packages. Every `[Source: ...]` claim that was spot-checked verifies, including the highest-risk one — `shouldPersistSnapshot` genuinely exists in `@mastra/core@1.38.0` with the exact `{ workflowStatus }` parameter shape the story uses. Epic alignment is verbatim and there are no critical or important issues.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered (output format; status promotion)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format for the review?**

- **User Decision**: Comprehensive report
- **Impact**: This file is generated; review runs on a dedicated feature branch.

**Q2: Status handling given a READY verdict (9/10, zero critical/important)?**

- **User Decision**: Promote to Ready for Development
- **Impact**: Status field updated, Change Log entry added, synced to GitHub issue #114.

_No clarifying questions about review findings were required — the story contained no genuine ambiguities, conflicts, or gaps needing user input. The only findings are optional polish (below)._

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a / I want / So that), Acceptance Criteria (numbered), Tasks/Subtasks (checkbox + AC mapping), Dev Notes, Testing, Manual Testing Steps, Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports. File name `story.11.1.snapshot-persistence.md` follows the DOTS convention. No unfilled placeholders in core sections (Dev Agent Record placeholders are expected for a Draft).

Tracker linkage verified: `github_issue: 114` in frontmatter, body cross-reference `[#114](https://github.com/Gamaroff/syntact/issues/114)` present and consistent, parent epic `[#47]` linked.

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED (verbatim)

The Story Statement matches epic.11 §11.1 word-for-word. ACs match the epic's Given/When/Then plus the "no new store, no migration" clause. The three Integration Verifications (IV1 existing workflows unchanged, IV2 snapshot row written, IV3 `tsc --noEmit` clean) are carried over exactly. PRD-relative ID (Story 6.1) is correctly tracked in frontmatter `prd_source`.

### Issues
None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against the live codebase and installed packages:

| Claim | Source cited | Verified |
|---|---|---|
| `MastraCompositeStore` with LibSQL `default` (`file:./mastra.db`); only `observability` split to DuckDB; `workflows`/snapshot domain falls through to LibSQL | `src/mastra/index.ts:57-68` | ✅ `index.ts:57-68` |
| Workflow passes `options: { onFinish, onError }` from `createCleanupHooks()`; new options must merge into that bag | `develop-story-workflow.ts:47,80` | ✅ lines 47, 75-81 |
| `shouldPersistSnapshot` is a real `createWorkflow` option taking `{ workflowStatus }` | `@mastra/core` durable-workflow source | ✅ `types.d.ts:360` — `(params: { stepResults, workflowStatus }) => boolean` |
| `classifyCleanup` preserves on suspend / HALT (terminalReason halt/absent) | `cleanup.ts:27-37` | ✅ `cleanup.ts:20-37` |
| Secrets boundary — only opaque `credentialsRef` in `state`/snapshot; resolved tokens on ephemeral `requestContext` (NFR8) | `resolve-credentials-step.ts:19-57` | ✅ lines 15-57 |
| `reportPath` already in state schema, rides the snapshot for free | `state.ts` | ✅ `state.ts:104` |
| `@mastra/core ^1.38.0` / `@mastra/libsql ^1.11.1` are the API contract | `tech-stack.md` | ✅ installed: core 1.38.0, libsql 1.11.1 |

**Anti-hallucination craftsmanship to commend:** rather than asserting a snapshot table name, the story explicitly flags the `workflow_snapshots` vs `mastra_*` ambiguity as an anti-hallucination note and defers the literal name to implementation-time inspection of `mastra.db`. This is exactly the right posture and removed the single most likely hallucination vector.

### Issues
None.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- **AC → Task mapping:** AC1 and AC2 are both referenced by Tasks 1–4; IV1/IV2/IV3 each map to a concrete task step. No orphaned ACs.
- **Dev Notes:** Cover mechanism, data models (no new model), file locations (specific paths), technical constraints, rollback plan, and testing approach. Self-contained — a developer can implement without external doc reading.
- **Testing:** Correctly identifies this as harness-level verification (tsc clean, build loads, real run writes a snapshot row, weatherAgent unaffected) and notes the strip-types boundary — a unit `.spec.ts` only if a pure `shouldPersistSnapshot` predicate is extracted.
- **Rollback plan:** Present and accurate (revert PR; no down-migration; additive table left in place).
- **Effort estimate:** `estimated_effort_hours: 2` present.

### Issues
#### Optional
- **(Optional / LOW)** The harness verification in Task 3 (boot app, drive the workflow to a `suspend()`/HALT, query SQLite before/after) is non-trivial wall-clock work; `2h` is plausible but on the lighter end. Within rubric tolerance — no change required, flagging only for sprint-planning awareness.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

Story, Tasks, Dev Notes, and the co-located plan file all agree: store routing, the additive-`options`-merge rule, the "verify the default before adding config" decision tree, and the strip-types testing boundary are stated identically across documents. No internal contradictions.

### Issues
None.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 9/10
- Tasks/Subtasks: 9/10
- Dev Notes: 10/10
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

ACs are measurable ("a snapshot row exists", "no pre-existing table altered"). Tasks are actionable with concrete commands and source anchors. Scope is correctly bounded — 4 tasks, verification-first, ~2h; no split warranted. This is not a UI story, yet Manual Testing Steps are present and adapted to the headless reality (Studio Workflows tab / `mastra api`) — a nice touch.

### Issues
#### Optional
- **(Optional)** Task 1 (line 54) and Dev Notes (line 88) render the store with the shorthand `LibSQLStore('file:./mastra.db')` / `DuckDBStore`, whereas the actual code uses `new LibSQLStore({ id, url })` and `new DuckDBStore({ path }).observability`. The plan file (lines 32-38) shows the accurate form, so there's no risk of misimplementation — purely cosmetic prose fidelity.
- **(Optional)** AC2 is phrased as a trailing "**And** ..." continuation of AC1 rather than a standalone numbered criterion. This mirrors the epic exactly, so it's defensible; a numbered AC2 would read marginally cleaner.

---

## 7. Previous Story Context

**Status:** N/A — first story in Epic 11.

The "Previous Story Insights" section correctly carries forward verified context from upstream epics (6/8/10/12) instead of fabricating an in-epic predecessor, and each carry-forward point is source-anchored.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 0
None.

### Consider (Optional) — 3
1. ✅ Note that `2h` is on the lighter end given the harness verification involved (awareness only).
2. ✅ Optionally align the shorthand store snippets (lines 54, 88) with the real `new LibSQLStore({...})` constructor form for prose fidelity.
3. ✅ Optionally promote AC2 from an "And ..." continuation to a standalone numbered criterion.

_All three are non-blocking polish items; none were applied as code-impacting fixes because none affect implementability. See Step 9.5 note below._

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 10/10
- Completeness: 9/10
- Consistency: 10/10
- Quality & Clarity: 9/10
- Previous Story Continuity: N/A

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ READY TO IMPLEMENT

**Justification:** Score ≥ 8 with zero critical and zero important issues; every high-risk technical claim verifies against installed code. The only findings are cosmetic optional polish.

---

## Next Steps

Story is ready for implementation:

1. Read Dev Notes and the co-located plan thoroughly before starting.
2. Follow the verification-first decision tree: confirm routing → verify auto-persist → only add `shouldPersistSnapshot` if the default doesn't cover Story 11.2's states.
3. Read the real snapshot table name from `mastra.db` at implementation time — do not assume it.
4. Run `/develop` to begin.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/stories/story.11.1.snapshot-persistence/story.11.1.snapshot-persistence.md
- **Parent Epic:** docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/epic.11.resume-durability-and-observability.md
- **Architecture Docs Consulted:** src/mastra/index.ts, develop-story-workflow.ts, cleanup.ts, resolve-credentials-step.ts, state.ts, @mastra/core types.d.ts, package.json
