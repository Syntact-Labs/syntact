# Sprint Review Summary — Story 9.1: `reviewAgent`

**Story:** story.9.1.review-agent — reviewAgent validate-and-apply + Draft → Ready for Development promotion
**Status:** ✅ ACCEPTED (conditional) · 2026-06-08
**PR:** [#94](https://github.com/Gamaroff/syntact/pull/94) → `feature/epic.9.functional-agents`
**GitHub Issue:** [#87](https://github.com/Gamaroff/syntact/issues/87)
**QA Gate:** ⚠️ CONCERNS (90/100)

## Summary

Delivered the develop-story pipeline's review reasoning node — `reviewAgent` — an autonomous Mastra
agent that runs review-story validate-and-apply: scores story readiness across seven categories, applies
critical + important fixes to the story document, and promotes `Draft → Ready for Development` on a GO,
with no human in the loop.

## Acceptance Criteria Met

- **AC1** — validate-and-apply, applies corrections, dual status-field promotion: ✅
- **AC2** — autonomous sub-gate defaults; never runs QP1–QP3 interview: ✅
- **AC3** — HALT on NO-GO / un-promoted; GO ⇔ score ≥ 8 ∧ 0 critical (score-cap floor): ✅ implemented
- **AC4** — structured clarifications always produced: ✅ implemented (IV3 e2e deferred — see below)

## Key Features Implemented

- `reviewAgent` (`src/mastra/agents/develop-story/review-agent.ts`) — `new Agent` on the `weatherAgent`
  pattern; instructions encode validate-and-apply, autonomous defaults, HALT rules, always-produce
  clarifications. Structured output read via `.generate(..., { structuredOutput: { schema } })`.
- Pure review-output core (`review-output.ts`) — `reviewOutputSchema`, `clarificationSchema`,
  `decideOutcome`, `promotionEdits`, `isValidClarificationBatching`.
- Restricted FR5 story-edit write surface (`story-edit.ts` + `story-edit-tool.ts`) — section replace +
  dual-status promotion, re-rooted at `repoRoot(requestContext)` (FR21); no tracker/commit tools (ADR 0001).
- Additive registration in `src/mastra/index.ts`.

## Technical Details

- **Files added:** `review-output.ts` (+ spec), `review-agent.ts`, `story-edit.ts` (+ spec),
  `story-edit-tool.ts`. **Modified:** `src/mastra/index.ts`.
- **Model:** `google/gemini-2.5-flash` (only credentialed model on this account).
- **Key decision:** `structuredOutput` is a `.generate()` execution option in `@mastra/core` 1.38.0
  (not a constructor field); Gemini + tools requires `jsonPromptInjection: true`.

## Testing & QA

- Unit: 200/200 (`npm test`); 24 new tests. `tsc --noEmit` clean.
- Integration: IV1 (Draft → promoted) ✅, IV2 (needs-revision → no-promote) ✅, IV4 (regression) ✅.
- IV3 (≥1 clarification) + clean structured `result.object`: deferred (model quota exhaustion).

## Security & Compliance

- Security: PASS — FR21 guards, restricted FR5 write surface, no tracker/commit tools, no secrets.
- Compliance: N/A — headless backend agent.

## Known Limitations / Future Work

- **IV3 + structured-output e2e verification** (conditional follow-up before epic→develop merge): re-run
  with a quota-available reasoning-tier model. Epic 10 caller must pass `jsonPromptInjection: true` for
  Gemini and add retry on the structuring pass.
- Model is flash-tier (quota-constrained account); a reasoning tier is preferred for reliable
  structured-output-after-tool-calls — a one-line change once credentials allow.

## Impact

Establishes the first Epic 9 functional agent and the structured-output + restricted-write-surface
pattern (FR5/FR21/ADR 0001) that stories 9.2–9.7 will follow.
