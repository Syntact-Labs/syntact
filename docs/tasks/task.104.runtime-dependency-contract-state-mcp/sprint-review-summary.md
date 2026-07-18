# Sprint Review Summary — Task 104

**Task:** Storage/state backend contract + selection seam & MCP surface audit
**Status:** ✅ Accepted (2026-07-13)
**PR:** [#423](https://github.com/Gamaroff/syntact/pull/423) → develop · **Issue:** [#401](https://github.com/Gamaroff/syntact/issues/401) (closed)
**QA Gate:** PASS (100/100, 2 cycles) · **Effort:** ~16h (est.)

## What shipped

Two runtime-dependency seams hardened for portability (Production-Roadmap A5 + A6):

1. **Storage-backend selection seam** — an additive `SYNTACT_STORAGE_BACKEND` seam (`resolveStorageBackend` / `createCompositeStorage` in `src/mastra/storage-backend.ts`, `local` default) mirroring the sandbox `resolveProvider` precedent. The `local` branch builds the byte-for-byte current LibSQL + DuckDB composite store, so an unconfigured runtime is unchanged; a deployer points at a durable backend by config, and a non-`local` key fails fast with an actionable error.
2. **MCP surface audit** — recorded the runtime's actual MCP dependency (**none**), exhaustive across all 11 tool-bearing agents; external effects are direct SDK clients (octokit/jira.js/fetch), not MCP.
3. **Portable contract** — `docs/deployment/storage-state-contract.md`: two-domain backend requirements (traced to `index.ts`), the seam + `local` default, the observability retention/rotation requirement (observed ~5.7 GB `observability.duckdb`), deploy-time connection injection, and the MCP audit result.

## Files

- **Added:** `src/mastra/storage-backend.ts`, `src/mastra/storage-backend.spec.ts`, `docs/deployment/storage-state-contract.md`
- **Modified:** `src/mastra/index.ts` (route storage through the seam), `docs/tasks/task-registry.md`

## Quality

- Full suite green (typecheck + lint + tests, exit 0; +5 new `storage-backend` tests).
- 2 QA cycles: cycle 1 CONCERNS (weak local-branch test) → qa-fix strengthened it (pins composite id + per-domain backend engine) → cycle 2 PASS.
- Adversarial diff code review: local construction confirmed byte-for-byte identical, imports clean, types sound.

## Known limitations / future

- Empty-string `SYNTACT_STORAGE_BACKEND=""` throws at boot (advisory) — intentional parity with `sandbox.ts` `resolveProvider`; harden both seams together if ever changed.
- Wiring a specific durable backend to the non-`local` branch is out of scope (deploy-time decision per the contract).

## Demo

`SYNTACT_STORAGE_BACKEND` unset → runtime boots with the current local LibSQL + DuckDB store (unchanged). Setting it to an unwired durable id → clear boot-time error pointing at the contract.
