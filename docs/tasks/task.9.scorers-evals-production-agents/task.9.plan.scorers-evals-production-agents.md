---
id: task.9.plan
title: "Implementation Plan: Scorers and evals on production pipeline agents"
type: plan
task-ref: task.9.scorers-evals-production-agents.md
---

# Implementation Plan: Scorers and evals on production pipeline agents

> Requirements and success criteria: [task.9.scorers-evals-production-agents.md](task.9.scorers-evals-production-agents.md)

## Overview

Three additive deliverables, built in dependency order: (1) a scorer suite + live attachment, (2) an offline eval harness that grades the agents against historical artifacts, (3) an aggregate report. Everything is observer-only — no agent instruction, tool, output-schema, or workflow-state change (ADR 0001). The two new scorers are heuristic (no LLM cost); only the reused `answerRelevancyScorer` is LLM-judged.

## Phase 0 — Blocking API verification (do FIRST)

Before writing any code, verify against the installed Mastra version (`@mastra/core` 1.38.0) via the `/mastra` skill + Context7 — **do not work from memory**:

- **Construction-time `scorers` on `Agent`** — the exact config shape and the **sampling-rate** field name/shape (e.g. `{ scorer, sampling: { type: 'ratio', rate } }` vs a bare rate). Confirm a scorer failure is non-blocking by default.
- **`createScorer`** chaining surface — `.generateScore(...)` signature and what `run` exposes (`run.output`, `run.input`, structured output access) — cross-check against the working `weather-scorer.ts`.
- **`createAnswerRelevancyScorer`** — current import path (`@mastra/evals/scorers/prebuilt` per `answer-relevancy-scorer.ts`) and options.
- **Offline eval runner** — `runEvals` (or current equivalent): data-item shape (`{ input, expected }`?), how `scorers` are passed, and how the result exposes per-item scores.
- **Reading persisted scores** — how to query scores from the LibSQL `default` store and aggregate observability spans from the DuckDB domain (for Phase 4). Confirm the store accessor surface on the `mastra` instance.

Record the confirmed signatures at the top of the implementation report; the rest of this plan assumes them.

## Phase-by-Phase Implementation Guide

### Phase 1: Scorer suite

**Files to create:**
- `src/mastra/scorers/gate-consistency-scorer.ts` — mirror `weather-scorer.ts`'s `createScorer({ id, description }).generateScore(...)` shape.
- `src/mastra/scorers/review-completeness-scorer.ts` — same primitive.
- `src/mastra/scorers/gate-consistency-scorer.spec.ts`, `review-completeness-scorer.spec.ts` — co-located.

**gate-consistency-scorer** — intrinsic check on the qaStoryAgent gate object. The decision field is named **`gate`** with enum **`PASS | CONCERNS | FAIL | WAIVED`**; `top_issues: [{ severity: 'low'|'medium'|'high' }]` (verified against `qa-gate-output.ts`). Logic (extract as a pure helper `scoreGateConsistency(gate)` so it is strip-types-testable):
- **WAIVED → N/A:** a WAIVED gate is a human override with no intrinsic consistency — the helper returns `null` (abstains) and the scorer emits no score, so WAIVED gates don't pollute averages.
- PASS with any `high` issue → 0 (contradiction).
- PASS with a `medium` issue → 0.5.
- CONCERNS with a `high` issue → 0.5 (should arguably be FAIL).
- FAIL with no issues → 0; the `gate` value matching the max severity (PASS/no-issues, CONCERNS/medium, FAIL/high) → 1.
- The field names above are verified, but still cross-check a real `*.gate.*.yml` (Phase 3 loader) before finalising the enums in case the schema evolves.

**review-completeness-scorer** — intrinsic check on reviewAgent output. The agent validates across **7 categories** and returns a GO/NO-GO decision (see `review-agent.ts` instructions for the canonical category list). Pure helper `scoreReviewCompleteness(output)`:
- fraction of the 7 categories addressed × presence of an explicit decision (decision absent → cap the score).

**Pure-helper rule:** the spec imports only the helper, never `@mastra/core/evals`, so it runs under `--experimental-strip-types` ([[test-runner-strip-types-constraints]]). The scorer file wraps the helper inside `createScorer(...).generateScore(({ run }) => helper(parse(run.output)))`.

### Phase 2: Live attachment (construction-time `scorers:`)

**Files to modify:**
- `src/mastra/agents/develop-story/review-agent.ts` — add `scorers:` (review-completeness + answerRelevancy), sampled.
- `src/mastra/agents/develop-story/qa-story-agent.ts` — add `scorers:` (gate-consistency + answerRelevancy), sampled.
- `src/mastra/agents/develop-story/finalise-agent.ts` — add `scorers:` (answerRelevancy), sampled.
- `src/mastra/index.ts` — add the two new scorers to the `scorers: { ...referenceScorers, answerRelevancyScorer }` map (line 69), additive.

**Shape** (confirm exact field names in Phase 0):
```ts
// in the new Agent({ ... }) config, alongside model/tools:
scorers: {
  reviewCompleteness: { scorer: reviewCompletenessScorer, sampling: { type: 'ratio', rate: 0.2 } },
  relevancy:          { scorer: answerRelevancyScorer,     sampling: { type: 'ratio', rate: 0.2 } },
},
```
Keep the rate low (0.1–0.2) — these run on every pipeline pass and `answerRelevancyScorer` costs tokens. Heuristic scorers (gate-consistency, review-completeness) are cheap, but sampling keeps store volume sane.

