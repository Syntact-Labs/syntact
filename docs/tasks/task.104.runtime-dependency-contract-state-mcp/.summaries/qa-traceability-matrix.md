# QA Traceability Matrix

**Task**: task.104.runtime-dependency-contract-state-mcp.md
**Generated**: 2026-07-13

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1 (Functional): `resolveStorageBackend` lives in its own module `src/mastra/storage-backend.ts`, imported by `index.ts`, resolving explicit → `SYNTACT_STORAGE_BACKEND` env → `local`, mirroring `resolveProvider` | `src/mastra/storage-backend.spec.ts` | `src/mastra/storage-backend.ts`, `src/mastra/index.ts` | full | — |
| SC2 (Functional): `MastraCompositeStore` construction routes through the resolver; the `local` branch builds the identical store as today | `src/mastra/storage-backend.spec.ts` | `src/mastra/storage-backend.ts`, `src/mastra/index.ts` | full | — |
| SC3 (Functional): MCP-surface audit recorded (surface = none), backed by source/dependency scan + exhaustive 11-agent inspection (demo/smoke fixtures noted non-runtime) | — | `docs/deployment/storage-state-contract.md` (§5), `package.json` (no MCP dep), `src/mastra/**` (grep = 0 matches) | integration | Doc-and-scan deliverable; no unit spec (grep/dependency audit is the reproducible evidence, verified: `src/` grep 0 matches, `package.json` no MCP) |
| SC4 (Performance): contract names observed multi-GB `observability.duckdb` growth as a generic retention/rotation requirement a durable backend must satisfy | — | `docs/deployment/storage-state-contract.md` (§4, ~5.7 GB) | integration | Documentation criterion — no executable test; verified present in contract §4 |
| SC5 (Code Quality): seam defaults to `local` and mirrors `SYNTACT_SANDBOX_PROVIDER` / `resolveProvider`; unit test pins the default | `src/mastra/storage-backend.spec.ts` | `src/mastra/storage-backend.ts`, `src/mastra/pipeline/workspace/sandbox.ts` | full | — |
| SC6 (Code Quality): audit conclusions cite verifiable code/paths; MCP "none" backed by reproducible grep/dependency scan + tool-bearing-agent inspection | — | `docs/deployment/storage-state-contract.md` (§5), `src/mastra/pipeline/tracker/*`, `src/mastra/pipeline/tools/file-edit-tools.ts` | integration | Doc/audit criterion; evidence paths verified to exist, grep reproduced clean |
| SC7 (Migration/Docs): `storage-state-contract.md` documents the portable backend contract, the `SYNTACT_STORAGE_BACKEND` seam + `local` default, and that the managed backend is deploy-time config | — | `docs/deployment/storage-state-contract.md` (§1–§2) | integration | Documentation criterion — no executable test; verified present |
| SC8 (Migration/Docs): contract explicitly states connection-detail injection and the specific managed backend are deployer decisions (pushed out of the repo) | — | `docs/deployment/storage-state-contract.md` (§3) | integration | Documentation criterion — no executable test; verified present in contract §3 |
