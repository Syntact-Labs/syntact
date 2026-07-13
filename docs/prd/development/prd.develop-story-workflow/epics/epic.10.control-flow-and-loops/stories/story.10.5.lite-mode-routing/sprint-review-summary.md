# Sprint Review Summary: Story 10.5 — Lite-mode routing

**Status:** ✅ Accepted
**Acceptance Date:** 2026-06-10
**Epic:** Epic 10 — Control flow and loops
**PR:** [#112](https://github.com/Gamaroff/syntact/pull/112) → `feature/epic.10.control-flow-and-loops`
**GitHub Issue:** #107

## Summary

Added FR17 lite-vs-standard routing for the traceability mapper in the develop-story workflow. Lite mode skips the mapper and prepends a direct-tools-only directive to the qaStory agent; standard mode runs the mapper only when the story has an Acceptance Criteria section with more than two numbered ACs. All changes are additive — the workflow chain and the QA loop's gate-exit/cap logic are unchanged.

## Acceptance Criteria Met

- ✅ Lite mode skips the mapper and directs qaStory to direct-tools-only.
- ✅ Standard mode with >2 ACs runs the mapper and injects coverage context; ≤2 ACs / no AC section skips it without the lite directive.
- ✅ Routing signals (`hasSuccessCriteriaTable`, `acCount`) read from state, not re-derived at QA time (R3-24).
- ✅ Finalise / commit still run in both modes.
- ✅ IV1a–IV1c, IV2 (regression), IV3 (`tsc --noEmit`).

## Key Features Implemented

- New pure predicate `shouldRunTraceabilityMapper` (`lite-mode-check.ts`) — the single FR17 routing decision point.
- `detect-lite-mode-step` now parses the resolved story file's AC section (heading-bounded numbered-item regex) and emits the gate signals.
- `qa-loop-body-step` gates the `traceabilityMapperAgent` (cycle-1-only; cycles 2+ reuse the serialized `mapperContext`) and prepends the coverage/lite preamble to the qaStory prompt.

## Technical Details — Files Modified/Created

| File | Change |
|------|--------|
| `src/mastra/workflows/develop-story/state.ts` | +3 additive fields (`hasSuccessCriteriaTable`, `acCount`, `mapperContext`) |
| `src/mastra/workflows/develop-story/steps/detect-lite-mode-step.ts` | AC-count parsing + signal emission |
| `src/mastra/workflows/develop-story/steps/lite-mode-check.ts` | NEW — pure `shouldRunTraceabilityMapper` predicate |
| `src/mastra/workflows/develop-story/steps/lite-mode-check.spec.ts` | NEW — 5-scenario spec |
| `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts` | mapper gate + lite/coverage preamble injection |

## Testing & QA

- **Unit tests:** `npm test` → 479/479 pass (5 new routing scenarios).
- **Type check:** `tsc --noEmit` → clean.
- **QA gate:** PASS (100/100), 0 issues. NFR: Security/Performance/Reliability/Maintainability all PASS.

## Security & Compliance

- Security: PASS — additive routing, no secrets, no new attack surface, ADR 0001 compliant (`.generate()` only).
- Compliance: N/A — internal workflow routing, no regulated/user-facing surface.

## Known Limitations / Future Work

- Task 6 behavioral fixtures (agent-stub assertions) are verified via `tsc --noEmit` + the regression suite rather than a `.spec.ts`, because `qa-loop-body-step.ts` imports `@mastra/core` (excluded from the strip-types runner).
- Story 12.3 will replace the `detect-lite-mode` stub's `pipelineMode` decision with the full FR3 three-condition detection; this story's signal-emission is forward-compatible and additive.
