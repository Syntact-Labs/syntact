# Sprint Review Summary — Task 23: Deduplicate the resolve step + helper into a shared neutral module

**Status:** ACCEPTED ✅
**Accepted:** 2026-06-20
**PR:** [#223](https://github.com/Gamaroff/syntact/pull/223) → develop
**Issue:** [#222](https://github.com/Gamaroff/syntact/issues/222)
**QA Gate:** PASS (100/100)

---

## Summary

Behaviour-preserving refactor collapsing the 65–80% copy-paste between the develop-task and develop-story Phase-0 work-item resolvers into a single neutral module, and severing the `develop-task → develop-story` pipeline cross-import. Resolution behaviour is byte-equivalent for both pipelines.

## Success Criteria Met

- Shared `walk`/`escapeRegExp`/glob/fs-ops/classify/canonical/status scaffolding lives in one neutral module (`src/mastra/pipeline/steps/resolve-work-item-common.ts`); both resolvers call it.
- `ResolveFsOps`/`matchGlob`/`globToRegExp` moved into the neutral module; the `develop-task → develop-story` pipeline cross-import is eliminated.
- Both resolvers retain their exact work-item-specific behaviour and written-field sets (story `epic:` precondition + parent-epic lookup; task bare-id + registry cross-check).
- The six agent pairs are unchanged.
- Resolution behaviour byte-equivalent; no persisted-state change.

## Key Changes

| File | Change |
| --- | --- |
| `src/mastra/pipeline/steps/resolve-work-item-common.ts` | **New** neutral module (helpers, fs-ops/glob primitives, parameterised `resolveCommonForm` + `classifyStatusGate`) |
| `src/mastra/pipeline/steps/resolve-work-item-common.spec.ts` | **New** unit tests for the shared module |
| `src/mastra/pipelines/develop-task/resolve-task{,-step,.spec}.ts` | Slimmed to thin wrappers; imports repointed off `develop-story` |
| `src/mastra/pipelines/develop-story/resolve-story{,-step,.spec}.ts` | Slimmed to thin wrappers; glob/fs-ops primitives moved out to the neutral module |

## Testing & QA

- `npm run typecheck` clean; `npm run lint` clean (exit 0).
- `npm test` — 946 pass / 0 fail (incl. new common spec + both resolver specs).
- Resolve module specs — 50 pass / 0 fail.
- develop-task + develop-story resume harnesses — 3 pass / 0 fail.
- QA gate: PASS (100/100); NFRs all PASS (Security/Performance/Reliability/Maintainability).

## Impact

Single source of truth for work-item resolution; the drift-prone 65–80% copy-paste and the cross-pipeline coupling are eliminated. No external/runtime behaviour change.

## Known Limitations / Future Work

- The six agent pairs remain duplicated by an architectural (Mastra registry) constraint — explicitly out of scope. A `createPipelineAgent` boilerplate helper was deferred as low-value.
