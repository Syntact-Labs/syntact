---
id: task.74.plan
title: "Implementation Plan: model attribution for live e2e runs"
type: plan
task-ref: task.74.run-model-attribution.md
---

# Implementation Plan: model attribution for live e2e runs

> Requirements and success criteria: [task.74.run-model-attribution.md](task.74.run-model-attribution.md)

## Overview

Thread the already-resolved model tier configuration (`resolveTierModel` in
`src/mastra/agents/model-config.ts`) into the live runner's `buildRunReport` meta, persist it
additively (RunReport v5 + trend-row projection), and group `live-report` aggregates by a
tier-primaries fingerprint. All persistence changes follow the additive `.optional().nullable()`
pattern established by v2–v4.

## Phase-by-Phase Implementation Guide

### Phase 1 — capture (id helper + RunReport v5 + runner wiring)

**Files:** `src/mastra/agents/model-config.ts` (+ `model-config.spec.ts`),
`src/mastra/evals/run-report.ts`, `scripts/e2e/run-e2e-live.ts`,
`src/mastra/evals/run-report.spec.ts`, `src/mastra/evals/e2e/*.baseline.json` (regen).

**`model-config.ts` — `modelTierIds()` helper (do this first):**

`resolveTierModel(tier)` returns a **`ModelWithRetries[]`** chain, and each entry's `.model` is a
`MastraModelConfig` — after the gateway mappers (`viaOpenModel`/`viaDeepSeek`/`viaOpenRouter`) it may
be an **object** carrying provider options/headers, NOT a plain string. The `ModelWithRetries.id`
field is a distinct optional identifier, not the model id. So do **not** read `.model` raw into a
`z.string()`. Instead add a pure helper that yields canonical id **strings** only:

```ts
// returns the canonical model-id string for a resolved entry, never the raw config object.
function modelIdOf(entry: ModelWithRetries): string { /* pre-gateway id / stable string form */ }

export function modelTierIds(): { tier: ModelTier; primary: string; fallbacks: string[] }[] {
  return (['code', 'review', 'analysis', 'structuredOutput'] as const).map((tier) => {
    const chain = tier === 'structuredOutput' ? [structuredOutputModel] : resolveTierModel(tier);
    return { tier, primary: modelIdOf(chain[0]), fallbacks: chain.slice(1).map(modelIdOf) };
  });
}
```

Spec (`model-config.spec.ts`, strip-types-safe): every emitted value is a string; assert the output
contains no `providerOptions` / `headers` / key-bearing substrings even when a tier is gateway-mapped
to an object config. This is the guard that pins the "model ids only, no secrets" criterion.

**`run-report.ts`:**

- Bump `RUN_REPORT_SCHEMA_VERSION` to `5`; append a version-history comment entry mirroring the
  v4 (task.73) style.
- Add to `runReportVolatileSchema` (NOT stable — model config is env-dependent and must never gate
  the structural diff):

  ```ts
  const modelTierEntrySchema = z.object({
    tier: z.enum(['code', 'review', 'analysis', 'structuredOutput']),
    primary: z.string(),          // canonical model id only (from modelTierIds()) — never keys
    fallbacks: z.array(z.string()),
  });
  // volatile:
  modelTiers: z.array(modelTierEntrySchema).optional().nullable()
  ```

- Extend `BuildRunReportMeta`'s optional **caller-supplied** volatile inputs with `modelTiers` and
  pass it through in `buildRunReport` — same seam as `tokenUsage` / `bugReportsEmitted` / timing
  (`run-report.ts:202-220`). NOT the `tokenUsageDetail`/`stageEvents` path: those are read off
  `state.tokenUsage` inside `buildRunReport`, whereas `modelTiers` is env-derived and must come from
  the runner. `run-report.ts` must NOT import `model-config.ts`.

**`run-e2e-live.ts`:**

- At run start (near `resolveBudget`), call `modelTierIds()` (from `model-config.ts`, or a thin
  re-export via the core helper) and pass the result straight into the report meta. Because
  `run-e2e-live.ts` calls `main()` at load and is non-importable, any wrapping logic that needs a
  spec goes in an existing `*-core.ts` module (`dogfood-remote-core.ts` / `dogfood-cycle-core.ts`,
  task.70/71 precedent) — but the id-derivation itself already lives in the spec-covered
  `modelTierIds()`, so the runner just forwards it.
