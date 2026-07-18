# QA Traceability Matrix

**Task**: task.49.getting-started-and-dev-setup.md
**Generated**: 2026-06-27

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `npm run setup` on fresh clone produces `.env`, lists missing keys, installs deps, runs typecheck smoke, reports Cognee status | — | `scripts/setup-dev.sh` | partial | Bash script tested manually (fresh-clone dry-run, real-run, re-run idempotency); no unit test |
| SC2: Re-running `npm run setup` never overwrites existing `.env` and never clobbers committed skills | — | `scripts/setup-dev.sh` | partial | Idempotency verified manually; design uses `[ -f .env ]` guard; no regression test |
| SC3: Cognee step only verifies + guides; never attempts plugin install or `~/.claude/settings.json` write | `src/mastra/pipeline/tools/cognee-adapter.spec.ts`, `src/mastra/pipeline/tools/cognee-ingest-core.spec.ts` | `scripts/setup-dev.sh` | partial | Script behavior (`curl .../health` + print-guide-or-report) verified manually; Cognee adapters tested separately |
| SC4: `getting-started.md` links (does not duplicate) README runtime, `cognee-memory.md`, AGENTS.md, architecture | — | `docs/development/getting-started.md`, `README.md`, `docs/development/cognee-memory.md` | partial | All cross-doc links validated; documentation standards review passed; no automated link validator test |
| SC5: `--dry-run`/`--check` aliases complete in < 2s, no writes, single timeboxed Cognee probe | — | `scripts/setup-dev.sh` | partial | Dry-run wall time 0.18s confirmed; no automated performance regression test |
| SC6: Cognee health probe timeboxed (few seconds) so missing server never hangs setup | `src/mastra/pipeline/tools/cognee-ingest-core.spec.ts` | `scripts/setup-dev.sh` | partial | Script uses `curl -sf -m 3` (3-second timeout) verified manually; no setup-specific timeout regression test |
| SC7: `bash -n` clean; `shellcheck` clean where available | — | `scripts/setup-dev.sh` | full | Syntax validation passed (`bash -n scripts/setup-dev.sh` clean); shellcheck not installed |
| SC8: `npm run typecheck`, `npm run lint`, `npm run test` all pass unchanged | `src/mastra/**/*.spec.ts` (1185 passing tests) | All `src/**/*.ts` | full | Pre-PR gate green: 1185 tests pass / 0 fail; lint 0 errors |
| SC9: Filenames/links pass `documentation-standards-validator` | — | `docs/development/getting-started.md`, `README.md`, `docs/development/cognee-memory.md` | partial | Manual validation completed; all anchors resolve; no CI/CD automated doc-standards test |
| SC10: README gains "Getting started" pointer without altering runtime-verify reference | — | `README.md` | full | Pointer added at line 8; 6-step verify section intact (lines starting ~§Verify) |
| SC11: `cognee-memory.md` gains first-time Setup section documenting per-user plugin + global keys | — | `docs/development/cognee-memory.md` | full | Setup section added at line 219; documents `/plugin install`, `LLM_PROVIDER`, `EMBEDDING_PROVIDER`, global-key alignment |
| SC12: No source/runtime files changed | All `src/**/*.spec.ts`, All integration tests | All `src/**/*.ts` (unchanged) | full | Pre-PR gate verified: no `src/` modifications; test suite remains unchanged (1185 pass) |
