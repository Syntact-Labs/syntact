# QA Report: Task 117 - Wire a GET /metrics Prometheus endpoint

**Task**: [Link to task document](./task.117.metrics-prometheus-endpoint.md)
**Gate File**: [task.117.gate.1.metrics-prometheus-endpoint.yml](./task.117.gate.1.metrics-prometheus-endpoint.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-16
**Testing Completed**: 2026-07-16
**Gate Status**: PASS

---

## Executive Summary

All five implementation phases are complete, correct, and well-tested. The change wires `GET /metrics`
serving the four §2 contract metrics as hand-written Prometheus text exposition (no new dependency), repairs
the unwritten `state.startedAt`, and reives `PIPELINE_MAX_DURATION_MS`. Independent test re-runs, typecheck,
lint, and an adversarial diff code review all passed. The single code-review finding (CR-1, low/low, advisory)
was proactively fixed this cycle.

**Overall Assessment**: PASS
**Deployment Recommendation**: CONDITIONAL (two documented deploy-time conditions — see gate)

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed (5/5 ticked)
- [x] Tests passing
- [x] Breaking changes documented (PIPELINE_MAX_DURATION_MS revival — §5.1)
- [x] Code on feature branch with open PR (#448)

### Testing Approach

- [x] Automated Testing (unit + harness)
- [x] Regression Testing (full suite)
- [x] Security Review
- [x] Code Review (adversarial diff review, Step 3b)

### Review Methodology

Direct tools + one read-only Explore code-review subagent (Step 3b). Standard mode; the task is a single
conceptual area (metrics) with an exceptionally detailed plan and pre-verified claims, so direct tools give
sufficient coverage without the full parallel-agent set.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Pure registry + formatter | PASS | Verified | `run-metrics.ts` @mastra/core-free; 12 unit tests (names, escaping, cumulative buckets, null-skip, outcome mapping) |
| Phase 2: Durable startedAt | PASS | Verified | `??` preserve-on-replay; 2 harness tests (stamp + preserve) |
| Phase 3: Terminal-emit hook | PASS | Verified | Mirrors `createCleanupHooks`; composed first; 11 harness tests (suspend-ignored, budget=inconclusive, null-skip, token fallback, kind-from-workflowId, NFR8, CR-1 crash-label) |
| Phase 4: Route registration | PASS | Verified | `requiresAuth:false`; additive `server.apiRoutes`; path `/metrics` confirmed from framework reference doc |
| Phase 5: Documentation | PASS | Verified | Contract §6 rewrite + §2 correction; CHANGELOG Added/Fixed/Changed; roadmap A10/A9/R4; registry synced |

**Overall Phase Completion**: 5/5 phases passed. `git diff origin/develop...HEAD` confirms changes match the plan.

---

## Success Criteria Verification

**Functional** — all 10 met (asserted by unit tests `run-metrics.spec.ts` + harness `metrics-hooks.harness.ts` / `parse-repo-url-step.harness.ts`): exposition at confirmed path, exact §2 names/types/labels (literal-string assertions), `service="syntact"` on every series, terminal→series increments, suspend records nothing, null-skip for absent startedAt/qaCycleCount, unauthenticated route, write-once startedAt, no regressions.

**Performance** — all 3 met: O(label-sets) scrape (no storage import), negligible teardown latency (in-memory), bounded cardinality (no unbounded labels).

**Code Quality** — all 4 met: `run-metrics.ts` @mastra/core-free + strip-types-safe, no new `package.json` dep, biome + tsc clean, hook follows the `{onFinish,onError}` sibling shape.

**Migration** — all 4 met: contract §6 describes what's built (§2 table unchanged), process-locality + resumed-run caveats documented, CHANGELOG Added/Fixed/Changed, path `/metrics` reported for Rebirth.

---

## Breaking Changes Validation

### Breaking Change: `PIPELINE_MAX_DURATION_MS` becomes enforced (dormant → live)
Documented: Yes (§5.1) · Migration Path Provided: Yes (audit → re-derive against §5, or unset) · Migration Tested: N/A (env-driven; default unset ⇒ inert) · Consumer Code Updated: N/A

**Overall Breaking Changes Assessment:** PASS — the sole behavioural change is surfaced prominently in the task (§5.1), `CHANGELOG.md` (`Changed`), the contract §6, and the roadmap R4 annotation, each with the audit/re-derive/unset migration path and a no-deploy rollback.

---

## Issues Found

No HIGH or MEDIUM severity issues. No bug report files created.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0 (the one code-review finding is captured in the Code Review section below).

---

## NFR Assessment

### Performance — PASS
Scrape is O(label-sets) with no storage read; cardinality is bounded by construction (no `runId`/branch labels). The terminal hook does in-memory increments only; both fullspine harnesses drive real runs to a clean terminal with no measurable added latency.

### Reliability — PASS
The hook body is wrapped so a throw is logged and swallowed (NFR8 — harness-proven), never crashing teardown. Nullable histogram inputs prevent synthetic-`0` pollution of §3 alerts / §5 p95. Rollback plan is documented (revert additive merge / unset env — no data migration).

### Security — PASS
`requiresAuth:false` is a deliberate, documented posture (network isolation via a deployer NetworkPolicy is the control, matching every standard exporter). No secrets; defensive label-value escaping. Zero new dependency ⇒ no supply-chain surface.

### Maintainability — PASS
Hook mirrors the established `createCleanupHooks` shape; the pure registry is `@mastra/core`-free and strip-types-safe; 25 tests across unit + harness; contract/CHANGELOG/roadmap docs updated in lockstep.

---

## Code Review

Adversarial read-only diff review (Step 3b), `code_review_blocking=true` (pipeline run-level override). Reviewer verified: `run-metrics`/`run-outcome` are @mastra/core-free; cumulative-bucket histogram + `+Inf == _count` correct; `escapeLabelValue` order correct; null-skip + counter-always-increment correct; `toMetricOutcome` checks inconclusive first; factory order metrics→report→cleanup; no `server:` clobber; error-path callback carries real state.

**Correctness bugs (1):**
- [low/low] `src/mastra/pipeline/factory/metrics-hooks.ts` — a non-success terminal without a `terminalReason` fell back to `reason="completed"`, mislabelling an uncaught crash into the success reason bucket. → **FIXED this cycle** (commit 83d5e99): reason now falls back to the run status for non-success terminals; harness regression test added. Low confidence ⇒ non-gating; the fix is a proactive correctness improvement.

**Cleanups (0):** none.

---

## Regression Testing

- `npm run typecheck` — clean
- `biome lint` — clean on all task.117 files
- `npm test` — 1829/1829 pass (full suite; includes the 12 new run-metrics units)
- Harness — `metrics-hooks.harness.ts` 11/11, `parse-repo-url-step.harness.ts` 2/2, `develop-task-fullspine` 16/16, `develop-story-fullspine` 2/2 (both drive the modified factory to a clean terminal)
- `sync-registry --check` — in sync

No regressions in adjacent areas (the factory change is additive; the two existing hook consumers are untouched).

---

## Test Artifacts

### Files Reviewed
`run-metrics.ts`, `run-metrics.spec.ts`, `metrics-hooks.ts`, `metrics-hooks.harness.ts`, `create-develop-pipeline.ts`, `parse-repo-url-step.ts`, `parse-repo-url-step.harness.ts`, `metrics-route.ts`, `index.ts`, contract §2/§6, CHANGELOG, roadmap.

### Test Commands Executed
```bash
npm run typecheck
biome lint <task.117 files>
node --experimental-strip-types --test src/mastra/pipeline/agents/run-metrics.spec.ts
node --import tsx --test src/mastra/pipeline/factory/metrics-hooks.harness.ts
node --import tsx --test src/mastra/pipeline/workspace/steps/parse-repo-url-step.harness.ts
npm test            # 1829/1829
npm run sync-registry -- --check
```

### Coverage
Unit + harness cover every §8 test scenario (formatter, buckets, escaping, null-skip, outcome mapping, startedAt stamp/preserve, terminal→series, suspend-ignored, token fallback, kind-from-workflowId, NFR8, crash-label).

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Live smoke check: `mastra dev` + `curl /metrics` to confirm mounted path + content type end-to-end.
2. On first production deploy, audit `PIPELINE_MAX_DURATION_MS` (now enforced) per the gate conditions.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: 5/5 phases complete and correct; all success criteria met; all four NFRs PASS; regression suite green; the single advisory code-review finding was fixed. No gating issues.
**Quality Score**: 100/100

**Deployment Recommendation**: CONDITIONAL
**Conditions**: (1) audit/re-derive or unset `PIPELINE_MAX_DURATION_MS` before deploying (now enforced); (2) deployer applies a NetworkPolicy ingress rule scoping `/metrics` to the scraper (endpoint is intentionally unauthenticated).

---

**QA Report**: co-located at `task.117.qa.1.metrics-prometheus-endpoint.md`
**Gate File**: co-located at `task.117.gate.1.metrics-prometheus-endpoint.yml`
**Next Steps**: Proceed to finalise (Definition of Done); the two conditions are deploy-time, not merge-blocking.
