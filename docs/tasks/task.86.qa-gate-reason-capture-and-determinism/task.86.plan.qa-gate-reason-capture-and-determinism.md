---
id: task.86.plan
title: "Implementation Plan: QA gate-reason capture"
type: plan
task-ref: task.86.qa-gate-reason-capture-and-determinism.md
---

# Implementation Plan: QA gate-reason capture

> Requirements and success criteria: [task.86.qa-gate-reason-capture-and-determinism.md](task.86.qa-gate-reason-capture-and-determinism.md)

> **Scope note (2026-07-07 review):** task split. This plan covers the **capture** (Phases 1–2 +
> validation). The live determinism study + `qaStoryAgent` judge change moved to **task.87**.

## Overview

The terminal `QaGate { gate, top_issues[], nfr_validation }` is built by `qaStoryAgent` inside
`qa-loop-body-step.ts` and consumed by `isNonActionableConcerns` (routing) and finalise — but only
`gate.gate` (the enum) is persisted to `state.lastQaGate`. This plan distils the gate's *reason* into a
bounded object and threads it through `state → RunReport → live-trend → findings`, so a committed
non-acceptance is diagnosable without a re-run. All work here is additive observability (safe); it is
inert to gates/routing/finalise. The follow-up (task.87) uses the new `gateReason.cosmetic` signal to
quantify and reduce judge non-determinism.

## Key Patterns and References

- **Cosmetic classification already exists.** `src/mastra/pipeline/loops/qa-loop-check.ts:isNonActionableConcerns`
  classifies a `CONCERNS` whose `top_issues` are all `low` + non-dev-owned + non-code-edit as
  non-actionable; `FORMAT_SIGNAL` / `FILENAME_TOKEN` regexes distinguish format nits. Reuse these — do
  **not** invent a second taxonomy (mirrors the task.34 "one source of truth" principle).
- **Additive state field convention.** `pipeline-state.ts` fields carry a `.describe()` provenance note
  ("Written by X; read by Y") and are explicitly additive-only (see `lastQaGate` at line 186,
  `qaCycleCount` "bounded ≤ ~30"). Follow that for `terminalGateReason`.
- **Place `gateReason` in `volatile`, not `stable` (review decision).** `volatile.modelTiers` (task.74)
  is the exact precedent: informational, run-to-run-varying, persisted, projected to live-trend, and
  **never diffed**. `RUN_REPORT_SCHEMA_VERSION` lives at `run-report.ts:49`, stamped at line 317;
  volatile fields are "never diffed" (line 47–48). Do **not** add `gateReason` to `stable`: the `stable`
  diff path (`run-report-diff.ts:strictRegressions`, line 158) iterates **every** `FIELD_SEVERITY` key on
  full equality, and `FIELD_SEVERITY` is compile-typed so "the diff can never silently skip a stable
  field" (line 78–82). There is no ignore set to exempt a stable field — but a `volatile` field needs no
  exemption, so `run-report-diff.ts` requires **no change**.
- **Projection precedent.** `live-trend.ts:projectModelTiers` (line 88–97) returns `null` for pre-v5
  reports; clone its shape for `projectGateReason`.
- **Test constraints.** `@mastra/core` steps don't load under `node --experimental-strip-types`; keep
  `distilGateReason`/`projectGateReason` pure exported helpers so `npm run harness` can test them
  (see the test-runner-strip-types memory).

## Phase-by-Phase Implementation Guide

### Phase 1 — Persist the gate reason into state

**`src/mastra/agents/shared/qa-gate-output.ts`** — add the type + distiller next to `QaGate`:

```ts
export interface GateReason {
  verdict: QaGate['gate'];              // PASS | CONCERNS | FAIL | WAIVED
  issueCount: number;
  topFindings: string[];                // ≤3, each truncated (e.g. .slice(0, 160))
  severities: Record<string, number>;   // { low: n, medium: n, high: n }
  cosmetic: boolean;                     // true ⇔ isNonActionableConcerns-equivalent
}

const MAX_FINDINGS = 3;
const MAX_FINDING_LEN = 160;

export function distilGateReason(gate: QaGate, cosmetic: boolean): GateReason {
  const issues = gate.top_issues ?? [];
  const severities: Record<string, number> = {};
  for (const i of issues) severities[i.severity] = (severities[i.severity] ?? 0) + 1;
  return {
    verdict: gate.gate,
    issueCount: issues.length,
    topFindings: issues.slice(0, MAX_FINDINGS).map((i) => (i.finding ?? '').slice(0, MAX_FINDING_LEN)),
    severities,
    cosmetic,
  };
}
```

Pass `cosmetic` in from the call site so the classifier stays single-sourced (don't duplicate
`isNonActionableConcerns` logic here). Export `isNonActionableConcerns` from `qa-loop-check.ts` if it
isn't already, or expose a thin `isCosmeticConcerns(gate)` wrapper there.

**`src/mastra/pipeline/state/pipeline-state.ts`** — additive field (near `lastQaGate`, line ~186):

