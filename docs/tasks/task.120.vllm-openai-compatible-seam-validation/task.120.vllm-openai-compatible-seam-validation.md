---
id: task.120
title: "vLLM / openai-compatible model-seam behavioural validation"
type: task
description: "Prove the openai-compatible (vLLM) model seam behaviourally — tool-calling + structured-output smoke plus a full dogfood cycle against a local vLLM/Ollama — closing roadmap A2, the #1 technical risk, beyond string-routing unit tests."
tags: [model-provider, vllm, openai-compatible, testing, staging-readiness, a2, p0]
category: testing
status: planned
priority: Critical
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 16
github_issue: 451
---

# Technical Task: vLLM / openai-compatible model-seam behavioural validation

**Status:** Planned

**GitHub Issue**: [#451](https://github.com/Gamaroff/syntact/issues/451)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P0-2**); roadmap Track A **A2** (#1 technical risk).

---

## 1. Overview

Production serves **local models over an OpenAI-compatible vLLM endpoint** (`openai-compatible/*`, the task.101
portability seam). Every live pipeline run to date used **DeepSeek over the Anthropic-protocol OpenModel
gateway**. The seam's routing is thoroughly unit-tested (`viaOpenAiCompatible`, ~52 refs in
`model-config.spec.ts`) — but that only proves a **string→config mapper**, not that a real vLLM-served model
sustains the two capabilities the pipeline depends on: **structured output** and **tool-calling**. The existing
`scripts/smoke-openai-compatible.ts` does a **text-only** `chat/completions` round-trip; `gateway-smoke.smoke.ts`
exercises structured-output + tool-calls but **only for OpenModel/OpenRouter/DeepSeek** (zero openai-compatible
coverage). So the model-sensitive risk is currently **unexercisable except live**.

This task closes A2: add a behavioural smoke arm for the openai-compatible seam and run a full pipeline cycle
against a local vLLM/Ollama, mapping each tier to a served model and recording pass rates.

**Key deliverables:**
1. An openai-compatible arm in `gateway-smoke.smoke.ts` exercising structured-output + tool-calling.
2. A recorded-response fixture so the structured-output/fence-recovery path is validatable without a live GPU.
3. A documented full `--kind all` dogfood cycle against a local vLLM/Ollama with per-tier pass-rate results.

**Expected outcome:** a validated tier→vLLM-model map + evidence that structured output and tool-calls survive
on the chosen local models, or a concrete list of models that fail and why.

## 2. Motivation

**Current problems:**
- The production model substrate has never been exercised end-to-end.
- Structured-output/tool-calling robustness is model-sensitive; the codebase already carries scar tissue (`jsonStructuredOutput` + `extractJsonObject`, `tool-call-repair`) for exactly this — but only proven on DeepSeek/OpenModel.
- `smoke-openai-compatible.ts` proves connectivity, not capability.
- There is no mock/recorded vLLM fixture, so the fence-recovery path can only be hit with a live GPU.

**Benefits:**
- De-risks the single highest-impact staging risk (R1) before the validation gate.
- Produces the tier→model map RAPP-538/T2 defers to the syntact team.
- Gives a CI-runnable (fixture-backed) regression for the seam, not just a live-only check.

## 3. Technical Background

**Current:** `src/mastra/agents/model-config.ts` `viaOpenAiCompatible()` maps `openai-compatible/<id>` →
`@ai-sdk/openai-compatible` config (keyless-first, base URL from `OPENAI_COMPATIBLE_BASE_URL`).
`src/mastra/agents/gateway-smoke.smoke.ts` behaviourally smokes other gateways; `scripts/agent-contract-smoke.ts`
drives every agent through the production wrapper with structured output on whatever tier is configured, but
needs a live endpoint.

**Target:** (a) `gateway-smoke.smoke.ts` gains an `openai-compatible` case (tool-call + structured-output round
trip against a configured endpoint, opt-in gated like the others); (b) a recorded-response fixture drives a
deterministic structured-output + fence-recovery test with no live endpoint; (c) `agent-contract-smoke.ts` +
`dogfood:cycle` are run with `MODEL_TIER_*=openai-compatible/<id>` and results recorded under `docs/testing/`.

## 4. Scope

**In scope:**
- ✅ openai-compatible behavioural smoke arm (structured output + tool-calling).
- ✅ Recorded-response fixture + a deterministic fence-recovery/structured-output test.
- ✅ A documented live `--kind all` dogfood run against a local vLLM/Ollama, per-tier pass rates recorded.
- ✅ A tier→model recommendation written into `docs/deployment/model-provider-contract.md` (or a testing report).

**Out of scope:**
- ❌ Standing up the production vLLM cluster (deployer/infra Track B).
- ❌ Selecting the final production models (stakeholder decision D4 — this task produces the evidence).
- ❌ Changing the routing seam itself (task.101/116 own it) unless a defect is found.

## 5. Breaking Changes

