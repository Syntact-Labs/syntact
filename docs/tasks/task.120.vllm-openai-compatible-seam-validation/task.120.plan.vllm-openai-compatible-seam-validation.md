---
id: task.120.plan
title: "Implementation Plan: vLLM / openai-compatible seam validation"
type: plan
task-ref: task.120.vllm-openai-compatible-seam-validation.md
---

# Implementation Plan: vLLM / openai-compatible seam validation

> Requirements and success criteria: [task.120.vllm-openai-compatible-seam-validation.md](task.120.vllm-openai-compatible-seam-validation.md)

## Overview

Add behavioural (not just routing) validation for `openai-compatible/*`: a live smoke arm, a CI-safe recorded
fixture for the structured-output/tool-call-repair path, and a documented full dogfood cycle against a local
vLLM/Ollama.

## Phase-by-Phase Implementation Guide

### Phase 1: Behavioural smoke arm

**Files:** `src/mastra/agents/gateway-smoke.smoke.ts` (extend), `scripts/smoke-openai-compatible.ts` (optional arm).

- Mirror the existing OpenModel/OpenRouter/DeepSeek cases in `gateway-smoke.smoke.ts`: one structured-output
  generation (a small zod schema) + one tool-call round-trip, gated on `OPENAI_COMPATIBLE_BASE_URL` being set
  (skip cleanly otherwise, like the other gateway cases).
- Reuse the production wrapper path (`generateStructured` / the resilient variant) so the smoke exercises the
  *same* code the pipeline uses, not a bespoke call.

### Phase 2: Recorded fixture + deterministic test

**Files:** a new fixture dir (mirror `scripts/e2e/fixtures/judge-replay/`) + a co-located spec.

- Capture three response shapes from the target vLLM model: clean JSON object, prose+```json fenced object,
  malformed tool-call JSON.
- Drive `jsonStructuredOutput` + `extractJsonObject` (see `src/mastra/agents/` structured-output helpers) and
  `tool-call-repair.ts` off the fixtures; assert each recovers. This is the zero-token CI regression for the
  model-sensitive risk.

### Phase 3: Live full-cycle validation

- Set `MODEL_TIER_CODE`/`REVIEW`/`ANALYSIS` + `SCORER_MODEL` to `openai-compatible/<id>` per candidate model.
- `npm run smoke:agents` (agent-contract-smoke) → confirms every agent's structured output resolves on the model.
- `npm run dogfood:cycle -- --kind all` → full spine; capture the RunReport + token ledger.
- Record per-tier structured-output/tool-call pass rates and the accept/qa-cycle outcome.

### Phase 4: Report + recommendation

- `docs/testing/vllm-seam-validation-<date>.md`: matrix of model × (structured-output, tool-call, full-cycle).
- Update `docs/deployment/model-provider-contract.md` with the evidence-backed tier→model recommendation.

## Key Patterns and References

- `src/mastra/agents/gateway-smoke.smoke.ts` — the behavioural-smoke pattern to extend.
- `scripts/agent-contract-smoke.ts` — drives all agents through the prod wrapper on the configured tier.
- `src/mastra/pipeline/tools/tool-call-repair.ts`, the `jsonStructuredOutput`/`extractJsonObject` helpers — the recovery path under test.
- `scripts/e2e/dogfood-cycle.ts`, `docs/testing/live-trend.jsonl` — the live-cycle runner + baseline trend.
- `scripts/e2e/fixtures/judge-replay/` — the recorded-fixture precedent.

## Testing Approach

- Zero-token deterministic fixture test in CI; opt-in live smoke + dogfood cycle for the substrate proof.
- Compare live results against the existing DeepSeek/GitHub baseline to isolate model-seam regressions.
