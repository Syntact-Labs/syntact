# QA Traceability Matrix

**Task**: task.47.cognee-knowledge-graph-memory.md
**Generated**: 2026-06-27

| Criterion | Spec / harness evidence | Src files | Coverage | Notes |
|-----------|-------------------------|-----------|----------|-------|
| Functional: cognee enabled → step builds index + agents call cognee-query, receive ranked passages | `cognee-ingest.harness.ts` IV1, `cognee-adapter.spec.ts` | `cognee-ingest-step.ts`, `cognee-query-tool.ts`, 6 agents | full | live agent call-rate measured in Phase 5 |
| Functional: no cognee block → byte-equivalent (no-op step; tool enabled:false) | `cognee-ingest.harness.ts` IV3, `cognee-config.spec.ts` | `cognee-config.ts`, `cognee-ingest-step.ts`, `cognee-query-tool.ts` | full | — |
| Functional: ingest failure/timeout never blocks | `cognee-ingest.harness.ts` IV4, `cognee-adapter.spec.ts` | `cognee-ingest-step.ts`, `cognee-adapter.ts` | full | — |
| Functional: git status clean; no backend file staged/committed | `cognee-ingest.harness.ts` IV2 | `cognee-ingest-step.ts` (`.git/info/exclude`) | full | — |
| Performance: cache hit < 2s (copy path, no rebuild) | `cognee-ingest.harness.ts` IV5 | `cognee-ingest-step.ts`, `cognee-ingest-core.ts` | unit | real wall-clock in Phase 5 |
| Performance: timeboxed + degrades to enabled:false on timeout | `cognee-ingest.harness.ts` IV4 | `cognee-ingest-step.ts` (`SYNTACT_COGNEE_INGEST_TIMEOUT_MS`) | full | — |
| Performance: no Phase -1 regression on disabled run | `cognee-ingest.harness.ts` IV3 | `cognee-ingest-step.ts`, `cognee-config.ts` | full | disabled path returns before any work |
| Code Quality: typecheck + lint + test pass (1185/1185) | `cognee-config.spec.ts` (10), `cognee-adapter.spec.ts` (3), `cognee-ingest-core.spec.ts` (9), `instruction-templates.spec.ts` (13) | all src | full | — |
| Code Quality: unit logic in strip-safe pure modules; @mastra/core modules tsc/harness-gated | the three `.spec.ts` above | pure: config/adapter/core; gated: factory/step | full | — |
| Code Quality: no YAML parser dep added | `cognee-config.spec.ts` | `cognee-config.ts` (line-based) | full | — |
| Migration: instruction-baselines updated same change; byte-equivalence passes (13/13) | `instruction-templates.spec.ts` | `instruction-baselines.ts`, `instruction-templates.ts` | full | — |
| Migration: cognee-memory.md distinguishes pipeline vs plugin + cognee: config section | — | `docs/development/cognee-memory.md` | doc | not code-tested |
| Migration: syntact-dogfood PR (enable + .gitignore) | — | — | n/a | OUT OF SCOPE — separate repo PR (Phase 5) |

**Summary**: 12 in-scope criteria mapped — all Functional/Performance/Code-Quality criteria backed by spec or harness; Migration by byte-equivalence + docs. The dogfood-enablement criterion is out of scope for this framework PR.