- `run-e2e-file.ts` is untouched: mocked agents ⇒ `modelTiers` stays absent/null; baselines
  regenerate only for the `meta.schema: 5` bump.

**Import caution:** `model-config.ts` stays `@mastra/core`-free for anything imported into
strip-types spec'd modules (it has its own `model-config.spec.ts`, so the resolver + `modelTierIds()`
are safe to spec). `run-report.ts` must NOT import `model-config.ts` — only the runner/core helper
does.

### Phase 2 — persist (trend row projection)

**Files:** `src/mastra/evals/live-trend.ts`, `live-trend.spec.ts`.

- Add to `liveTrendRowSchema` (additive, optional):

  ```ts
  modelTiers: z
    .object({
      code: z.string(),
      review: z.string(),
      analysis: z.string(),
      structuredOutput: z.string(),
    })
    .optional()
    .nullable()
  ```

  Primaries only — the fallback list stays in the archived full report (same lossy-projection
  rationale as task.73's `stageCount`).
- `buildLiveTrendRow`: project `report.volatile.modelTiers` →
  `{ code, review, analysis, structuredOutput }` (null when absent). Idempotency (by runId)
  unchanged.
- Specs: projection present/absent, old rows without the field still parse (`loadLiveTrend`).

### Phase 3 — report (per-model breakdown)

**Files:** `src/mastra/evals/live-report.ts`, `live-report.spec.ts`,
`docs/runbooks/live-e2e-dogfood-run.md`.

- `LiveRunRow`: carry `modelTiers` from both sources (archive `volatile.modelTiers` primaries win
  over the trend projection on dedupe, matching the existing archive-wins rule).
- Fingerprint: `modelFingerprint(row)` →
  `` `code=${code} review=${review} analysis=${analysis} so=${structuredOutput}` `` or `'unknown'`
  when null. Group key = primaries only (task doc risk §10: fallback churn must not regroup history).
- `aggregateByScenario`: nest a `byModel` breakdown (same aggregate shape per group — accept rate,
  qa-cycle/develop-iter avg+max, duration/token min-avg-max, N) and render it as an indented block
  under each scenario; `--json` includes it verbatim. Reuse the existing aggregate helpers — do not
  duplicate the math; extract the per-rows aggregation into a function both paths call.
- `findAnomalies`: append the fingerprint to each anomaly line (`model: <fingerprint>`); consider
  computing duration/token outlier medians **within** a model group when the group has ≥3 runs,
  falling back to scenario-wide medians otherwise (keeps small-N honest — mirror the existing ≥3-run
  minimum sample rule).
- Runbook: replace the "Model comparison log" table + "Known limitation" callout in
  `docs/runbooks/live-e2e-dogfood-run.md` with the automatic `byModel` usage
  (`npm run live-report -- --scenario dogfood-task1`).

## Key Patterns and References

- Additive schema evolution + version-history comment: `run-report.ts` v2–v4 entries.
- Runner-supplied volatile meta: task.73's `tokenUsageDetail` threading.
- Pure-core-vs-script split (specs run under strip-types; `run-e2e-live.ts` non-importable):
  `dogfood-remote-core.ts` / `dogfood-cycle-core.ts` (task.71).
- Missing-data bucket rendering: task.73's `runsWithoutStageData` in `aggregateStages`.

## Testing Approach

- `run-report.spec.ts`: v5 build round-trip with/without `modelTiers`; v4 fixture parses (null).
- `live-trend.spec.ts`: projection, null-tolerance, idempotent re-append.
- `live-report.spec.ts`: fixtures mixing two model configs + one unknown row → grouping counts,
  per-group accept rates, anomaly fingerprint, mixed v4/v5 dedupe (archive-wins).
- Gates: `npm run typecheck && npm run lint && npm test`, `npm run e2e:file -- --check` after
  baseline regen, `npm run harness` untouched-green.
