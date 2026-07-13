# Sprint Review Summary — Task 83

**Task:** Format pipeline-generated doc artifacts before the QA judge
**Status:** ✅ Accepted (2026-07-07)
**PR:** [#359](https://github.com/Gamaroff/syntact/pull/359) → `develop`
**Category:** bugfix · **Priority:** High

---

## What was delivered

The develop-task pipeline was deterministically failing acceptance on its **own** unformatted implementation report: the QA loop's LLM judge runs the target repo's whole-tree `format:check`, which flagged the pipeline-committed `task.N.implementation.1.md` → `concerns-unfixable` at `qaCycleCount:1`. A 2026-07-07 DeepSeek batch (0/5) and a Google run all failed this way — model-**independent** (the variable was the fixture, not the model).

The fix reuses the existing task.51 `formatGeneratedArtifacts` seam:

1. **Pre-judge format pass** — the seam now runs immediately before the LLM judge (after the Format Gate's own report appends), so the judge assesses an already-formatted tree. This is the true realization of "before the QA judge" and the mirror of the task.81 finalise-time fix; the plan's suggested `~643` spot would have been re-dirtied by the Format Gate.
2. **Non-terminal format-only CONCERNS** — a new pure classifier (`isGeneratedArtifactFormatConcern`) + a bounded Step 5b guard: a residual CONCERNS about *generated-artifact* formatting re-evaluates instead of terminating; strictly scoped via `isGeneratedArtifact` so consumer-source format failures stay terminal.

## Technical details

- **Files:** `qa-loop-body-step.ts` (pre-judge pass + Step 5b guard), `qa-loop-check.ts` (new helper), `qa-loop-check.spec.ts` (+10 cases), `qa-loop-body-step.harness.ts` (Scenario G). Reused unchanged: `format-artifacts.ts`.
- **No schema/contract/CLI change**; already-clean runs are byte-identical (no-op pass).

## Testing & QA

- `npm test` **1535 / 0**; `npm run harness` **61 / 0**; `tsc --noEmit` clean; biome lint clean.
- QA: 2 cycles — cycle 1 CONCERNS (adversarial code review found a `FILENAME_TOKEN` scope hole that could mask a co-named consumer-source format failure), fixed in qa-fix cycle 1 (broadened the token + 2 regression specs), cycle 2 **PASS** (quality 100).

## Deferred (documented, not a gap)

- Live real-token `dogfood:cycle --kind task` under DeepSeek + Google (baseline 0/5 → target ≥5/6) — manual verification, not part of CI or the hands-free pipeline. Deterministic reproduce→fix is fully covered by the harness + spec.

## Impact

Removes a self-inflicted, deterministic non-acceptance on the canonical dogfood fixture, restoring develop-task acceptance reliability toward develop-story parity and unblocking task.78 SC2's multi-LLM benchmark from measuring a known-bad config.

## Artifacts

- Task: `task.83.format-artifacts-before-qa-judge.md` · Plan: `task.83.plan.*.md` · Review: `task.83.review.1.*.md`
- QA: `task.83.qa.{1,2}.*.md` + `task.83.gate.{1,2}.*.yml` · DoD: `task.83.dod.1.*.md`
- Implementation report: `task.83.implementation.1.*.md`