```ts
terminalGateReason: z
  .object({
    verdict: z.string(),
    issueCount: z.number(),
    topFindings: z.array(z.string()),
    severities: z.record(z.string(), z.number()),
    cosmetic: z.boolean(),
  })
  .nullable()
  .optional()
  .describe(
    'task.86 — distilled reason for the terminal QA gate (top_issues roll-up). Written by ' +
      'qa-loop-body-step alongside lastQaGate; read only by RunReport/live-trend/findings. ' +
      'Observability only — never read by gates/routing/finalise. Bounded: ≤3 findings, each ≤160 chars.',
  ),
```

**`src/mastra/pipeline/loops/qa-loop-body-step.ts`** — at each site that sets `lastQaGate`
(gate-exit HALT, on-halt, non-exit cycle write; grep `lastQaGate` in this file + `on-halt-gate-step.harness.ts`),
also set `terminalGateReason: distilGateReason(gate, isCosmeticConcerns(gate))`. Keep it in the same
state write object so they can never diverge.

**Tests** — `qa-gate-output.spec.ts`: substantive (`high` severity → `cosmetic:false`), cosmetic
(all `low`/non-dev/non-code-edit → `cosmetic:true`), empty `top_issues` (→ `issueCount:0`, `cosmetic:true`
per `[].every()`), truncation (>3 findings capped; long finding sliced), severity roll-up.

### Phase 2 — Surface in RunReport / live-trend / findings

**`src/mastra/evals/run-report.ts`**
- Line 49: `RUN_REPORT_SCHEMA_VERSION = 6`.
- Add to the **`volatile`** zod object (`runReportVolatileSchema`, near `modelTiers`, ~line 206) a
  nullable `gateReason` matching the `GateReason` shape.
- In the builder (the `volatile: { ... modelTiers: meta.modelTiers ?? null }` block, ~line 343–355), add
  `gateReason: objOrNull(state, 'terminalGateReason')` (add an `objOrNull` helper alongside
  `strOrNull`/`numOrNull`/`boolOrNull` — none exists yet).

**`src/mastra/evals/run-report-diff.ts`** — **no change.** `gateReason` is in `volatile`, which is never
diffed, so a re-worded finding can never churn a committed baseline. (This is the whole reason for the
`volatile` placement — contrast the `stable` path, which would compile-force a `FIELD_SEVERITY` entry and
diff on full equality.)

**`src/mastra/evals/live-trend.ts`**
- Add `gateReason` (nullable) to `liveTrendRowSchema` (near `lastQaGate`, line 41).
- Add `projectGateReason(report)` returning `report.volatile.gateReason ?? null` (guard for pre-v6 where
  the field is absent → `null`), mirroring `projectModelTiers` (line 88–97).
- Populate it in the row builder (near line 126–140).

**`src/mastra/evals/finding.ts`** — when emitting the non-accepted stub, include the `gateReason`
(verdict + top findings) so `.e2e/findings/*.stub.md` shows the cause inline.

**`src/mastra/evals/live-report.ts`** — in the `--json` aggregation, add a per-(scenario, model)
`concernsBreakdown: { cosmetic: n, substantive: n }` derived from `gateReason.cosmetic` over `CONCERNS`
rows.

**Back-compat + baselines** — pre-v6 reports lack `gateReason`; the zod `.nullable().optional()` +
`?? null` in projection cover deserialisation. Regenerate committed baselines for the v6 bump (same
one-liner used for the task.74 v5 bump — document it in the PR). Add a spec asserting a pre-v6 fixture
loads with `gateReason: null`.

### Phase 3 — Validation & docs

- `format:check`, lint (`biome`), typecheck, `npm run harness` all green.
- Update doc comments in `run-report.ts`/`live-trend.ts` to mention `gateReason`.
- Update `docs/tasks/task-registry.md`: mark task.86 row; register task.87 (determinism study + judge
  fix follow-up); bump Next Available → 88.

## Testing Approach

- **Unit (`npm run harness`):** `distilGateReason` (Phase 1 cases above), `projectGateReason`
  (null pre-v6 / populated v6), v6 RunReport shape + pre-v6 back-compat null.
- **Baseline:** regenerate under `meta.schema: 6`; no `run-report-diff` change (volatile never diffed).
- **Live (acceptance):** a non-accepted run must carry a non-null `volatile.gateReason` in its committed
  report/findings. The repeat-run variance study is task.87.

## Follow-up: task.87 (determinism study + judge fix)

Out of scope here, gated on this task's `gateReason` signal:
- A controlled repeat-run study (`{deepseek, google} × {dogfood-task1, dogfood-story1}`, N≥5/cell) using
  `gateReason.cosmetic` to split cosmetic vs substantive `CONCERNS`.
- A `qaStoryAgent` determinism-reduction change (temperature pin and/or a bounded cosmetic re-vote),
  measured before/after, with a hard non-suppression gate (every substantive `CONCERNS` still non-accepts).
