---
id: task.122
title: "Unattended job-intake trigger for pipeline runs"
type: task
description: "Add an asynchronous job-intake path (queue/webhook) that accepts a pipeline run request and returns a run id, so runs can be triggered unattended in staging — distinct from task.118's model-transport queue."
tags: [trigger, queue, webhook, deployment, staging-readiness, p0]
category: infrastructure
status: accepted
priority: High
created: 2026-07-17
updated: 2026-07-17
completed_date: 2026-07-17
assignee: TBD
estimated_effort_hours: 16
github_issue: 453
pr_number: 467
---

# Technical Task: Unattended job-intake trigger for pipeline runs

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.122.review.1.unattended-job-intake-trigger.md` implemented 2026-07-17 (Planned → In Progress; repo-valid proceed state — `registry-sync` rejects "Ready for Development")

**GitHub Issue**: [#453](https://github.com/Gamaroff/syntact/issues/453)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P0-4**); roadmap §2 known-gap #2.

---

## 1. Overview

Today a pipeline run can be started two ways: the in-memory single-session CLI (`npm run pipeline`,
`scripts/pipeline.ts` — does not start the HTTP server) or a **synchronous** Mastra workflow invocation on the
REST API. There is **no queue/webhook/cron intake** for unattended operation. A staging deployment that runs
autonomously needs an **asynchronous job-intake path**: accept a run request, enqueue/acknowledge it, return a
**run id** immediately, and execute the run in the background.

> **Not covered by task.118.** task.118's RabbitMQ work is a **model-transport** seam (model calls over AMQP
> RPC), *not* job submission. No AMQP broker client (`amqplib`) is currently a dependency (absent from
> `package.json`/lockfile/`node_modules`) — task.118 would introduce it, and this task's optional Phase-3
> queue consumer would add it if built. This task is the job-intake path; it may or may not reuse the same
> broker, but it is a separate concern.

**Key deliverables:**
1. An async run-submission endpoint (or queue consumer) that returns a run id and starts the run in the background.
2. A run-status lookup so a caller can poll outcome/terminalReason without holding a synchronous connection.
3. Documentation of the trigger contract in `docs/runbooks/trigger-develop-pipeline.md` + the deployment contract.

**Expected outcome:** a run can be submitted unattended (webhook/queue), acknowledged with a run id, and its
terminal outcome retrieved later — no held HTTP connection, no single-session CLI.

## 2. Motivation

**Current problems:**
- No unattended trigger — every run needs an interactive CLI session or a synchronous held REST call.
- A long pipeline run over a synchronous HTTP request is fragile (timeouts, dropped connections) and can't be load-balanced cleanly.
- Staging autonomy (roadmap) presumes an intake the deployer can wire a webhook/cron/queue to.

**Benefits:**
- Enables unattended, resilient run submission suited to a long-running server.
- Decouples submission from execution (return a run id, poll status) — the standard job pattern.
- Gives the metrics/observability work (task.124/125) a clean per-run boundary to attach to.

## 3. Technical Background

**Current:** `scripts/pipeline.ts` runs the workflow in-process and prints a final block (`classifyRunOutcome`
+ token usage). The Mastra server exposes workflow start/resume over REST, but synchronously. Run state lives
in the LibSQL `default` domain; `runId` already threads through the pipeline (used as a ledger dedupe key).

**Target:** an async intake — a `POST /runs` (or a queue consumer) that validates the run input
(`src/mastra/pipeline/state/input-schema.ts`), starts the workflow in the background, and returns `{ runId }`
immediately; plus a `GET /runs/:id` returning status + `terminalReason` + token usage. Auth-gated (task.119).
Reuse Mastra's run lifecycle + the existing `runId`; do not invent a parallel state store.

## 4. Scope

**In scope:**
- ✅ Async submission (HTTP `POST /runs` and/or a queue consumer) returning a run id.
- ✅ Background execution decoupled from the request, with the run recorded in the existing state store.
- ✅ A run-status lookup surface.
- ✅ Trigger-contract documentation.

**Out of scope:**
- ❌ Cron scheduling / autoscaling (deployer/orchestrator concern).
- ❌ The model-transport queue (task.118).
- ❌ Multi-tenant authorization beyond task.119's authn.

## 5. Breaking Changes

None to existing surfaces — additive endpoints/consumer. The synchronous REST invocation and the CLI runner
remain. If a queue consumer is added, it is opt-in via config (a broker URL env), inert when unset.

## 6. Implementation Plan

> Detailed implementation guide: [task.122.plan.unattended-job-intake-trigger.md](task.122.plan.unattended-job-intake-trigger.md)

**Phase 1 — Async submission surface (Risk: Medium)**
- [x] Add `POST /runs`: validate against the input schema, start the workflow in the background, return `{ runId }`.
- [x] Ensure the run executes detached from the request lifecycle (no held connection).

**Phase 2 — Status lookup (Risk: Low)**
- [x] Add `GET /runs/:id`: return status + `terminalReason` + token usage from the run state / metrics.

**Phase 3 — Optional queue consumer (Risk: Medium)**
- [x] Behind a broker-URL env, add a consumer that submits runs from a queue (reuse the Phase-1 submission path).

**Phase 4 — Contract + docs (Risk: Low)**
- [x] Document the trigger contract (submit → run id → poll) in the runbook + deployment contract; auth via task.119.

## 7. Files Summary

**Core (added):**
- `src/mastra/server/runs-route.ts` — `POST /runs` (submit → 202 `{ runId }`) + `GET /runs/:id` (poll status) route module; registered additively in `src/mastra/index.ts` `server.apiRoutes` (auth-inherited).
- `src/mastra/pipeline/job-intake/submit-run.ts` — background-run submission helper (`createRun` → `{ runId }` → detached `run.start`), structural-typed / `@mastra/core`-free.
- `src/mastra/pipeline/job-intake/run-status.ts` — pure status mapper: `extractRunFields` + `mapRunStatus` (reuses `classifyRunOutcome`).
- `src/mastra/pipeline/job-intake/queue-consumer.ts` — optional broker-gated consumer seam (`resolveQueueConfig` + `startQueueConsumer`, DI broker binding, inert by default).

**Core (modified):** `src/mastra/index.ts` — added `submitRunRoute` + `runStatusRoute` to `server.apiRoutes`.

**Tests (added, co-located):** `submit-run.spec.ts`, `run-status.spec.ts`, `queue-consumer.spec.ts` (23 tests). HTTP end-to-end contract deferred to task.125.

**Docs (modified):** `docs/runbooks/trigger-develop-pipeline.md` (async submit/poll section + refs), `docs/deployment/deployment-contract.md` (§3b trigger surface + auth), `.env.example` (`SYNTACT_JOB_QUEUE_URL`).

## 8. Testing Strategy

- **Unit:** input-schema validation, submission returns a run id, status maps state→outcome.
- **Integration:** submit → background run → poll to terminal (against the file:// zero-token e2e harness).
- **Resilience:** submission survives a dropped client connection; a crash mid-run leaves a queryable terminal (reuse resume coverage).

## 9. Success Criteria

**Functional:**
- [x] `POST /runs` returns a run id immediately and the run completes in the background. (`submitRun`: `createRun` → `{ runId }` returned, `run.start` detached; `submit-run.spec.ts` proves it returns before `start` settles.)
- [x] `GET /runs/:id` returns the correct status + terminalReason after completion. (`extractRunFields`+`mapRunStatus` via `classifyRunOutcome`; `run-status.spec.ts` covers running/accepted/non-acceptance/infra-error.)
- [x] The optional queue consumer submits runs when a broker is configured; inert when not. (`resolveQueueConfig` inert-default + `startQueueConsumer` DI wiring; `queue-consumer.spec.ts`.)

**Quality:**
- [x] Endpoints are auth-gated (task.119); `npm run typecheck`/`lint`/`test` green. (Routes omit `requiresAuth:false` → inherit `server.auth`; typecheck clean, lint clean on new files, 23 new tests pass.)
- [x] No parallel state store introduced — reuse Mastra run state + `runId`. (Runs persist in the same composite storage; status read back via `getWorkflowRunById`.)

**Migration/Docs:**
- [x] Trigger contract documented; `.env.example` covers any broker config. (Runbook async section, deployment-contract §3b, `SYNTACT_JOB_QUEUE_URL` in `.env.example`.)

## 10. Risk Assessment

**HIGH — background runs orphaned on process restart.** Probability Med, Impact Med. Mitigation: rely on Mastra's resumable run state (durable backend, task.123) so an interrupted run is resumable, not lost; document at-least-once semantics.

**MEDIUM — unbounded concurrent runs exhaust resources.** Mitigation: a concurrency cap on background execution (feeds task.127 load testing); the in-run cost caps (task.105) still bound each run.

**LOW — endpoint shape churn.** Mitigation: keep the surface minimal (submit + status); version the route if needed.

## 11. Rollback Plan

**Immediate (<1h):** disable the new routes / unset the broker env → callers fall back to the synchronous REST invocation + CLI (unchanged). **Trigger:** orphaned/duplicated runs, resource exhaustion.
**Partial:** keep `POST /runs` but disable the queue consumer.
**Forward fix:** tune concurrency/at-least-once semantics rather than reverting the intake.

## 12. Dev Agent Record

**Implementation Summary:** Added an async job-intake surface on the existing `:4111 /api` server. `POST /api/runs`
validates a `{ kind, input }` envelope, starts the matching workflow (`developStoryWorkflow` / `developTaskWorkflow`)
in the background via a new `submitRun` helper (`createRun()` → return `{ runId }` with 202 → detached `run.start`),
and `GET /api/runs/:id` reads the persisted run back through Mastra's `getWorkflowRunById` and maps it to the
pipeline's own outcome via the existing `classifyRunOutcome`. An optional broker-gated queue consumer seam
(`resolveQueueConfig` + `startQueueConsumer`, inert until `SYNTACT_JOB_QUEUE_URL` is set) reuses the same
submission path. No parallel state store — runs persist in the same composite storage.

**Implementation Approach / decisions:**
- **Thin route, testable helpers.** All logic lives in `pipeline/job-intake/` pure helpers (`@mastra/core`-free,
  strip-types-testable); `server/runs-route.ts` only validates + dispatches. `submitRun` and the queue consumer
  use structural typing / dependency injection so they test with fakes and never import `@mastra/core`.
- **Auth by inheritance.** The routes omit `requiresAuth:false`, so they inherit the task.119 `server.auth`
  provider (fail-closed under `static-token`) — unlike `/metrics`, which keeps its documented open exemption.
- **Outcome fidelity.** `GET /runs/:id` reuses `classifyRunOutcome`, so a `bail()`ed non-acceptance is reported
  `accepted:false` and `infra-error`/`budget-exceeded` are surfaced as `inconclusive` — not a false "finished".
  `terminalReason`/`tokenUsage` are best-effort extracted from the persisted record (Mastra surfaces the durable
  state under varying keys across versions); `status` is always reliable. In-flight runs report `phase:"running"`.
- **No new dependency for Phase 3.** `amqplib` is not in the tree (correcting the task's original claim, fixed in
  review); the queue consumer takes its broker `subscribe` binding via DI rather than importing an AMQP client.
- **Mount path.** `registerApiRoute('/runs', …)` mounts under `/api`, so the external paths are `/api/runs` and
  `/api/runs/:id` — documented in the runbook + deployment contract (the review advisory).

**Testing Results:** 23 new co-located tests (`submit-run.spec.ts` 4, `run-status.spec.ts` 11, `queue-consumer.spec.ts` 8)
— all pass. `npm run typecheck` clean; `biome lint` clean on new files; full suite green (see implementation report).
Integration (submit → background run → poll) against the live server + the file:// e2e HTTP contract is scoped to task.125.

**Deferred:** live HTTP end-to-end contract test (task.125); a concurrency cap on background execution (feeds task.127);
standing up a live queue consumer (deployer step — no broker client shipped).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED (2026-07-17)

All Definition of Done criteria verified (independently traced to code + co-located specs):

✅ **Success Criteria:** 6/6 met (async submission, status lookup, optional queue consumer, auth-gating, no parallel store, docs).
✅ **QA Gate:** PASS (100/100, cycle 2) after qa-fix cycle 1 resolved CR-1/CR-2.
✅ **Tests:** 1885 pass / 0 fail (25 job-intake tests incl. a CR-1 regression); typecheck + lint clean.
✅ **PR:** #467 → develop, approved.
✅ **Security:** routes fail-closed under task.119 auth; no hardcoded secrets; zod-validated bodies.
⚠️ **Compliance:** N/A (backend/infra task).
✅ **Docs:** runbook async section, deployment-contract §3b, `.env.example`.

**Detailed Verification Log:** [task.122.dod.1.unattended-job-intake-trigger.md](./task.122.dod.1.unattended-job-intake-trigger.md)

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-17
**Quality Score**: 100/100 (cycle 2)
**Gate Decision**: PASS (cycle 2) — after qa-fix cycle 1 resolved CR-1/CR-2
**QA Cycles**: 2 (FAIL → PASS)

### QA Reports
- **Cycle 2 (final)**: [task.122.qa.2.unattended-job-intake-trigger.md](./task.122.qa.2.unattended-job-intake-trigger.md) · gate [task.122.gate.2.unattended-job-intake-trigger.yml](./task.122.gate.2.unattended-job-intake-trigger.yml)
- **Cycle 1**: [task.122.qa.1.unattended-job-intake-trigger.md](./task.122.qa.1.unattended-job-intake-trigger.md) · gate [task.122.gate.1.unattended-job-intake-trigger.yml](./task.122.gate.1.unattended-job-intake-trigger.yml)

### Key Findings
Cycle 1 (FAIL): CR-1 (HIGH) — `GET /api/runs/:id` read run state via the workflow-level `getWorkflowRunById` projection, which strips the `__state` carrying `terminalReason`/`tokenUsage` → a `bail()`ed non-acceptance would falsely report `accepted:true`. **Fixed** in qa-fix cycle 1 (read raw snapshot `context.__state` via storage; CR-1 regression test added). Cycle 2 re-review confirmed CR-1/CR-2 resolved, no new bugs → PASS.

### Test Coverage Summary
- Tests: 1885 (0 fail); 25 job-intake tests; typecheck + lint clean
- Phases Verified: 4/4
- Critical Issues: 0 (1 fixed)
- NFR Status: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:18 | Initial GitHub issue created (#453) |
| 2026-07-17 15:20 | Implemented Phases 1–4: `POST/GET /api/runs` routes + `job-intake/` helpers + optional queue-consumer seam + docs; 23 tests; status → Ready for Review. |
<!-- github-sync-changelog-end -->
