# Implementation Report: Metrics coverage expansion + server-layer contract tests

**Task**: `task.125.metrics-coverage-and-server-contract-tests.md`
**Run Number**: 1
**Started**: 2026-07-17 19:08
**Status**: Accepted

---

## Summary

Expand the `/metrics` surface (HTTP request/latency/error-rate + in-flight-run gauge + per-stage timing), resolve the CLI-run metric-durability blind spot, and add HTTP-level server-layer contract tests. Run via the automated develop-task pipeline (dispatched by develop-next for roadmap item 125).

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop (auto — develop-next autonomous run) |
| PR target | develop (auto — develop-next autonomous run) |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (frontmatter has no `risk_level:`) |
| Pipeline mode | standard (phase_count=4 ≥3, single_module=false) |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | Backlog → In Progress (set in Step 1) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.125.*` exists in git | Branch created at `710e838`; pushed; issue #456 → In Progress; comment posted | — |
| 2. review-task | ✅ Done | `task.125.review.1.metrics-coverage-and-server-contract-tests.md` exists | READY TO IMPLEMENT (8/10); 2 Important + 1 Optional drift fixed (0-specs premise, deps 119/122 landed, gauge run-start site); status → Ready for Development | 2 Explore pre-pass agents (see report) |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 4 phases; 1929 tests pass, tsc 0, lint clean; runtime smoke (composition root + middleware) verified | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #469 (base develop); commit `470b0f7`; registry regen amended in (task 125 → In Progress); issue #456 commented + board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.125.qa.1.*.md`; `task.125.gate.1.*.yml`; PR comment posted | 2 cycles: cycle 1 CONCERNS (2 findings) → qa-fix `0b6815c` → cycle 2 PASS 95/100 (adversarially verified). Commits `0b6815c`, `f3c2c81` | Step 3b code review + cycle-2 verify subagent |
| 7. finalise | ✅ Done | `task.125.dod.1.*.md`; task `status: accepted` | DoD ACCEPTED (4 parallel checks); CHANGELOG.md gap found + closed during finalise; DoD body + canonical summary posted to PR; issue #456 closed + board → Done; sprint-review-summary written | 4 DoD Explore agents (AC/security/docs; compliance N/A) |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + QA artifacts committed and pushed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-17
- Feature branch base: develop — auto (develop-next autonomous run; task on develop, no parent epic)
- PR target branch: develop — auto (develop-next autonomous run)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard — computed from risk_ok=true(absent) AND phase_count=4(≥3 → fails) AND single_module=false → standard
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md
- Tracker: GitHub #456, OPEN, column "Backlog", 0 comments (dispatched tracker poller + lite-mode detector in parallel; both returned cleanly)
- Resume check: no prior run (no branch/PR/impl report) — fresh start
- Status handling: task status `planned` → proceed (Step 2 review-task validates/updates)

### Step 2 review-task — 2026-07-17
- review-task output: Comprehensive report (auto — pipeline audit trail)
- review-task Step 8.5 auto-answered: Yes, apply all critical + important fixes
- review-task Step 9 auto-answered: Yes, fixes complete — Planned → Ready for Development (body); frontmatter `status: in progress` (valid registry vocab; "Ready for Development" is not accepted by sync-registry --check)
- Outcome: READY TO IMPLEMENT (8/10), 0 Critical / 2 Important / 1 Optional — all applied
- Fixes: (1) stale "0 specs" premise corrected; (2) deps 119/122 reframed pending→landed; (3) in-flight gauge run-start emit-site note added to plan Phase 2

### Step 3 develop — 2026-07-17
- Pre-develop surface map (reused from Step 2 pre-pass agents — no extra Explore needed): 8 files —
  `src/mastra/server/metrics-route.ts` (/metrics GET, requiresAuth:false, text/plain v0.0.4),
  `src/mastra/pipeline/agents/run-metrics.ts` (in-memory registry, render(), 4 §2 metrics + spec at run-metrics.spec.ts),
  `src/mastra/pipeline/factory/metrics-hooks.ts` (terminal-only hook, isTerminalStatus gate — decrement site),
  `src/mastra/pipeline/state/stage-events.ts` (stageDurations@101, perStageTokenDeltas@159 — pure helpers to export),
  `src/mastra/server/index.ts` (server wiring: apiRoutes, server.auth, boot warning),
  `src/mastra/server/auth-backend.ts` (resolveApiAuth, SYNTACT_API_AUTH_MODE) + auth-backend.spec.ts (spec convention),
  `src/mastra/server/runs-route.ts` (POST /runs, GET /runs/:id — untested),
  `docs/deployment/observability-metrics-contract.md` (§2/§3/§6 to extend).
- Plan file found: task.125.plan.metrics-coverage-and-server-contract-tests.md — included as implementation context.
- Planned gate auto-answered: Yes — review-task validation in Step 2 is sufficient.

---

## Issues Log

- **Two test runners, strip-types constraint (design driver).** `npm test` (CI gate) runs `.spec.ts` under
  `node --experimental-strip-types`, which cannot resolve extensionless relative imports. `metrics-route.ts`
  and `runs-route.ts` used extensionless imports → not loadable in a `.spec.ts`. Resolved by adding explicit
  `.ts` extensions (the house pattern; Mastra runtime resolves them fine — verified via the composition-root
  smoke test), making both routes CI-testable. Probed empirically that `@mastra/core/server`'s
  `registerApiRoute` DOES load under strip-types in-repo (the blocker was purely the extensionless import).
