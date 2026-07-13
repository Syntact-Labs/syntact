# QA Traceability Matrix

**Task**: task.61.qa-loop-finalise-acceptance-fixes.md
**Generated**: 2026-07-01

Source section: `## 9. Success Criteria` (task doc → `SC` row prefixes).

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1 (Functional): no-op-CONCERNS run terminates with `terminalReason='concerns-unfixable'` (F1) | `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` (both branches: CONCERNS→`concerns-unfixable`, FAIL→`halt`) | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (empty-diff halt gated on `gate.gate === 'CONCERNS'`, ~line 1422) | full | — |
| SC2 (Functional): finalise `nfr` resolves the task gate file on a task run (kind-aware discovery, F3) | `src/mastra/tools/develop-story/qa-cycle.spec.ts` (`kind=task` matches `task.1.gate.1.qa-task.yml`) | `src/mastra/tools/develop-story/qa-cycle.ts` (kind-aware `cycleRegex`), `src/mastra/tools/develop-story/qa-cycle-tool.ts` (`kind` input, threaded), `src/mastra/pipeline/agents/instruction-baselines.ts`, `src/mastra/pipeline/agents/instruction-templates.ts` (finalise-agent passes kind) | partial | No dedicated `qa-cycle-tool.spec.ts` — tool-level `kind` threading is exercised only indirectly via `qa-cycle.spec.ts`; the plan named this spec but it is absent |
| SC3 (Functional): finalise `ac` PASSes on a correctly-completed task doc (numbered-heading fix, F2) | `src/mastra/pipeline/steps/finalise-ac.spec.ts` (`## 9. Success Criteria` numbered heading resolves → PASS) | `src/mastra/pipeline/steps/finalise-ac.ts` (`computeAcDimension`, optional `(?:\d+\.[ \t]+)?` numbered prefix), `src/mastra/pipeline/steps/finalise-step.ts` (override of advisory `ac`) | full | Deterministic `computeAcDimension` is authoritative; advisory prose in `instruction-*.ts:297/430` left unchanged by design |
| SC4 (Functional): `scripts/dogfood-task1-run.sh` exits non-zero + prints non-success verdict on a non-accepted run (F6) | — | `scripts/dogfood-task1-run.sh` (poll loop, `NON_ACCEPT_REASONS` mirrored from `run-outcome.ts`, exit-code reconciliation) | none | Shell proof script has no automated test; validated only by the manual post-merge live re-run (task.39.review.6) |
| SC5 (Quality): `npm run typecheck`, `npm run lint`, `npm run harness` all green | (CI/process gate — no per-criterion spec) | — | integration | Process/CI criterion, not code-mapped; Implementation Record reports all green |
| SC6 (Quality): new unit + harness assertions cover F1 and F3 | `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` (F1), `src/mastra/tools/develop-story/qa-cycle.spec.ts` (F3) | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (F1), `src/mastra/tools/develop-story/qa-cycle.ts` (F3) | full | — |
| SC7 (Quality): story runs (`story.*` gate discovery) unaffected — existing specs still pass | `src/mastra/tools/develop-story/qa-cycle.spec.ts` (story fixtures `story.7.4.*` still resolve; default `kind` preserves story callers) | `src/mastra/tools/develop-story/qa-cycle.ts` (`kind` defaults `epic ? 'story' : 'task'`) | full | — |
