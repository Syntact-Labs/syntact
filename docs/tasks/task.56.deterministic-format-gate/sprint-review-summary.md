# Sprint Review Summary — Task 56: Deterministic Format Gate

**Status:** ✅ Accepted (2026-06-29) · **PR:** #294 → develop · **Issue:** #293 · **QA Gate:** PASS (95/100)

## Summary

Added a deterministic, self-healing **Format Gate** to the develop pipeline's QA loop — a structural twin
of the Lint Gate (task.34). It runs the target repo's own `format:check`; on failure it runs the repo's
`format`/`format:write`, re-checks once, and on success commits the formatting diff into the cycle
(HEALED). A whole class of formatting-only failures is now resolved deterministically (zero LLM tokens)
instead of looping the QA cycle on an unfixable LLM-judge CONCERNS.

## Key Features Delivered

- **`runFormatGate`** (PASS / HEALED / FAIL / SKIP) with a single bounded write+re-check self-heal.
- **`stageFormatHeal`** — commits the source format diff while excluding the work-item dir **and** the
  vendored `.agents`/`.claude` trees (Risk #1 / task.39-42 leak backstop).
- **`failOnFormat`** opt-in (`dod-json`) + `resolveFormatPolicy`, mirroring `failOnLint`.
- Self-healing commit is wrapped — a transient push failure degrades to advisory, never aborts a green cycle.
- `qaFix` instruction hardening: run the repo formatter for format issues + output honesty.

## Technical Details

- **Files**: new `gates/format-gate.ts` (+ spec); modified `workspace/format-artifacts.ts` (export
  `detectFormatter`), `state/work-item-dod.ts`, `tools/commit.ts` (+ spec), `loops/qa-loop-body-step.ts`,
  `agents/instruction-templates.ts` + `instruction-baselines.ts`.
- `format-gate.ts` is `@mastra/core`-free; all execution flows through the NFR9 sandbox seam.

## Testing & QA

- 117 co-located unit specs pass; `tsc --noEmit` clean; Biome lint + format clean.
- 2 QA cycles: cycle 1 CONCERNS (1 medium + 2 low from adversarial diff review) → qa-fix `5b11e10` →
  cycle 2 PASS (95/100).

## Impact / Known Limitations

- Unblocks the task.53 / #288 "prettier --check . green" dogfood end-to-end proof (performed after merge).
- Biome bare-`format .` check fallback (biome-without-script repos only) is non-regressive and documented;
  script-first resolution is authoritative.

## Demo Notes

A formatting-only `format:check` failure in a consumer repo is now auto-fixed by the gate and committed
into the QA cycle, so `format:check` is green at the PR and the QA gate reaches PASS.
