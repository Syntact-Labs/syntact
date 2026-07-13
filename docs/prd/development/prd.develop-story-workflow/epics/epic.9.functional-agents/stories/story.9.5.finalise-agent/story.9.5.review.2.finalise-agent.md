# Story Validation Report: Story 9.5 — `finaliseAgent` — five-dimension DoD verification + acceptance

**Validated:** 2026-06-09
**Validation Depth:** Standard
**Story Status:** Draft
**Verdict:** ✅ GO
**Implementation Readiness Score:** 9/10

> **Implementation Status**: ✅ Important recommendations implemented — 2026-06-09

---

## Executive Summary

Story 9.5 is in excellent shape after the Round 1 review fixes were applied. The five-dimension DoD fan-out design, ADR 0001 boundary enforcement, re-finalise idempotency, and test strategy are all correctly specified and consistent with the patterns established by Stories 9.1–9.4. Three residual Important issues were found — two instances of `await result.object` (should be `result.object`, synchronous) that remain in the Data Models section and Manual Testing Steps, and a single sentence in the Acceptance-path frontmatter writes paragraph that still names `storyStatusTool` instead of `storyEditTool`. None are blockers. All three have been applied automatically.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all applied)
**Optional Improvements:** 1 💡

**Confidence Level for Successful Implementation:** High

---

## Verdict Justification

Score 9/10, zero Critical issues → **GO**. Three Important issues were residual `await result.object` and one tool-name inconsistency — all targeted, low-risk fixes applied in validate-and-apply mode.

---

## Scoring Breakdown

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 9/10 | All required sections present; QA Handoff placeholders acceptable for Draft |
| Epic Alignment | 9/10 | ACs 1–4 + IV1–IV5 fully implement the single epic combined AC |
| Technical Accuracy | 8/10 | 3 residual `await`/tool-name inconsistencies (all fixed) |
| Completeness | 9/10 | All 7 tasks specified; unit test coverage for all helpers including ported ones |
| Consistency | 8/10 | result.object pattern consistent after fixes; model reference OK (Task 3 uses agentModelConfig) |
| Quality & Clarity | 9/10 | Extremely detailed; WAIVED path precision; throwaway harness fixtures concrete |
| Previous Story Context | 9/10 | Correctly builds on 9.4; no continuity breaks |

**Overall:** 9/10

---

## 1. Template Structure Compliance — PASS

All required sections present. File naming (`story.9.5.finalise-agent.md`) correct. QA Handoff placeholders acceptable for Draft. Change Log populated.

---

## 2. Epic Alignment — ALIGNED

Story 9.5 ACs 1–4 comprehensively implement the epic's combined AC:
- Five-dimension fan-out + accept only when all PASS + PASS/WAIVED gate → AC1 + AC2 ✓
- Produces DoD body for marker-keyed idempotent upsert PR comment → AC3 ✓
- Carries `prNumber` + writes acceptance-path frontmatter fields → AC4 ✓
- ADR 0001 boundary enforced throughout ✓

---

## 3. Technical Accuracy — ISSUES FOUND (all applied)

### Important

- **`await result.object` in Data Models section**: Dev Notes §Data Models intro says "read via `await result.object`" — contradicts the established synchronous pattern from Story 9.4 and the corrected API Spec in this story. ✅ Fixed: changed to `result.object`.

- **`const out = await result.object` in Manual Testing Steps**: Step 1 of the throwaway harness procedure still uses `await result.object`. ✅ Fixed: changed to `result.object`.

- **`storyStatusTool` in Acceptance-path frontmatter writes intro sentence**: The paragraph's opening sentence says "via the standard `storyStatusTool` write surface" — `storyStatusTool` is read-only; the correct tool is `storyEditTool`. The closing sentence of the same paragraph correctly named `storyEditTool`. ✅ Fixed: corrected intro sentence.

---

## 4. Completeness & Gaps — COMPLETE

All seven tasks are specified:
- Task 0: `storyEditTool` extension for acceptance-path frontmatter writes ✓
- Task 1: `finalise-output.ts` pure core module + schema + helper functions ✓
- Task 2: DoD dimension fan-out helpers (4 ported + 1 new NFR) ✓
- Task 3: `finaliseAgent` construction + wiring ✓
- Task 4: Registration in `src/mastra/index.ts` ✓
- Task 5: Throwaway harness IV1–IV4 ✓
- Task 6: Regression gate IV5 ✓

Unit tests are now specified for all five dimension helpers, `evaluateAcceptance`, `buildDodBody`, and both schemas.

---

## 5. Consistency & Conflicts — CONSISTENT (after fixes)

After the three Important fixes, the story is internally consistent. `result.object` appears correctly throughout. `storyEditTool` is the named write tool in both the tools list, Task 3 bullets, Dev Notes §File Locations, and the corrected Acceptance-path writes section.

---

## 6. Quality & Clarity

**Clarity Scores:**

| Dimension | Score |
|-----------|-------|
| Story Statement | 9/10 |
| Acceptance Criteria | 9/10 |
| Tasks / Subtasks | 9/10 |
| Dev Notes | 9/10 |
| Testing Guidance | 9/10 |

**Overall Clarity:** 9/10

Story 9.5 is the most technically complete story in Epic 9. The five-dimension fan-out rationale, the WAIVED-path precision, the ADR 0001 boundary, the re-finalise idempotency, and the acceptance decision matrix are all clearly documented with concrete fixture descriptions.

### Optional

- **API Spec §Model** still says "provider-prefixed string per FR7 (weatherAgent precedent is `google/gemini-2.5-flash`)" — Task 3 correctly references `agentModelConfig` from `../model-config`. The API Spec note is slightly inconsistent but harmless; implementation will use `agentModelConfig` as Task 3 specifies. No action required (optional).

---

## 7. Previous Story Context — CONSISTENT

Correctly builds on Story 9.4 (`qaFixAgent`):
- Same construction pattern (`new Agent` + `agentModelConfig` + pure core module)
- `blocker` shape reused from 9.4 §Data Models
- `test-runner-strip-types-constraints` rule correctly applied
- `qaCycleTool`, `artifactVerificationTool`, `alwaysLoadContextTool`, `storyStatusTool` correctly reused from 9.1–9.4

---

## Summary of Findings

### Must Fix (Critical) — 0

None.

### Should Fix (Important) — 3 (all applied)

1. ✅ `await result.object` in Data Models section → `result.object`
2. ✅ `const out = await result.object` in Manual Testing Steps → `const out = result.object`
3. ✅ `storyStatusTool` in Acceptance-path intro sentence → `storyEditTool`

### Consider (Optional) — 1

1. API Spec §Model — align "provider-prefixed string" note with Task 3's `agentModelConfig` reference. Low-risk inconsistency; implementation will use Task 3 as the guide.

---

## Next Steps

Story is ready for implementation. Run `/develop` to begin.

---

## Validation Metadata

- **Mode:** validate-and-apply (invoked by develop-story orchestrator; applied Important fixes + promoted status on GO)
- **Validation Date:** 2026-06-09
- **Validation Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.5.finalise-agent/story.9.5.finalise-agent.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
- **Architecture Docs Consulted:** `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`, `docs/architecture/concepts/coding-standards.md`, `src/mastra/agents/develop-story/qa-fix-agent.ts`, `src/mastra/tools/develop-story/story-edit.ts`

---

*Generated by /review-story --validate (validate-and-apply mode). Critical + important fixes applied; status promoted to Ready for Development.*
