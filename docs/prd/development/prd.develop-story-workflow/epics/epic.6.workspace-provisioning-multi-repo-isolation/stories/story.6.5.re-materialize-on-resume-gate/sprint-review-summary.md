# Sprint Review Summary — Story 6.5: Re-materialize-on-resume gate

**Epic:** Epic 6 — Workspace provisioning & multi-repo isolation
**Status:** ✅ Accepted (2026-06-06)
**PR:** [#60](https://github.com/Gamaroff/syntact/pull/60) (targets the epic branch)
**GitHub Issue:** [#55](https://github.com/Gamaroff/syntact/issues/55)

## Summary

Delivered the deterministic FR12a re-materialize-on-resume gate so a resumed run reconstructs its working tree
from `origin` — durability/approval suspends survive a cold process without losing committed work. Shipped as
importable modules + tests only (no workflow assembly, no `index.ts` change), consistent with the Epic 6 scope.

## Acceptance Criteria Met

- **AC1** — deterministic gate detects intact tree; warm path is a fast no-op (restores handles, no re-clone).
- **AC2** — cold tree re-runs Phase -1: credentialed re-clone + fetch + checkout story branch.
- **AC3** — re-provisions the sandbox bound to the re-materialized `workingDir`; writes `sandboxId` to state.
- **AC4** — branch absent on origin → clean `BranchAbsentError` blocking HALT (R3-14), secret-free message.
- **IV1–IV5** — all verified (cold reconstruct, warm no-op, branch-absent HALT, `index.ts` unchanged, tsc clean).

## Key Features Implemented

- `re-materialize.ts` — `isWorkingTreeReady` + `reMaterialize` (injected deps; node:test-covered) + error taxonomy.
- `rematerialize-gate-step.ts` — thin `createStep` gate wiring real Story 6.2/6.3/6.4 modules; discriminated-union halt.
- Additive optional `storyBranch` state field (writer: create-branch stage; first reader: this gate).

## Files Modified

- **Added:** `src/mastra/workspace/develop-story/re-materialize.ts`, `re-materialize.spec.ts`
- **Added:** `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts`
- **Modified:** `src/mastra/workflows/develop-story/state.ts` (additive `storyBranch`)

## Testing & QA

- 50/50 `node:test` cases pass (6 new); `tsc --noEmit` clean. QA gate: **PASS (100/100)**, 0 issues.

## Security & Compliance

- NFR8 honoured — resolved credential to `requestContext` only; secret-free error messages. No applicable regulatory areas (headless backend).

## Known Limitations / Future Work

- The gate step is `tsc`-only (not unit-run) by the 6.1–6.4 caveat; an end-to-end integration test belongs to
  the Workflow Foundation / Epic 11.2 assembly. Resume-detector (11.3), suspend/resume (11.2), cleanup/GC (6.6)
  are out of scope.
