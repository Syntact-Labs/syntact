# Sprint Review Summary — Task 30: Clarification Surfacing Core

**Task**: [task.30.clarification-surfacing-core.md](./task.30.clarification-surfacing-core.md)
**Status**: ✅ Accepted — 2026-06-24
**PR**: [#238](https://github.com/Gamaroff/syntact/pull/238) → develop
**Epic**: 13 — Supervised Execution & Approvals

---

## Summary

Delivered the foundation module for surfacing review/QA clarification questions to humans and mapping their answers back into the gate resume shape. One pure, type-strip-safe module (`src/mastra/pipeline/gates/clarification-surface.ts`) now provides the single rendering + answer-marshalling implementation that the three downstream surfaces (tasks 31–33) will reuse instead of each hand-rolling it.

## Success Criteria Met

- ✅ `renderClarificationsComment` renders every question + option from both review and QA payloads, marker present, QA `point`/`gateVerdict` surfaced when present.
- ✅ `mapClarificationsToResume` returns objects valid against both `reviewClarificationsResumeSchema` and `qaClarificationsResumeSchema`, accepting option-label and free-text answers.
- ✅ Invalid selection input throws (length mismatch / unknown label), never silently coerced.
- ✅ `CLARIFICATION_REQUEST_MARKER` uses the `tracker:` namespace, registered in `TRACKER_MARKERS`, distinct from `APPROVAL_REQUEST_MARKER`.
- ✅ Both helpers synchronous, allocation-light, no network/sandbox.
- ✅ Module `@mastra/core`-free, type-strip-safe; covered by 12 co-located specs.

## Key Features Implemented

- **`renderClarificationsComment(payload, opts?)`** — marker-prefixed Markdown rendering of batched clarification questions, with optional QA context line and a surface-specific footer (`comment` / `runner` / `skill`); defensively zod-parses the `unknown` payload.
- **`mapClarificationsToResume<S>(batches, selections, resumeSchema)`** — generic over the gate resume schema; supports AskUserQuestion's "Other" free-text path; validates output through the supplied schema.
- **`CLARIFICATION_REQUEST_MARKER`** + `TRACKER_MARKERS.clarificationRequested` — stable marker enabling idempotent comment upsert.

## Files Modified

| File | Change |
|------|--------|
| `src/mastra/pipeline/gates/clarification-surface.ts` | New — renderer + mapper + marker + exported types |
| `src/mastra/pipeline/gates/clarification-surface.spec.ts` | New — 12 co-located unit specs |
| `src/mastra/pipeline/tracker/tracker-hooks.ts` | Added `clarificationRequested` to `TRACKER_MARKERS` |
| `docs/tasks/task-registry.md` | Registered task 30 (Completed) |

## Testing & QA

- **QA Gate**: PASS (100/100) — `task.30.gate.1.clarification-surfacing-core.yml`
- **Tests**: 1031/1031 pass (12 new clarification-surface cases); typecheck clean; lint 0 errors.
- **NFRs**: Security / Performance / Reliability / Maintainability — all PASS.
- **DoD**: All criteria verified (4 parallel checks) — `task.30.dod.1.clarification-surfacing-core.md`.

## Impact

Purely additive — nothing imports the new module yet, so every existing pipeline path is byte-identical (empty `approvalGates` runs unchanged). Unblocks tasks 31 (tracker comments), 32 (CLI runner), and 33 (skill bridge), which consume this single import surface.

## Known Limitations / Future Work

- The `header` chip's ≤12-char guidance is documented but not enforced (pre-existing `clarificationSchema` behaviour — out of scope).
- End-to-end exercise of the free-text "Other" path against a live gate resume is deferred to task.33.
