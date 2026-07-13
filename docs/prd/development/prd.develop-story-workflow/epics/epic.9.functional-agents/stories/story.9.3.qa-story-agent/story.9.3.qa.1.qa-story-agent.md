# QA Report: Story 9.3 — qaStoryAgent — gate result conforming to the QA gate-file schema

**Epic**: Epic 9 — Functional Agents
**Story**: 9.3 — qaStoryAgent
**QA Engineer**: QA Story Agent
**Testing Completed**: 2026-06-09
**Status**: CONCERNS

---

## Executive Summary

The `qaStoryAgent` is fully implemented across all seven tasks following the established 9.1/9.2 construction pattern. Static verification is strong: `tsc --noEmit` is clean and the full strip-types test suite is green, including 28 new unit tests that exercise every branch of the deterministic gate logic, the quality-score formula, hand-rolled YAML serialization, gate-file naming, next-gate-number resolution, and schema accept/reject (incl. fixed-enum rejection and the batch-shape guard).

Gate is **CONCERNS (90/100)** for a single reason: the IV1–IV3 throwaway-harness *behavioral* assertions could not be finalised at review time because Gemini `gemini-2.5-flash` returned a sustained transient `503 UNAVAILABLE` on the structuring pass across four runs. This is a verification gap, not a code defect — the harness ran the full tool-calling loop, confirmed the separate structuring pass, and caught + drove fixes for two real Gemini-API schema issues before the outage. This mirrors the sibling Story 9.2 outcome (CONCERNS 90/100, IV harness deferred, accepted conditionally).

## Review Methodology

- Adaptive strategy: **direct tools** (story is well-documented, 6 new source files + additive registration, strong existing unit coverage; not high-risk auth/payment).
- Caller-supplied traceability matrix consumed from `.summaries/qa-traceability-matrix.md` (internal traceability Steps 1–4 skipped).

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status | Test Result | Notes |
| --- | ------ | ----------- | ----- |
| AC1 — schema-conforming gate output + persisted to canonical path | ✅ PASS | Verified | `qaGateSchema`/`qaAgentOutputSchema` parse tests; `serializeGateYaml` round-trip; `writeGateFile` canonical-path + next-num tests |
| AC2 — tools operate in sandbox, never host process (NFR9) | ⚠️ PARTIAL | Verified by construction + 9.2 reuse | Agent holds no `child_process`/`exec`; routes via reused `runTestsTool` → `runRepoCommand`; sandbox routing itself covered by Story 9.2's `sandbox.spec.ts` |
| AC3 — deterministic-clarity signal | ✅ PASS | Verified | `decideGate` deterministic-flag tests incl. unresolved-decision → `deterministic:false` |
| AC4 — structured-clarifications output | ✅ PASS | Verified | `clarificationSchema` accept/reject (2–4 options) + ≤12 batch-shape guard |

### Integration Verifications

| IV | Status | Notes |
| -- | ------ | ----- |
| IV1 — schema-valid gate persisted to canonical path | ⚠️ deferred-behavioral / ✅ unit | Schema + write logic unit-tested; live harness assertion deferred (Gemini 503) |
| IV2 — host never execs target-repo code | ⚠️ PARTIAL | No host `child_process`/`exec` in agent; NFR9 seam reused from 9.2 (its tests cover routing) |
| IV3 — ambiguous fixture → ≥1 clarification + deterministic false | ⚠️ deferred-behavioral / ✅ unit | `unresolvedDecision → deterministic:false` unit-tested; live harness assertion deferred (Gemini 503) |
| IV4 — existing workflows unaffected | ✅ PASS | tsc clean; full suite green; additive registration; weatherAgent/scorers untouched |

## Issues Found

### MEDIUM Severity (1)

#### TEST-001: IV1–IV3 harness behavioral assertions deferred (transient Gemini 503)

**Severity**: MEDIUM · **Category**: Test Architecture / Verification

**Observation**: The throwaway harness (`scratch-qa-harness.ts`, run via `node --env-file=.env --import tsx`) provisioned clean + ambiguous cloned-repo fixtures, bound a `LocalSandbox` + `workingDir` on `requestContext`, and ran `qaStoryAgent.generate(...)`. The full tool-calling loop executed and the **separate structuring pass** was confirmed (structuring request carries `tools: undefined`). However the final behavioral assertions (gate parses against `qaGateSchema` + persisted at canonical path; ambiguous fixture → `clarifications.length ≥ 1` and `clarity.deterministic === false`) did not complete: Gemini `gemini-2.5-flash` returned sustained transient `503 UNAVAILABLE` ("high demand", `isRetryable: true`) on the structuring call across 4 attempts.

**Impact**: IV1–IV3 lack a final green behavioral run. All underlying logic is unit-tested; the gap is the end-to-end live confirmation only.