None — additive test/eval infrastructure + documentation. If validation surfaces a seam defect, the fix is
scoped to a follow-up bug task, not this validation task.

## 6. Implementation Plan

> Detailed implementation guide: [task.120.plan.vllm-openai-compatible-seam-validation.md](task.120.plan.vllm-openai-compatible-seam-validation.md)

**Phase 1 — Behavioural smoke arm (Risk: Low)**
- [ ] Add an `openai-compatible` case to `gateway-smoke.smoke.ts`: a structured-output generation + a tool-call round-trip, opt-in gated on `OPENAI_COMPATIBLE_BASE_URL`.
- [ ] Extend `scripts/smoke-openai-compatible.ts` (or a sibling) to optionally exercise a tool-call, not just text.

**Phase 2 — Recorded fixture + deterministic test (Risk: Medium)**
- [ ] Capture representative vLLM responses (clean JSON, fenced JSON, malformed tool-call) into a fixture.
- [ ] Add a deterministic test driving `jsonStructuredOutput`/`extractJsonObject` + `tool-call-repair` off the fixture (no live endpoint) so CI can regress the recovery path.

**Phase 3 — Live full-cycle validation (Risk: High — model-dependent)**
- [ ] Map each tier (`code`/`review`/`analysis`) + scorer to a candidate local model via `MODEL_TIER_*`.
- [ ] Run `npm run smoke:agents` then `npm run dogfood:cycle -- --kind all` against the local endpoint.
- [ ] Record per-tier structured-output/tool-call pass rates + accept/qa-cycle outcomes.

**Phase 4 — Report + recommendation (Risk: Low)**
- [ ] Write `docs/testing/vllm-seam-validation-<date>.md` with results + a tier→model recommendation; update the model-provider contract.

## 7. Files Summary

**Tests/Eval:** `src/mastra/agents/gateway-smoke.smoke.ts` (extend), a new recorded-fixture + deterministic spec, `scripts/smoke-openai-compatible.ts` (optional tool-call arm).
**Docs:** `docs/testing/vllm-seam-validation-<date>.md` (new), `docs/deployment/model-provider-contract.md` (tier→model recommendation).
**Config:** `.env.example` (document `OPENAI_COMPATIBLE_SMOKE_MODEL` / tier overrides for the run).

## 8. Testing Strategy

- **Behavioural smoke:** structured output + tool-calling against a live openai-compatible endpoint (opt-in).
- **Deterministic fixture test:** fence-recovery + malformed-tool-call repair off recorded responses (CI-safe, zero-token).
- **Live e2e:** `smoke:agents` + `dogfood:cycle --kind all` on the vLLM endpoint; compare against the GitHub/DeepSeek baseline trend (`docs/testing/live-trend.jsonl`).
- **Determinism:** reuse the temperature-0 pin + judge-replay approach for gate stability on the new models.

## 9. Success Criteria

**Functional:**
- [ ] The openai-compatible smoke arm passes structured-output + tool-call round-trips on ≥1 candidate model.
- [ ] The deterministic fixture test exercises clean/fenced/malformed cases and passes in CI (zero-token).
- [ ] A full `--kind all` dogfood cycle reaches an accepted terminal on the local vLLM endpoint (or gaps documented).

**Quality:**
- [ ] Per-tier pass rates recorded; the tier→model map is evidence-backed, not assumed.
- [ ] `npm run typecheck`/`lint`/`test` green with the new fixtures/specs.

**Migration/Docs:**
- [ ] `docs/testing/vllm-seam-validation-<date>.md` + model-provider-contract recommendation written.

## 10. Risk Assessment

**HIGH — a candidate model can't sustain structured output/tool-calls.** Probability Med–High, Impact High (blocks the value prop). Mitigation: test multiple models; keep the `jsonStructuredOutput`/`tool-call-repair` seams; escalate model choice (D4) with the platform owner; provider-neutral fallback.

**MEDIUM — recorded fixtures drift from real vLLM behaviour.** Mitigation: capture from the actual target model/version; refresh when the model changes; keep the live smoke as the source of truth.

**LOW — endpoint availability for the live run.** Mitigation: a local Ollama stand-in for the smoke; document the exact endpoint used.

## 11. Rollback Plan

This is validation + additive test infra — "rollback" = not adopting the seam for a tier. **Trigger:** no
candidate model passes → keep the current DeepSeek/OpenModel routing and escalate the model decision (D4).
**Forward fix:** any seam defect found becomes a scoped bug task; the fixtures/smoke remain as regression assets.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:18 | Initial GitHub issue created (#451) |
| 2026-07-17       | ⏸ `/develop-next` deferred: no vLLM/Ollama endpoint reachable in the dev env, so Phase 3 (live A2 dogfood proof) is unrunnable. Phases 1/2/4 CI-safe & buildable; item skipped until an endpoint / `OPENAI_COMPATIBLE_BASE_URL` exists rather than accept a partial A2 close. |
<!-- github-sync-changelog-end -->
