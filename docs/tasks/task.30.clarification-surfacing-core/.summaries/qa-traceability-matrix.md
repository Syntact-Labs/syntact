# QA Traceability Matrix

**Task**: task.30.clarification-surfacing-core.md
**Generated**: 2026-06-24

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `renderClarificationsComment` renders every question + option from both review and QA payloads, with the upsert marker present; QA `point`/`gateVerdict` is surfaced when present. | `src/mastra/pipeline/gates/clarification-surface.spec.ts` (6 render cases) | `src/mastra/pipeline/gates/clarification-surface.ts` (renderClarificationsComment, lines 89–113) | full | — |
| SC2: `mapClarificationsToResume` returns an object that parses cleanly against `reviewClarificationsResumeSchema` and `qaClarificationsResumeSchema`, accepting both option-label and free-text answers. | `src/mastra/pipeline/gates/clarification-surface.spec.ts` (5 map cases) | `src/mastra/pipeline/gates/clarification-surface.ts` (mapClarificationsToResume, lines 122–149); `src/mastra/pipeline/gates/payloads/review-clarifications-payload.ts`; `src/mastra/pipeline/gates/payloads/qa-clarifications-payload.ts` | full | — |
| SC3: Invalid selection input is rejected (throws), not silently coerced. | `src/mastra/pipeline/gates/clarification-surface.spec.ts` (2 error cases: length mismatch, unknown label) | `src/mastra/pipeline/gates/clarification-surface.ts` (mapClarificationsToResume, lines 127–143) | full | — |
| SC4: `CLARIFICATION_REQUEST_MARKER` uses the `tracker:` namespace, is registered in `TRACKER_MARKERS`, and differs from `APPROVAL_REQUEST_MARKER`. | `src/mastra/pipeline/gates/clarification-surface.spec.ts` (1 marker case) | `src/mastra/pipeline/gates/clarification-surface.ts` (CLARIFICATION_REQUEST_MARKER, line 29); `src/mastra/pipeline/tracker/tracker-hooks.ts` (TRACKER_MARKERS.clarificationRequested, line 39) | full | — |
| SC5 (Performance): Both helpers are synchronous, allocation-light, and free of network/sandbox calls. | `src/mastra/pipeline/gates/clarification-surface.spec.ts` (all 16 cases execute inline, no async) | `src/mastra/pipeline/gates/clarification-surface.ts` (pure functions, zod parse + string ops only) | full | — |
| SC6 (Code Quality): Module is `@mastra/core`-free and type-strip-safe; both helpers covered by specs. | `src/mastra/pipeline/gates/clarification-surface.spec.ts` (16 cases) | `src/mastra/pipeline/gates/clarification-surface.ts` (import line 1: only `zod` value + type-only `Clarification`; header comment lines 4–18) | full | — |

---

**Summary**: 6 Success Criteria → 6 rows mapped. All specs co-located in `clarification-surface.spec.ts` (16 test cases covering render, map, error paths, and marker identity). All implementation in `clarification-surface.ts` (pure functions, no external dependencies except `zod`) and `tracker-hooks.ts` (marker registration). Coverage: **6/6 full**.
