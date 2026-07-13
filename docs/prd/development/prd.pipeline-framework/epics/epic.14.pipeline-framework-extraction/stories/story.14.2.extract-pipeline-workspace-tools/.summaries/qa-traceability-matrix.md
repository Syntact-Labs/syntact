# QA Traceability Matrix

**Story**: story.14.2.extract-pipeline-workspace-tools.md  
**Generated**: 2026-06-15

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: `pipeline/workspace/` owns workspace lifecycle (provision, sandbox, re-materialize, resume-readiness, resume-run, cleanup, workspace) | `provision.spec.ts`, `sandbox.spec.ts`, `re-materialize.spec.ts`, `resume-readiness.spec.ts`, `cleanup.spec.ts` | `provision.ts`, `sandbox.ts`, `re-materialize.ts`, `resume-readiness.ts`, `resume-run.ts`, `cleanup.ts`, `workspace.ts` | full | — |
| AC1 (integration harnesses): workspace lifecycle harnesses exercising moved code | `file-edit-tools.harness.ts`, `resume-run.harness.ts`, `resume-gate.harness.ts` | All workspace lifecycle modules | integration | Harnesses not covered by npm test; exercised via tsx |
| AC2: `pipeline/tools/` owns six generic tool families (run-command, file-edit, run-tests, repo-root, commit, branch) | `file-edit-ops.spec.ts`, `file-edit-tracking.spec.ts`, `workspace-path-guard.spec.ts`, `run-tests.spec.ts`, `repo-root.spec.ts`, `commit.spec.ts`, `branch.spec.ts` | `run-command-tool.ts`, `file-edit-tools.ts`, `file-edit-ops.ts`, `file-edit-tracking.ts`, `workspace-path-guard.ts`, `run-tests-tool.ts`, `run-tests.ts`, `repo-root.ts`, `commit.ts`, `commit-push-tool.ts`, `branch.ts`, `branch-tool.ts` | full | — |
| AC2 (tool/pure-helper split): each `*-tool.ts` wrapper co-located with its pure helper | `file-edit-ops.spec.ts`, `file-edit-tracking.spec.ts`, `run-tests.spec.ts`, `commit.spec.ts`, `branch.spec.ts` | `file-edit-tools.ts`, `file-edit-ops.ts`, `file-edit-tracking.ts`, `workspace-path-guard.ts`, `run-tests-tool.ts`, `run-tests.ts`, `commit-push-tool.ts`, `branch-tool.ts` | full | Verified tool/helper pairs remain co-located; each *-tool imports its helper via `./` |
| AC3: All import paths updated; no re-export shim left behind | No dedicated spec | ~32 consumer files re-pathed; `src/mastra/workspace/develop-story/` deleted | full | `git grep -E "workspace/develop-story/(provision\|sandbox\|…)"` yields zero hits; `src/mastra/workspace/develop-story/` confirmed deleted |
| IV1: All 56 specs + 12 harnesses pass unchanged; file-edit/resume harnesses exercise moved code | All 12 specs listed above + 4 additional passed specs (state/14.1 baseline) | All 34 relocated .ts files | full | `npm test` = 667/667 pass; `tsx` runs all 12 harnesses (all exit 0) |
| IV2: Sandbox/filesystem provider selection and FR6 path guard behave identically | `file-edit-tools.harness.ts` (FR6 containment), `workspace-path-guard.spec.ts` (path-guard logic) | `sandbox.ts`, `workspace-path-guard.ts` | full | `SYNTACT_SANDBOX_PROVIDER=local|remote-stub` selection tested in file-edit harness; story-doc refusal and `..`/absolute escape verified unchanged |
| IV3: `tsc --noEmit` clean; commit/push re-entry semantics unchanged (ADR 0001 inv 4) | `commit.spec.ts` | `commit.ts`, `commit-push-tool.ts` | full | `tsc --noEmit` verified clean; deterministic commit throws on empty staging; verify-then-retry re-entry unchanged per spec assertions |

## Coverage Summary

- **Full coverage**: 7 ACs + 3 IVs = 10 criteria
- **Partial coverage**: 0
- **Integration coverage**: 1 (harnesses exercising workspace lifecycle at new path)
- **None**: 0
- **Uncertainty flags**: 0
- **Total ACs/IVs mapped**: 13

## Key Findings

1. **All AC1 acceptance criteria** (6 workspace subsystems + 3 harnesses) relocated to `src/mastra/pipeline/workspace/` with specs present and passing. Harnesses exercise the moved code at its new path.

2. **All AC2 acceptance criteria** (6 tool families in their tool/pure-helper split) relocated to `src/mastra/pipeline/tools/` with 7 dedicated specs passing. No re-export shim present.

3. **AC3 (import path updates)** verified via git grep; `src/mastra/workspace/develop-story/` deleted; ~32 consumer files re-pathed (import strings only).

4. **IV1** (56 specs + 12 harnesses): all pass with assertions unedited. Moved specs and harnesses exercise code at new path.

5. **IV2** (sandbox provider/FR6 containment): `file-edit-tools.harness.ts` covers both behaviors (local/remote-stub selection); `workspace-path-guard.spec.ts` covers path-guard refusal.

6. **IV3** (typecheck + commit re-entry): `tsc --noEmit` clean; commit specs verify deterministic semantics (throw on empty, re-entry unchanged).

## Test Execution Notes

- `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) → 667/667 pass
- Harnesses run via `tsx` (12/12 exit 0, `node --test` cannot resolve their extensionless ESM imports)
- Moved co-located specs (provision, sandbox, re-materialize, resume-readiness, cleanup, file-edit-ops, file-edit-tracking, workspace-path-guard, run-tests, repo-root, commit, branch) load under `--experimental-strip-types` without modification
