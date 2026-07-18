# Sprint Review Summary — Story 11.2: suspend() / run.resume() round-trip

**Epic:** Epic 11 — Resume Durability & Observability
**Status:** ✅ Accepted (2026-06-10)
**PR:** [#119](https://github.com/Gamaroff/syntact/pull/119) → `feature/epic.11.resume-durability-and-observability`
**QA Gate:** PASS (100/100)

## Summary

A run suspended mid-pipeline now resumes from the correct stage with state intact, composing with the Epic 6 re-materialize gate so a cold-process resume rebuilds `workingDir` from `origin` first (FR12a). Settled the load-bearing unknown empirically: on `run.resume()`, `@mastra/core 1.38.0` re-enters at the **suspended step and does not replay the spine** — so the caller (mechanism A) must re-materialize first and supply a fresh, never-snapshotted `requestContext`.

## Acceptance Criteria Met

- **AC1** — Resume from correct stage with state intact (FR12): proven by the harness (gate ran once, no replay; durability fields preserved).
- **AC2** — Cold-process re-materialize before resume (FR12a): entrypoint cold branch reusing Epic 6 `reMaterialize`; unit-tested via `re-materialize.spec.ts` + `validateColdReclone`.
- **AC3** — Warm resume <2s (NFR3): measured **341ms**.

## Key Features Implemented

- `resume-run.ts` — `resumeDevelopStoryRun()` resume entrypoint (mechanism A): warm re-attach / cold re-clone → `run.resume({ requestContext })`. NFR8-safe.
- `resume-readiness.ts` (+ spec) — pure, strip-types-safe snapshot/cold-field predicates (12 tests).
- `resume-run.harness.ts` — runnable `tsx` round-trip proof (throwaway `suspend()` → resume).

## Testing & QA

- 490/490 unit tests pass (12 new); `tsc --noEmit` clean; `mastra build` successful.
- Harness round-trip PASSED: re-entry at suspended step, state intact, warm resume 341ms, tree re-attached not re-cloned.
- QA gate PASS (100/100); all four NFRs PASS.

## Security & Compliance

- **NFR8:** resolved git credential set on `requestContext` only — never `setState`/snapshot/log; error messages secret-free.
- **Compliance:** N/A (headless backend primitive).

## Known Limitations / Future Work

- Live cold-process kill-and-resume (IV1/FR12a) is a documented manual step (unit-tested + tsc-verified); recommend an integration-environment pass before Epic 11 closes.
- The verification-scoped suspend trigger (`resume-run.harness.ts`) is replaced by the real resume-detector HALT in Story 11.3.

## Impact

First consumer proving Story 11.1's persisted snapshot is resumable — unblocks Story 11.3 (resume-detector HALT) and the Epic 13 approval-gate suspends.