- **In-flight gauge emit-site (from the review note).** `metrics-hooks.ts` is terminal-only (decrement half).
  The symmetric, leak-free home for inc/dec is the job-intake seam (`submit-run.ts`): increment before
  `run.start()`, decrement in `.finally()` (fires on resolve OR reject). Gauge is server-scoped (CLI runs are
  out-of-process) — documented in contract §2/§6.
- **Self-caught cardinality bug.** My first `httpRequestObservationFrom` fell back to the concrete path when
  `routePath` was the `/*` catch-all — a cardinality leak. A unit test caught it; fixed to prefer `routePath`
  whenever present (so `/*` → `unmatched`), using the concrete path only when `routePath` is genuinely absent.

## Dev Agent Record — implementation summary

**Phase 1 (contract tests):** `metrics-route.spec.ts` (route posture + handler exposition + content-type),
`runs-route.spec.ts` (auth-boundary posture: `/metrics` exempt via `requiresAuth:false`, runs routes inherit
global auth; + `POST /runs` 400 validation), `http-metrics-middleware.spec.ts`, and extended
`run-metrics.spec.ts` / `submit-run.spec.ts`.
**Phase 2 (operational metrics):** `run-metrics.ts` gained an in-flight gauge (`syntact_pipeline_runs_in_flight`),
HTTP request counter + latency histogram (`syntact_http_requests_total`, `syntact_http_request_duration_seconds`),
and per-stage timing (`syntact_pipeline_stage_duration_seconds`); new `http-metrics-middleware.ts` wired into
`server.middleware`; per-stage fold added to `metrics-hooks.ts`; gauge inc/dec wired via `submit-run.ts` →
`runs-route.ts`. The four §2 metrics are byte-stable (render first, unchanged).
**Phase 3 (CLI durability):** decision = route staging runs through the task.122 server surface (lowest cost);
push-gateway/persisted-registry considered and deliberately not built. Documented in contract §6.
**Phase 4 (docs):** contract §2 (new metrics table + label vocab + exposition example), §3 (error-rate/latency/
stuck-in-flight alert expressions), §6 (CLI-durability resolution).

Error-rate is derived from `syntact_http_requests_total{status=~"5.."}` (Prometheus-idiomatic — no pre-baked
error gauge, which would be an anti-pattern).

---

## QA Iteration History

### QA Cycle 1 — 2026-07-17
**Gate Result**: CONCERNS (85/100)
**Issues Found**: 1 medium (TASK-125-1: HTTP error-rate mislabels uncaught 5xx as status=200 — Hono onError ordering), 1 low (TASK-125-2: sync start() throw could leak in-flight gauge); 3 advisory cleanups.
**Action**: Running qa-fix (cycle 1 of 5)
**Fixes Applied**: (1) TASK-125-1 — middleware records status=500 on uncaught throw (was mislabeling as 200); masking test replaced with real throw-path assertion. (2) TASK-125-2 — submit-run sync-throw guard (+ spec). (3) cleanups — normalizeRouteLabel simplification, middleware `?? `, runs-route auth assertion `=== undefined`. Full suite 1931 pass / 0 fail, tsc 0, lint clean.
**Commit**: `0b6815c`

### QA Cycle 2 (re-review) — 2026-07-17
**Gate Result**: PASS (95/100) — gate.1 updated in place CONCERNS → PASS
**Issues Found**: none — both cycle-1 findings verified resolved by an adversarial re-review subagent (no regressions); full suite 1931 pass / 0 fail, tsc 0, lint clean.
**Residual (non-blocking, documented in code)**: thrown 4xx HTTPException coarsely booked as 500 — accepted trade-off (uncaught throws are overwhelmingly server errors; explicit 4xx are returned as responses, labeled correctly).
**Action**: Proceeding to finalise.

---

## Completion Summary

Implemented task.125 across all 4 phases: (Phase 2) extended the pure in-memory metrics registry with an in-flight-run gauge, HTTP request counter + latency histogram, and per-stage-timing histogram — keeping the four §2 metrics byte-stable (they render first); (Phase 2 wiring) a new `server.middleware` times every request with a cardinality-bounded route label, the terminal hook folds per-stage durations, and the in-flight gauge is driven symmetrically from the job-intake seam (leak-free even on reject/sync-throw); (Phase 1) added the server dir's first HTTP-layer contract tests (`/metrics` posture + exposition, runs auth boundary) — fixing extensionless imports so the routes load under the strip-types runner; (Phase 3) resolved CLI-run durability by documented routing through the task.122 server surface; (Phase 4) updated the observability contract (§2/§3/§6) + repo CHANGELOG.

**QA**: 2 cycles. Cycle 1 CONCERNS — the blocking code review caught the error-rate metric mislabeling uncaught 5xx as `status="200"` (Hono onError ordering); qa-fix recorded 500 on the throw path (+ a real regression test), hardened the sync-throw gauge edge, and applied 3 cleanups. Cycle 2 PASS (95/100), adversarially verified. Finalise found + closed a missing repo CHANGELOG.md entry.

**Notable decisions**: error-rate derived from the `status=~"5.."` label share (no anti-pattern pre-baked error gauge); in-flight gauge scoped to the server process (CLI runs are out-of-process, documented); thrown-4xx-HTTPException coarsely booked as 500 accepted as a documented trade-off.

## Completion

**Finished**: 2026-07-17 19:58
**Final Status**: Accepted
**Branch**: feature/task.125.metrics-coverage-and-server-contract-tests
**PR**: #469 — https://github.com/Gamaroff/syntact/pull/469
**QA Iterations**: 2 (cycle 1 CONCERNS → cycle 2 PASS)
**DoD Summary**: task.125.dod.1.metrics-coverage-and-server-contract-tests.md
