# QA Traceability Matrix

**Task**: task.42.commit-staging-scope-fix.md
**Generated**: 2026-06-26

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: A develop-task run commits ONLY the work-item dir + files the stages actually changed (scoped tracked-mod staging + scoped new-files add) | `src/mastra/pipeline/tools/commit.spec.ts` (stageChanges scope mode tests; normaliseScope; scope allowlist integration) | `src/mastra/pipeline/tools/commit.ts` (stageChanges function lines 155–191; normaliseScope lines 60–66; isWithinScope lines 70–72) | full | — |
| SC2: Vendored `.agents/**`/`.claude/**` never enter the commit unless the item targets them (scope-filtering; over-scope guard; targeted-vendored test) | `src/mastra/pipeline/tools/commit.spec.ts` (stageChanges with vendored excludes; scope mode vendored backstop test; explicitly-targets-vendored test; integration test) | `src/mastra/pipeline/tools/commit.ts` (VENDORED_PREFIXES lines 44; isVendored lines 75–77; stageChanges lines 164–187; assertStagedWithinScope lines 205–232) | full | — |
| SC3: A leak guard fails/skips loudly if an out-of-scope path is staged (assertStagedWithinScope throws on over-scope; warns on under-scope drops) | `src/mastra/pipeline/tools/commit.spec.ts` (assertStagedWithinScope throws on leak; assertStagedWithinScope warns on drop; stageChanges throws when staging leaks) | `src/mastra/pipeline/tools/commit.ts` (assertStagedWithinScope lines 205–232; stageChanges line 187 calls assertStagedWithinScope) | full | — |
| SC4: Re-running the task.39 controlled item yields a coherent PR (deliverables only) | `src/mastra/pipeline/tools/develop-task-fullspine.harness.ts` (full-spine harness exercises the scoped commit/PR path end-to-end; 10/10 green) | `src/mastra/pipeline/tools/commit.ts` (entire module: stageChanges, assertStagedWithinScope, normaliseScope, isWithinScope, isVendored) | integration | Harness passes (10/10); live dogfood acceptance deferred per task §9 |
| SC5: Regression test added and green | `src/mastra/pipeline/tools/commit.spec.ts` (32/32 tests for task.42 changes; 1125/1125 full suite; commit.spec.ts imports and tests all task.42 functions) | `src/mastra/pipeline/tools/commit.ts` (stageChanges, normaliseScope, assertStagedWithinScope, isWithinScope, isVendored, VENDORED_PREFIXES) | full | Full test suite: commit.spec.ts 32/32; biome lint/format clean; typecheck clean |

---

## Coverage Summary

- **Full coverage**: 4/5 (SC1, SC2, SC3, SC5)
- **Integration coverage**: 1/5 (SC4, covered by full-spine harness; live acceptance deferred)
- **None**: 0/5
- **Uncertainty flags**: 1 (SC4 live re-run deferred to controlled dogfood)

## Key Test Paths

**Scoped staging (SC1)**:
- `stageChanges scope mode stages ONLY in-scope tracked mods + scoped new files w/ vendored excludes` (line 353)
- `scope allowlist integration: stages ONLY in-scope new files, leaves the out-of-scope tracked mod unstaged` (line 428)
- `normaliseScope makes an absolute workItemDir clone-relative` (line 571)

**Vendored exclusion (SC2)**:
- `stageChanges scope mode that explicitly targets a vendored tree CAN stage it` (line 391)
- `scope mode does NOT stage a tracked .agents modification` (line 473)

**Leak guard (SC3)**:
- `assertStagedWithinScope throws CommitToolError when a staged tracked path falls outside scope (over-scope leak)` (line 581)
- `assertStagedWithinScope warns + returns the dropped tracked mod (under-scope)` (line 590)
- `stageChanges scope mode THROWS when staging leaks an out-of-scope tracked path (guard wired into stageChanges)` (line 611)

**Regression testing (SC5)**:
- 32 new/updated tests in `commit.spec.ts` covering task.42 scoped staging + assertions
- Full test suite: 1125/1125 (verified in task §9a)
- Typecheck clean, biome lint/format clean