### Phase 3: Offline eval harness

**Files to create:**
- `src/mastra/evals/dataset-loaders.ts` (+ `.spec.ts`)
- `src/mastra/evals/run-evals.ts`

**dataset-loaders.ts** — pure functions, no `@mastra/core` import (testable):
- `loadGateDataset(globRoots): GateRecord[]` — glob `**/*.gate.*.yml` under `docs/prd/` + `docs/tasks/`, parse YAML, extract `{ storyId, input: <story+context summary>, expected: { decision, topIssues } }`. Skip files that don't parse to a confident decision.
- `loadReviewDataset(globRoots): ReviewRecord[]` — glob `**/*.review.*.md`, extract category outcomes + GO/NO-GO from the markdown structure; **best-effort** — skip files that don't yield a confident label (Risk 3). Start by supporting the dominant review-report format; log skips.
- A YAML parser is needed — check `package.json` for an existing dep (the gate-file helpers may already pull one in); reuse it, else add `yaml`.

**run-evals.ts** — the runner (makes real LLM calls; needs `GOOGLE_API_KEY`):
- For the **gate** dataset (clean labels — do this path first): replay each record through `qaStoryAgent`, compare predicted `decision` to `expected.decision`, compute agreement % (exact-match) + a confusion summary.
- For the **review** dataset (best-effort): replay through `reviewAgent`, compute category-coverage accuracy.
- Support `--limit N` / sampling to bound cost (Risk 2). Emit JSON + a human-readable summary including the sample size.
- Prefer the verified `runEvals` API if it fits; otherwise a thin loop calling `agent.generate(input)` and the scorers directly is acceptable — whichever the Phase 0 verification shows is current and least brittle.

### Phase 4: Aggregate report

**File to create:** `src/mastra/evals/report.ts`

- Query the LibSQL `default` store for persisted **scores** (from live sampling) → per-scorer averages.
- Query the DuckDB `observability` domain for completed `developStoryWorkflow` runs → derive iterations (develop-loop count), QA cycles, halts (suspend/abort spans), and gate-decision distribution. Use the store accessors confirmed in Phase 0; if span querying is awkward, fall back to whatever run-summary surface the store exposes.
- Output: JSON + a printed table. Keep it read-only.

### Phase 5: Scripts, docs, verify

- `package.json`: `"eval": "node --experimental-strip-types src/mastra/evals/run-evals.ts"`, `"eval-report": "node --experimental-strip-types src/mastra/evals/report.ts"` — match the existing harness/test runner invocation style (check how `.harness.ts` files are run). If the runner can't be strip-types'd (imports `@mastra/core`), invoke via the same mechanism the harnesses use.
- `README.md`: document both commands, the `GOOGLE_API_KEY` + cost caveat, the `--limit` flag, and the live-sampling behaviour.
- Verify: `tsc --noEmit`; `npm test`; `npm run eval --limit 10` to produce a baseline agreement number; one develop-loop harness run to confirm sampled scores land in the store.

## Key Patterns and References

- **Scorer construction:** copy `src/mastra/scorers/weather-scorer.ts` (heuristic) and `answer-relevancy-scorer.ts` (prebuilt) verbatim as structural templates.
- **Scorer registration:** `src/mastra/index.ts:69` — additive `scorers: { ...referenceScorers, answerRelevancyScorer }` map; new entries join `weatherScorer` (in `referenceScorers`) and `answerRelevancyScorer`.
- **Store config:** `src/mastra/index.ts:77-88` — LibSQL `default` (scores) + DuckDB `observability` (spans). Paths land in `src/mastra/public/` at runtime ([[mastra-dev-storage-paths]]).
- **Gate-file format:** the qa-loop gate helper (`gate-file.ts`) and existing `*.gate.*.yml` files define the YAML schema the loader must parse — read one real gate before writing the loader.
- **task.1 precedent:** `docs/tasks/task.1.answer-relevancy-scorer/` is the prior scorer task (added `answerRelevancyScorer`) — reuse its model/`GOOGLE_API_KEY` wiring notes.
- **Strip-types constraint:** all specs test pure helpers, never `@mastra/core` ([[test-runner-strip-types-constraints]]).
- **ADR 0001:** scorers/evals are observers — deterministic, side-effect-free w.r.t. pipeline state; they never feed back into a run.

## Testing Approach

- **Unit (per-PR, `npm test`):** pure helpers — `scoreGateConsistency`, `scoreReviewCompleteness`, `loadGateDataset`/`loadReviewDataset` against checked-in real fixtures (point at 1–2 actual `*.gate.*.yml` / `*.review.*.md`). Cover consistency contradictions, coverage fractions, and malformed-file skipping.
- **Integration (manual / nightly, secret-gated per task.6):** `npm run eval --limit N` completes and emits an agreement summary; a develop-loop harness run shows sampled scores in the store; `npm run eval-report` prints a rollup. Not per-PR (needs `GOOGLE_API_KEY` + network + cost).
- **Regression:** `tsc --noEmit` clean + full existing suite green — proves the additive `scorers:` props and new dir don't break the tree.
