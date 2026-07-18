# Sprint Review Summary — Story 7.4

**Story:** QA-cycle counter + plan-freshness tools
**Epic:** Epic 7 — Deterministic Tool Layer
**Status:** ✅ Accepted (2026-06-08)
**PR:** [#71](https://github.com/Gamaroff/syntact/pull/71) → `feature/epic.7.deterministic-tool-layer`
**GitHub Issue:** [#66](https://github.com/Gamaroff/syntact/issues/66)

## Summary

Delivered two read-only, side-effect-free deterministic tools that let the bounded QA loop and the develop-stage gate read real artifact state from the per-run clone instead of re-deriving it:

- **`qaCycleCount`** — reconstructs the QA loop iteration index (`cycleCount` = max `{num}` across `.qa.{num}.md` / `.gate.{num}.yml` CR6 artifacts) plus per-type latest/count signals.
- **`comparePlanFreshness`** — compares a co-located plan's mtime against the story's (plan older ⇒ stale, FR6); reports `isStale` only, with no retry/loop (R3-22 belongs to Epic 10).

Both ship as `createTool` wrappers (`count-qa-cycles`, `check-plan-freshness`) rooted via `repoRoot(requestContext)` (FR21), following the Epic 7 module + wrapper + spec split from 7.1/7.2/7.3.

## Acceptance Criteria Met

All 6 ACs and IV1–IV3 verified — see the QA report and DoD summary.

## Key Features

- Relative-import-free cores with injectable `DirReader` / `StatReader` → fully hermetic `node:test` specs (no temp dirs/clock).
- Local CR6 matchers (qa→md, gate→yml) exclude mistyped artifacts; `cycleCount` is the max `{num}` so partial final cycles count.
- Missing dir ⇒ `cycleCount 0`; missing plan ⇒ not stale; missing story ⇒ clear `ToolError`.

## Files Modified

Created (6) under `src/mastra/tools/develop-story/`:
`qa-cycle.ts`, `qa-cycle.spec.ts`, `qa-cycle-tool.ts`, `plan-freshness.ts`, `plan-freshness.spec.ts`, `plan-freshness-tool.ts`. No change to `src/mastra/index.ts` (wiring deferred to Epic 10).

## Testing & QA

- 9 new co-located `node:test` cases; full suite **94/94 green**.
- `tsc --noEmit` exit 0; `src/mastra/index.ts` unchanged (IV3).
- QA Gate: **PASS** (100/100), 0 issues, NFRs all PASS.

## Known Limitations / Future Work

- Tools are importable-only and un-wired; the Epic 10 control-flow layer consumes their outputs (bounded QA loop + plan-freshness gate).

## Impact

Provides the deterministic QA-cycle and plan-freshness signals the develop-story spine needs to gate on real state — a building block for Epic 10's bounded-loop and develop-stage gates.
