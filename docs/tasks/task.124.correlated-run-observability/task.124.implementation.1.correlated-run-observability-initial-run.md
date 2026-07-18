# Implementation Report: Correlated run observability

**Task**: `task.124.correlated-run-observability.md`
**Run Number**: 1
**Started**: 2026-07-17 18:30
**Status**: In Progress

---

## Summary

Make one pipeline run traceable across logs → traces → metrics: stamp `runId` on log lines, emit config-driven structured JSON logs (pretty in dev, JSON in prod), and provide a supported trace-query path over the DuckDB `observability` store, plus a troubleshooting runbook.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop (auto — develop-next) |
| PR target | develop (auto — develop-next) |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (frontmatter `risk_level:` absent) |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.124.*` exists in git | Created from develop; pushed; issue #455 → In Progress | — |
| 2. review-task | ✅ Done | `task.124.review.1.correlated-run-observability.md` exists | READY TO IMPLEMENT 9/10; Planned → Ready for Development; 3 fixes applied | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 4/4 phases; 6 files added, 6 modified; +20 unit tests; full suite 1905/1907 green | surface map (logged in Decisions Log) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #468 → develop; commit d1cc8bc; issue #455 commented + board In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.124.qa.1.*.md`; `task.124.gate.1.*.yml`; PR comment posted | Cycle 1 FAIL (4 issues) → qa-fix → cycle 2 PASS (92/100); fix commit b47b6ca | .summaries (n/a) |
| 7. finalise | ✅ Done | `task.124.dod.1.*.md`; task `status: accepted` | ACCEPTED; DoD PASS; issue #455 closed + board Done; canonical PR comment; doc link → develop | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD committed; pushed to PR #468 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-17
- Feature branch base: develop — auto (develop-next autonomous run; standalone task base = develop)
- PR target branch: develop — auto (develop-next autonomous run)
- qa-planning gate: skipped (auto — no prompt)
- Phase 0 agents dispatched: tracker poller (Agent 2), lite-mode detector (Agent 3). Resolver not dispatched (file input already resolved). No failures.
- Pipeline mode: standard — computed from risk_ok(absent∈{low,absent})=true AND phase_count(4)<3=false AND single_module=false → standard.
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).
- Tracker: GitHub issue #455 (OPEN, board column Backlog).
- Task status at start: `planned` — noted; Step 2 (/review-task) will validate and advance.

### Step 2 — review-task — 2026-07-17
- review-task output format: Comprehensive report (auto — pipeline audit trail).
- review-task Step 8.5 auto-answered: Yes, apply all critical + important fixes — pipeline proceeds autonomously.
- review-task Step 9 auto-answered: Yes, fixes complete — Planned → Ready for Development (outcome READY TO IMPLEMENT, 9/10).
- Pre-pass: Agent B (arch alignment) = drift (1 security medium + 2 factual low); Agent C (codebase scan) = not-implemented (nothing pre-built).
- Fixes applied: (1) secret-hygiene scope note + MEDIUM risk + Quality success criterion — SensitiveDataFilter covers traces/spans not Pino log lines; (2) index.ts line ref 93→122; (3) prettyPrint-implicit-default clarification.
- Review report: docs/tasks/task.124.correlated-run-observability/task.124.review.1.correlated-run-observability.md
- Review outcome comment posted to GitHub issue #455.

