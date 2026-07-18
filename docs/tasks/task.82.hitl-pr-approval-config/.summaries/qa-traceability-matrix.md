# QA Traceability Matrix

**Task**: task.82.hitl-pr-approval-config.md
**Generated**: 2026-07-05

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1 (Functional): `resolveApprovalGates` parses/validates gate lists from flag and `PIPELINE_APPROVAL_GATES`; unknown name throws | `src/mastra/pipeline/gates/resolve-approval-gates.spec.ts` (13 cases) | `src/mastra/pipeline/gates/resolve-approval-gates.ts` | full | — |
| SC2 (Functional): `npm run pipeline -- --gates pre-finalise` completes full interactive approve AND deny path | — | `scripts/pipeline.ts` (`resolveApprovalGates` wiring L178; `pre-finalise` resume L265; `on-halt` handler; `approvalResumeSchema`) | partial | `[~]` in task — code path implemented + typechecks; end-to-end approve/deny is a real-token live run deferred to manual verification; no automated spec |
| SC3 (Functional): `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` leaves PR OPEN with branch intact | `scripts/e2e/dogfood-cycle-core.spec.ts` (flag-parse + suspended-severity cases) | `scripts/e2e/dogfood-cycle-core.ts`; `scripts/e2e/dogfood-cycle.ts` (env forward L76-77); `scripts/e2e/run-e2e-live.ts` (`suspended` branch L347, `shouldKeepBranches` L207, conditional `teardownDogfood` L220-226) | partial | `[~]` in task — flag parsing/severity unit-proven; the actual PR-stays-open assertion is a real-token dogfood run deferred to manual verification |
| SC4 (Functional): Autonomous default (`npm run dogfood:cycle`) behaviourally unchanged | `scripts/e2e/dogfood-cycle-core.spec.ts` (`mapCycleExits` regression fold; defaults leave gates off); `src/mastra/pipeline/gates/resolve-approval-gates.spec.ts` (env-unset → `[]`) | `scripts/e2e/run-e2e-live.ts` (`approvalGates: []` when env unset); `scripts/e2e/dogfood-cycle-core.ts` (`EXIT_SEVERITY` fold) | full | — |
| SC5 (Code Quality): `npm run typecheck`, `npm run lint`, `npm test` all green | (full suite) | all changed files | integration | Recorded green in Dev Agent Record; not re-executed in this mapping pass |
| SC6 (Code Quality): New resolver has ≥ its own dedicated spec; dogfood-cycle spec extended | `src/mastra/pipeline/gates/resolve-approval-gates.spec.ts`; `scripts/e2e/dogfood-cycle-core.spec.ts` | `src/mastra/pipeline/gates/resolve-approval-gates.ts`; `scripts/e2e/dogfood-cycle-core.ts` | full | — |
| SC7 (Docs): Runbook documents every new flag/env and pause-and-leave-open semantics | — | `docs/runbooks/live-e2e-dogfood-run.md` (`--gates`/`--keep-branches` L30-31,144; `PIPELINE_APPROVAL_GATES`/`E2E_LIVE_*` L180-181; pause-and-leave-open L165-177; exit 4 L207-210) | full | Docs criterion — verified by content inspection, not a spec |
| SC8 (Docs): "PR left open" ↔ teardown contradiction resolved in runbook | — | `docs/runbooks/live-e2e-dogfood-run.md` (L42 auto-close narrative; L196-200 HITL keep-open path) | full | Docs criterion — verified by content inspection, not a spec |
