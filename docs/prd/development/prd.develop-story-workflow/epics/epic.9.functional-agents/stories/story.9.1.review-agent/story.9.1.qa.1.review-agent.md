# QA Report: Story 9.1 — `reviewAgent` validate-and-apply + `Draft → Ready for Development` promotion

**Epic**: Epic 9 — Functional Agents
**Story**: 9.1 — reviewAgent
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-08
**Status**: CONCERNS

---

## Executive Summary

The `reviewAgent` and its supporting modules are implemented correctly and idiomatically. The full unit
suite passes (200/200, including 24 new tests for the pure review-output core and story-edit helper),
`tsc --noEmit` is clean, and the agent loads in the live `mastra dev` server alongside `weatherAgent`
(IV4). The behavioral integration verifications IV1 (Draft → promoted) and IV2 (needs-revision → fixes
applied, NOT promoted) were confirmed via the agent's actual on-disk fixture mutations.

The single concern is **incomplete end-to-end verification**: IV3 (≥ 1 structured clarification) and a
clean structured `result.object` capture could not be exercised because all available model credentials
were quota/credit-exhausted during verification, compounded by transient Gemini "high demand" on the
structuring pass. This is an environmental verification gap, not a code defect.

**Gate: CONCERNS · Quality Score: 90/100**

## Review Methodology

- Adaptive strategy: **direct tools** (small, well-documented backend story; tests pass; no
  auth/payment/security domains; first review).
- Re-review: N/A (first QA pass — no prior gate).

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status | Evidence |
| --- | ------ | -------- |
| AC1 — validate-and-apply, corrections, dual status-field promotion | ✅ PASS | `decideOutcome` + `promotionEdits` unit-tested; `applyStoryEdits`/`applyPromotion` unit-tested; IV1 confirmed promotion on disk (frontmatter `ready-for-development` + body `Ready for Development`) |
| AC2 — autonomous defaults, no QP1–QP3 interview | ✅ PASS | Encoded in `instructions`; no `AskUserQuestion` anywhere in agent/tools; agent never paused across runs |
| AC3 — HALT on NO-GO / un-promoted; gate ≥8/0-crit | ⚠️ PARTIAL | `decideOutcome` verdict/promote logic fully unit-tested (GO/NO-GO/score-cap); IV2 confirmed no-promotion on disk; structured `halt.shouldHalt` field not captured end-to-end (model quota) |
| AC4 — structured clarifications, always produced | ⚠️ PARTIAL | `clarificationSchema` + `isValidClarificationBatching` unit-tested; instructions populate `clarifications[]`; IV3 end-to-end emission not verified (model quota) |

### Integration Verifications

| IV | Status | Evidence |
| -- | ------ | -------- |
| IV1 — Draft fixture promoted | ✅ PASS | Agent promoted draft fixture (dual status fields) + applied a Story-statement fix via `storyEditTool` re-rooted at `workingDir` (FR21) |
| IV2 — needs-revision halts (no promotion) | ✅ PASS | Agent applied critical/important fixes but left status `Draft` |
| IV3 — ambiguous-AC → ≥ 1 clarification | ❌ NOT VERIFIED | Blocked — model quota/credit exhaustion + transient provider high-demand |
| IV4 — regression (weatherAgent + tsc + specs) | ✅ PASS | `tsc --noEmit` clean; 200/200 specs; both agents load in live server |

## Test Architecture Assessment

- **Co-location**: correct. Pure helpers `review-output.ts` and `story-edit.ts` have co-located
  `.spec.ts`; the `@mastra/core`-importing wrappers (`review-agent.ts`, `story-edit-tool.ts`) have no
  spec — matching the existing convention (`weather-agent.ts`, `story-status-tool.ts`) and the
  strip-types / extensionless-import constraint. This is by design, not a gap.
- **Coverage of testable logic**: strong. `decideOutcome` (GO/NO-GO/score-cap floor), `promotionEdits`,
  `isValidClarificationBatching`, `reviewOutputSchema`/`clarificationSchema` parse accept/reject,
  `replaceSection`/`applyPromotion`/`applyStoryEdits` (incl. absent-section, no-promote, unreadable-file
  paths) are all covered. 24 tests, all passing.

## Code Quality Review

- No `any`, `@ts-ignore`, `as any`, `console.*`, or hardcoded secrets in the new source.
- Named exports only; subpath imports; FR21 seam (`repoRoot(requestContext)`, throws when missing); no
  `process.cwd()`. ADR 0001 respected (no tracker/commit tools).
- Sound implementation decisions, documented in the story Dev Agent Record:
  `structuredOutput` wired at the `.generate()` call site (verified `@mastra/core` 1.38.0 API, not a
  constructor field); Gemini `jsonPromptInjection: true` requirement when tools + structured output.

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | No secrets; FR21 guards throw; restricted FR5 write surface; no tracker/commit tools; agent execs no target-repo code |
| Performance | ✅ PASS | Single agent call; pure helpers are linear string ops; no bottleneck |
| Reliability | ⚠️ CONCERNS | Structured-output-after-tools pass unreliable on flash + transient high-demand; no agent-layer retry; IV3 + `result.object` unverified end-to-end |
| Maintainability | ✅ PASS | Pure/thin split; 24 co-located tests; documented decisions; additive registration |

## Issues Found

### MEDIUM Severity (1)

#### Issue 1: IV3 + structured `result.object` not verified end-to-end

**Severity**: MEDIUM · **Category**: Reliability / Verification
**Observation**: The clarifications path (AC4 / IV3) and a clean structured `result.object` could not be
captured. All credentialed models were quota/credit-exhausted (gemini-2.5-pro free-tier = 0;
anthropic/openai credit = 0; gemini-2.5-flash daily quota exhausted during verification), and the Gemini
structuring pass returned empty under transient "high demand".
**Impact**: AC4 and the structured-output contract are unit-tested at the schema/logic level but not
demonstrated end-to-end. No code defect identified.
**Recommendation**: Re-run the throwaway harness against the ambiguous-AC fixture with a quota-available
model (reasoning tier preferred for reliable structured-output-after-tools). For Epic 10, pass
`structuredOutput.jsonPromptInjection = true` for Gemini models and add retry on the structuring pass.
**Gate Recommendation**: CONCERNS (not FAIL — no defect; environmental verification gap).

### LOW Severity (1)

#### Issue 2: Structured-output reliability on flash tier

**Severity**: LOW · **Category**: Reliability
**Observation**: Flash is weaker at producing the final structured JSON after tool calls; the story
recommended a reasoning tier (currently credit-blocked).
**Recommendation**: Switch to a reasoning-tier model once credentials allow (one-line change).

## Final Assessment

### Gate Status: CONCERNS

**Rationale**: Implementation is complete, correct, type-safe, and unit-tested (200/200); IV1/IV2/IV4
pass. The only gap is environmental end-to-end verification of IV3 + structured output — no code defect.
Not a merge blocker for the epic branch; the gap should be closed when a quota-available model is
configured.

### Deployment Recommendation: APPROVED WITH CONCERNS

### Next Steps

1. (Follow-up) Re-verify IV3 + `result.object` with a quota-available, reasoning-tier model.
2. (Epic 10) Caller passes `jsonPromptInjection: true` for Gemini + retry on the structuring pass.

---

**QA Report Reference**: `story.9.1.qa.1.review-agent.md` (co-located)
**Gate File**: `story.9.1.gate.1.review-agent.yml` (co-located)
