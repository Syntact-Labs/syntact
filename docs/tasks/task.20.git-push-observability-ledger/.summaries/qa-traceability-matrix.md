# QA Traceability Matrix

**Task**: task.20.git-push-observability-ledger.md
**Generated**: 2026-06-20

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: Every intermediate push (create-pr, each qa-fix cycle) writes a `## Git Ledger` row with stage/cycle, short hash, and pushed/no-op | `implementation-report.git-ledger.spec.ts` (lines 49-66, 85-108) | `implementation-report.ts` (appendGitLedgerRow helper), `create-pr-step.ts` (line ~101), `qa-loop-body-step.ts` (line ~750) | full | — |
| SC2: The `## Git Ledger` row is verifiably written into a freshly-bootstrapped report (bootstrap on first write, no silently-empty ledger) | `implementation-report.git-ledger.spec.ts` (lines 49-66: "bootstraps ## Git Ledger on first write and the row IS present") | `implementation-report.ts` (ensureSection helper + appendGitLedgerRow) | full | — |
| SC3: Deliberately-excluded out-of-scope untracked files are recorded durably (report) at all three sites, not console-only | `implementation-report.git-ledger.spec.ts` (lines 142-155: appendExcludedUntracked test cases) | `implementation-report.ts` (appendExcludedUntracked helper), `commit-step.ts` (line ~134), `create-pr-step.ts` (line ~100), `qa-loop-body-step.ts` (line ~749) | full | — |
| SC4: `create-pr`/`qa-loop` step outputs expose the intermediate commit hash in the Mastra run record | `implementation-report.git-ledger.spec.ts` (implicit via fresh report fixture) | `create-pr-step.ts` (createPrOutputSchema.commitHash), `qa-loop-body-step.ts` (qaLoopBodyOutputSchema.lastFixCommitHash) | full | — |
| SC5: `npm test` green (incl. new ledger/exclusion cases); `tsc --noEmit` clean; `biome lint` clean on changed files | `implementation-report.git-ledger.spec.ts` (8 tests: bootstrap, cycle, multi-row, idempotent, exclusion no-op/list/dedupe, gate-invisibility, byte-equivalence) | `implementation-report.ts`, `create-pr-step.ts`, `qa-loop-body-step.ts`, `commit-step.ts` | full | — |
| SC6: No duplication of `commitAndPush`/`reportOutOfScopeUntracked` — capture existing returns; reuse `appendStageTransition` idiom for new helpers | `implementation-report.git-ledger.spec.ts` (tests verify single heading, multi-row append, idempotent re-append) | `implementation-report.ts` (private ensureSection + appendToSection reuse), `commit-step.ts`, `create-pr-step.ts`, `qa-loop-body-step.ts` (call sites capture returns) | full | — |
| SC7: Develop-story behaviour byte-equivalent (sections/fields additive, default-absent) | `implementation-report.git-ledger.spec.ts` (lines 197-210: "a clean run writes neither section — report stays byte-equivalent to the skeleton") | `implementation-report.ts` (bootstrap-or-append logic; sections only appear when populated), `create-pr-step.ts`, `qa-loop-body-step.ts`, `commit-step.ts` (additive output fields, defaults absent) | full | — |
| SC8: No doc naming-convention violations | N/A (doc review) | `task.20.git-push-observability-ledger.md` | — | — |

