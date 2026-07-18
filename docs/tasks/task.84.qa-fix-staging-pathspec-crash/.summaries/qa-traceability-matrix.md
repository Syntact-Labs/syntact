# QA Traceability Matrix

**Task**: task.84.qa-fix-staging-pathspec-crash.md
**Generated**: 2026-07-07

Source criteria: `## 9. Success Criteria` (SC prefix — task doc). Test source: `src/mastra/pipeline/tools/commit.spec.ts`. Implementation: `src/mastra/pipeline/tools/commit.ts`.

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `stageChanges()` with a scope path absent from the worktree stages the present in-scope files and does not throw (no pathspec error) | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | full | — (real-repo phantom test: "does NOT throw when a reported scope path is absent") |
| SC2: A dropped/phantom scope path is logged (advisory), not silently swallowed | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | full | — (same phantom test asserts `.eslintrc.cjs` + "absent from the worktree" logged) |
| SC3: develop-task pipeline no longer halts at `qa-loop-body` on a stale reported path (crash site removed) | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | unit | Proven at unit boundary (enumerate-then-add regression asserts raw `git add -- scope :(exclude)` add is gone); live Gemini dogfood deferred per task §6/§8 |
| SC4: No added git round-trips on the happy path beyond one enumeration/stat pass; no token cost | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | partial | Verified via argv-sequence assertions (single `ls-files -o` replaces old `git add`), not a runtime perf measurement |
| SC5: task.42 leak guard (`assertStagedWithinScope`) still runs and fails closed on over-scope | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | full | — (over-scope leak throw + under-scope drop warn + stageChanges-wired guard tests) |
| SC6: `tsc --noEmit` clean; biome lint/format clean on changed files | — | `src/mastra/pipeline/tools/commit.ts` | none | Build/tooling gate — no spec asserts it; verified out-of-band in task §9 |
| SC7: `npm test` green including the new `commit.spec.ts` cases | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | full | Whole-suite gate; 3 new task.84 cases + 4 updated scope-mode argv assertions |
| SC8: Registry row for task.84 reconciles with frontmatter status | — | `docs/tasks/task-registry.md` | none | Docs reconciliation — no automated test coverage |
| SC9: Behaviour-preserving on a consistent scope (no migration, no consumer changes) | `src/mastra/pipeline/tools/commit.spec.ts` | `src/mastra/pipeline/tools/commit.ts` | full | — (enumerate-then-add regression + staged-set equivalence via the unchanged real-repo integration test) |
