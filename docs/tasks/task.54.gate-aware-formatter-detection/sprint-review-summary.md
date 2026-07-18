# Sprint Review Summary — Task 54: Gate-aware formatter detection

**Status:** ✅ Accepted — 2026-06-29
**PR:** [#291](https://github.com/Gamaroff/syntact/pull/291) → develop
**Issue:** [#290](https://github.com/Gamaroff/syntact/issues/290) (closed)
**QA Gate:** PASS (100/100)

## Summary

Made `detectFormatter()` in the pipeline's artifact formatter **gate-aware**. It previously returned `prettier` as soon as `node_modules/.bin/prettier` resolved, so a **biome-gated** consumer carrying prettier transitively would have its generated artifacts reformatted by prettier and then rejected by the real `biome format --check` gate — the latent failure mode task.51 set out to eliminate.

## What changed

- `detectFormatter` now resolves the formatter in strict precedence: **script-first** (the consumer's `format`/`format:check` npm script — the gate, authoritative) → **config-file presence** (`biome.json(c)` / `.prettierrc*` / `prettier` key) → **binary presence** (prior behaviour, final fallback).
- All probing goes through the injected `run` seam (sandbox-safe); strip-safe and best-effort/non-blocking contracts preserved.
- When a single script names both formatters, the **first-invoked** one wins (QA code-review refinement).
- Resolved the task.51 §3 known-limitation note.

## Testing & QA

- `format-artifacts.spec.ts`: 16/16 (6 new gate-aware cases) · Full suite: 1238/1238 · `tsc --noEmit` + biome lint/format clean.
- 1 QA cycle, gate PASS; one medium-confidence code-review finding fixed in-cycle.

## Files

- `src/mastra/pipeline/workspace/format-artifacts.ts`
- `src/mastra/pipeline/workspace/format-artifacts.spec.ts`
- `docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.consumer-docs-format-gate-artifacts.md` (note resolved)

## Impact

Closes a latent correctness gap for biome-gated consumers; no observable change for prettier-gated/single-formatter repos. Internal helper — no public API change.
