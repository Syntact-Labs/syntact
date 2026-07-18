---
id: task.126.plan
title: "Implementation Plan: Code-coverage measurement + gate"
type: plan
task-ref: task.126.code-coverage-measurement-gate.md
---

# Implementation Plan: Code-coverage measurement + gate

> Requirements and success criteria: [task.126.code-coverage-measurement-gate.md](task.126.code-coverage-measurement-gate.md)

## Overview

Measure coverage over the existing spec suite, baseline + threshold it in the gate chain, and resolve the
scorecard's `coveragePct` field honestly.

> Updated after review 1 (2026-07-18): flag compatibility verified, file paths corrected, Phase 3 re-scoped.
> See `task.126.review.1.code-coverage-measurement-gate.md`.

## Phase-by-Phase Implementation Guide

### Phase 1: Measure

- Add `test:coverage`: `node --experimental-strip-types --experimental-test-coverage --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`.
  **Verified working** in review 1 — the flags coexist; no c8 needed.
- **Pin the denominator.** Node reports only modules the run loads, so `@mastra/core`-dependent code is
  structurally absent (it can't load under strip-types). Decide the `--test-coverage-include` /
  `--test-coverage-exclude` globs and document what the number spans, *before* picking a threshold.
- Emit an lcov/summary report; gitignore its output dir; record the baseline % against the pinned denominator.

### Phase 2: Gate

- `.github/workflows/ci.yml` + `.githooks/pre-push`: **replace** the existing `Test` step with the
  coverage-enabled invocation rather than adding a second one — coverage still fails on test failure, and a
  duplicate run doubles the 133-file suite on every push. Keep the two files in lockstep.
- Start advisory (print, don't fail), then set `--test-coverage-lines=N` at the baseline minus a small margin.

### Phase 3: Resolve the scorecard field

- The two call sites are `scripts/e2e/eval-matrix.ts:180` and `scripts/e2e/eval-grade-pr.ts:133` — **not**
  under `src/mastra/evals/` (only `eval-scorecard.ts` lives there).
- Both grade **dogfood-repo** artifacts, so syntact's own coverage % is the wrong number for this field. Wire a
  per-artifact figure only if the graded run emits one; otherwise keep `null` and add a rationale comment
  mirroring the `acCoverage` precedent at `eval-matrix.ts:181-182`.

## Key Patterns and References

- `package.json` scripts (`test`; `harness` — the tsx runner, relevant only as a c8 contingency).
- `src/mastra/evals/eval-scorecard.ts` — the `coveragePct` input (nullable) + its 0.1 objective weight, and
  `weightObjective`'s renormalisation over present signals.
- `.github/workflows/ci.yml`, `.githooks/pre-push` — the four-gate chain to extend.
- `docs/architecture/concepts/tech-stack.md` — documents the runner + gate list; must be updated.

## Testing Approach

- Confirm a stable, reproducible coverage number across two runs on an unchanged tree.
- Verify the threshold fails below / passes at baseline.
- Confirm an eval run still produces a valid scorecard on whichever Phase-3 branch is taken (the field is
  nullable by design).