### Step 3 — develop — 2026-07-17
- Pre-develop surface map: ~12 files identified across src/mastra/ + docs. Key sites: logger choke point `src/mastra/index.ts:122` (hardcoded PinoLogger, no env config); run boundary `src/mastra/pipeline/factory/create-develop-pipeline.ts` (createWorkflow ~:145, shared requestContext ~:110 — natural child-logger bind point); dominant logger acquisition = `mastra.getLogger()` (+ `ctx.logger` injected into tracker factories); DuckDB observability store `src/mastra/storage-backend.ts:113/128` (DuckDBStore `.observability` domain); existing trace read precedent `src/mastra/evals/report.ts:72` (`getStorage().stores.observability` → `listTraces()` — no by-runId helper yet); scripts/ convention = thin tsx CLI over pure fn + `process.argv` (models: `scripts/token-report.ts`, `scripts/prune-storage.ts`); test convention = co-located `.spec.ts` node:test + `withCleanEnv` env save/restore (`src/mastra/storage-backend.spec.ts`); docs = `docs/deployment/observability-metrics-contract.md`, `docs/runbooks/` (Purpose/Audience/Last-verified header), `.env.example` (no LOG_* keys yet).
- Plan file found: task.124.plan.correlated-run-observability.md — included as implementation context for /develop.
- Always-load: docs/architecture/concepts/coding-standards.md read and passed to /develop.
- Draft/Planned gate auto-answered: Yes — review-task validation in Step 2 is sufficient.
- Implementation: verified all @mastra/core APIs against the installed packages (PinoLogger.child + prettyPrint→JSON; WorkflowFinish/ErrorCallback carry runId+logger; observability listTraces first-class runId filter) rather than trusting from memory (coding-standards rule).
- Runtime smoke verified: pretty (unset) vs single-line JSON with `"runId":"run-42"` (LOG_FORMAT=json). typecheck clean; biome lint exit 0; full suite 1905/1907 (0 fail, 2 pre-existing skips).
- Pipeline bypass: /finalise NOT called in develop (Step 7 owns it).

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-17
**Gate Result**: FAIL (quality 60/100)
**Issues Found**: 2 HIGH + 2 MEDIUM — (BUG-1) trace-query reads `res.traces` but Mastra listTraces returns `spans`; (BUG-2) `perPage: false` rejected by store schema → Phase 3 non-functional against real store; (BUG-3) invalid LOG_LEVEL crashes boot; (BUG-4) spec fake returns `{traces}` masking BUG-1. Found via CLI smoke + Step 3b code-review subagent (verified against installed @mastra/duckdb).
**Action**: Running qa-fix (cycle 1 of 5).
**Gate**: task.124.gate.1.correlated-run-observability.yml · **QA report**: task.124.qa.1.correlated-run-observability.md
**Fixes Applied (qa-fix cycle 1)**: (BUG-1) `res.traces`→`res.spans` + reader return type; (BUG-2/re-smoke) `perPage: false`→`100` (store caps perPage at 100 — a second integration bug the CLI smoke caught after the first fix); (BUG-3) `resolveLogLevel` now validates against {debug,info,warn,error,silent}→`info` fallback (+2 unit tests); (BUG-4) spec fake returns `{spans}`; (BUG-5) corrected the misleading index.ts cast comment. Verified: typecheck clean, lint clean, 24 unit tests pass, **CLI re-smoke against the real DuckDB store now returns a clean summary (`no traces found`) instead of a schema error** — Phase 3 proven functional. Fix commit `b47b6ca`.

### QA Cycle 2 — 2026-07-17
**Gate Result**: PASS (quality 92/100)
**Issues Found**: none — all 4 cycle-1 issues verified fixed. Adversarial re-review (checked against installed @mastra/duckdb & @mastra/core) verdict: clean. Full suite 1907/1909 (0 fail). NFR all PASS. Deployment APPROVED.
**Action**: Exit QA loop → Step 7 (finalise).

---

## Completion

**Finished:** 2026-07-17 18:05
**Final Status:** Accepted
**Branch:** feature/task.124.correlated-run-observability
**PR:** [#468](https://github.com/Gamaroff/syntact/pull/468) → develop
**QA Iterations:** 2 (cycle 1 FAIL → qa-fix → cycle 2 PASS 92/100)
**DoD Summary:** docs/tasks/task.124.correlated-run-observability/task.124.dod.1.correlated-run-observability.md

### Completion Summary

Implemented correlated run observability (task.124, roadmap P1-6/P1-7) across three seams: a pure, `@mastra/*`-free `src/mastra/logging.ts` providing config-driven log-format selection (`resolveLoggerOptions`, wired at `index.ts`) and a `runId` child-logger (`bindRunLogger`, wired at the factory `onFinish`/`onError` run boundary); a `queryRunTraces` trace-query helper + `npm run trace-by-run` CLI over the DuckDB `observability` store (first-class `runId` filter); and docs (a new troubleshoot-run-by-runid runbook, observability-contract §6a, `.env.example`, CHANGELOG). All @mastra APIs were verified against the installed packages rather than from memory.

**Notable:** QA cycle 1 (FAIL) caught two real correctness bugs the unit tests missed — the trace-query read `res.traces` instead of Mastra's `spans` field, and `perPage: false` was rejected by the store schema — making the Phase 3 deliverable non-functional against the real store. A CLI integration smoke + an adversarial code-review subagent (verified against installed `@mastra/duckdb`) surfaced them; a third medium bug (an invalid `LOG_LEVEL` crashing boot) was also fixed. qa-fix cycle 1 resolved all four (the fix itself uncovered a follow-on `perPage` cap of 100 via re-smoke), and cycle 2 PASSed. Full suite 1907/1909 (0 fail). Residual documented follow-up: broad per-call-site `runId` propagation (contract §6a) and the pre-existing `report.ts` `res.traces`/`perPage` pattern.