**Value already delivered by the harness**: caught and drove fixes for two real Gemini-API schema issues — (1) numeric `z.literal(1)` enum rejected by Gemini structured-output/tool dialect (fixed → `z.number()`); (2) tools + JSON response mime type unsupported in one request (fixed → `structuredOutput: { schema, model }` two-step, now documented as the Epic 10 caller contract in the agent JSDoc).

**Recommendation**: Re-run the harness when Gemini capacity recovers; expect IV1–IV3 green with no code change. External-infra blocker.

**Gate Recommendation**: CONCERNS (non-blocking).

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | No host `child_process`/exec; gate-artifact-only write surface; no tracker/commit tools (ADR 0001); no secrets |
| Performance | ✅ PASS | Pure synchronous decision logic; single review pass |
| Reliability | ✅ PASS | Every `decideGate` branch + deterministic flag unit-tested; FR21 `requestContext` guards throw clearly; schema rejects out-of-set values |
| Maintainability | ✅ PASS | Pure-core/thin-tool split; 28 co-located tests; tsc strict clean; additive registration (IV4) |

## Requirements Traceability

Consumed from `.summaries/qa-traceability-matrix.md`: 6 criteria full coverage, 2 partial (AC2/IV2 — NFR9 seam verified by construction + Story 9.2 reuse), 0 gaps. The only outstanding verification is the deferred IV1–IV3 live harness (TEST-001).

## Test Artifacts

### Files Reviewed
- `src/mastra/agents/develop-story/qa-gate-output.ts` (+ `.spec.ts`, 24 tests)
- `src/mastra/tools/develop-story/gate-file.ts` (+ `.spec.ts`, 4 tests)
- `src/mastra/tools/develop-story/gate-file-tool.ts`
- `src/mastra/agents/develop-story/qa-story-agent.ts`
- `src/mastra/index.ts` (additive registration)

### Test Commands Executed
```bash
npx tsc --noEmit                 # exit 0 — clean
npm test                         # exit 0 — full suite green (28 new tests)
node --env-file=.env --import tsx scratch-qa-harness.ts   # tool loop + structuring confirmed; IV asserts blocked by transient Gemini 503
```

## Final Assessment

### Gate Status: CONCERNS (90/100)

**Rationale**: All code complete and statically verified; one medium verification-gap concern (IV1–IV3 harness deferred due to transient Gemini 503). No FAIL conditions; all NFRs PASS.

### Deployment Recommendation: APPROVED WITH CONCERNS

**Conditions**: Re-run the IV1–IV3 harness when Gemini capacity recovers to close TEST-001. The agent is not yet wired into any workflow (Epic 10 does that), so there is zero runtime impact in the interim.

### Next Steps
1. Re-run `scratch-qa-harness.ts` against the clean + ambiguous fixtures when Gemini recovers; confirm IV1–IV3 green.
2. (Epic 10) Pass `structuredOutput: { schema, model }` at the call site per the documented agent contract.
3. (Epic 10) Consolidate the duplicated `clarificationSchema`.

---

## Re-Verification — 2026-06-09 (TEST-001 substantially closed)

After the original gate, the develop-story agents were hardened and the IV harness was re-run against live Gemini (Google key funded):

- **Resilience**: a shared native model-fallback chain (`gemini-2.5-flash → gemini-3.5-flash`, tuned retries) was added (`model-config.ts`), wired into all four functional agents. Transient `503 UNAVAILABLE` is now ridden out via failover — the original TEST-001 infra blocker is resolved.
- **IV1 ✅ (now verified)**: gate persistence moved **caller-side** (ADR 0001) — the agent returns the gate object; the deterministic caller writes it via `writeGateFile(out.gate)`. The harness confirms the gate persists to the canonical `story.9.3.gate.{num}.fixture.yml` path and re-parses to the same verdict, on every run.
- **Structuring fixed**: `jsonPromptInjection: true` (Story 9.1 DoD-named Epic-10 mitigation) replaced the flaky separate-model structuring pass (which dropped nested fields on flash). Documented as the Epic 10 caller contract.
- **IV2 ✅**: agent holds no host exec and no write tools; sandbox-only by construction.
- **IV4 ✅**: tsc clean; 329 tests green.
- **IV3 ⚠️ (residual)**: the `clarity.deterministic === false` nuance is judged unreliably by flash (observed inverted across runs). Needs a reasoning model (`gemini-2.5-pro`, currently throttled). The `decideGate` deterministic-flag logic is unit-tested; the agent + `model-config.ts` document the reasoning-model recommendation (JSDoc NOTE 3).

**Net**: gate remains **CONCERNS (90/100)** but the residual is narrowed from "IV1–IV3 deferred (503)" to "IV3 deterministic-signal needs a reasoning model." Code landed on PR #96 (commit 69a958b).

---

**QA Report Reference**: `story.9.3.qa.1.qa-story-agent.md` (co-located)
**Gate File**: `story.9.3.gate.1.qa-story-agent.yml` (co-located)
