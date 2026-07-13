# Sprint Review Summary: Story 6.6 — Working-dir / sandbox cleanup + orphan GC

**Story:** story.6.6.cleanup-orphan-gc
**Status:** ✅ Accepted
**Accepted:** 2026-06-06
**PR:** [#61](https://github.com/Gamaroff/syntact/pull/61) → `feature/epic.6.workspace-provisioning-multi-repo-isolation`
**Issue:** [#56](https://github.com/Gamaroff/syntact/issues/56)

## Summary

Delivered the FR23/D2 terminal-state cleanup for per-run workspaces as importable, dependency-injected modules — the teardown half of Phase -1 workspace provisioning (Epic 6). Per-run working dirs and sandboxes are torn down on clean completion and gate deny/abort, but **preserved** on suspend/HALT (the resume anchor Story 6.5 re-materializes from). An out-of-band TTL orphan sweeper reclaims dirs left by hard kills, strictly within the workspace root and structurally incapable of touching the LibSQL snapshot store.

## Acceptance Criteria Met

- **AC1** — Deterministic D2 cleanup-disposition predicate (`classifyCleanup`/`shouldCleanup`).
- **AC2** — `cleanupRun` best-effort sandbox `destroy()` + working-dir removal (secret-free, never throws).
- **AC3** — Suspend/HALT preserve the working dir + snapshot (cleanup is a filesystem no-op).
- **AC4** — `sweepOrphans` TTL GC, scope-guarded to `workspaceRoot`, skips in-flight runs.
- **IV1–IV7** — all verified (unit tests + tsc clean + index.ts unchanged).

## Key Features Implemented

- `classifyCleanup` / `shouldCleanup` — pure D2 disposition predicate
- `cleanupRun` — best-effort, secret-free sandbox + working-dir teardown
- `sweepOrphans` — out-of-band TTL orphan sweeper with path-escape scope guard + `isActive` guard
- `createCleanupHooks` — `{ onFinish, onError }` lifecycle-hook factory
- Additive optional `terminalReason` state field (`completed|deny|abort|halt`)

## Technical Details / Files

- **Added:** `src/mastra/workspace/develop-story/cleanup.ts`
- **Added:** `src/mastra/workspace/develop-story/cleanup.spec.ts`
- **Modified:** `src/mastra/workflows/develop-story/state.ts` (additive `terminalReason`)

The module is relative-import-free (only `node:*` + type-only `@mastra/core/*`), so the entire surface is `node:test`-covered via dependency injection — no tsc-only step.

## Testing & QA

- **Tests:** 11 new `node:test` cases; 61/61 full suite pass.
- **Type-check:** `tsc --noEmit` exit 0 (IV7).
- **Isolation:** `src/mastra/index.ts` unchanged (IV6).
- **QA Gate:** PASS (100/100) — `story.6.6.gate.1.cleanup-orphan-gc.yml`.

## Security & Compliance

- Secret-free teardown logging (NFR8); no credential read/stored.
- Sweeper scope guard prevents path escape (FR21); snapshot store unreachable.
- No regulatory areas applicable (headless framework module).

## Known Limitations / Future Work

- Wiring `createCleanupHooks` into `createWorkflow(onFinish/onError)` and scheduling `sweepOrphans` (cron/interval/CLI) → **Epic 12 (Workflow Foundation)**.
- Writing `state.terminalReason` (deny/abort vs halt) → **Epics 12 / 13.6**.
- Snapshot-retention TTL (LibSQL side) → the store's own concern (out of scope).

## Impact

Closes out the Epic 6 provisioning lifecycle (contract → clone → sandbox → auth → re-materialize → **cleanup**). Resources are reclaimed without destroying a resumable run's recovery anchor.
