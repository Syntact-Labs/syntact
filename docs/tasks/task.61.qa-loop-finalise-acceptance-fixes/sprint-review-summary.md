# Sprint Review Summary — Task 61

**Task**: Autonomous acceptance fixes (QA-loop escape + finalise gate discovery + agent doc-completion)
**Status**: ✅ Accepted — 2026-07-01
**PR**: [#308](https://github.com/Gamaroff/syntact/pull/308) → develop
**Issue**: [#307](https://github.com/Gamaroff/syntact/issues/307)
**QA Gate**: PASS (95/100, gate.2) after 1 qa-fix cycle

---

## Summary

Closed the four defects (F1/F2/F3/F6) surfaced by the 2026-06-30 PM dogfood run that prevented a **correct** `syntact-dogfood task.1` develop-task run from reaching a clean, legible autonomous terminal. A clean task now either reaches `accepted` or stops at a **named, legible** non-accept terminal — never a silent `success` masking a dead-ended CONCERNS.

## Key Changes

| Fix | What | Files |
|-----|------|-------|
| **F1** | No-op qa-fix on a CONCERNS now terminates as the legible `concerns-unfixable` (gated strictly on CONCERNS; FAIL/other stay `halt` → `non-acceptance`). | `qa-loop-body-step.ts` |
| **F2** | `computeAcDimension` (the authoritative kind-aware ac checker) now tolerates the **numbered** section headings the create-task template emits (`## 9. Success Criteria`), which the un-numbered anchor never matched. | `finalise-ac.ts` |
| **F3** | Cycle-artifact discovery (`qaCycleTool`/`cycleRegex`) is work-item-kind aware, so finalise's advisory `nfr` finds `task.{id}.gate.{num}.qa-task.yml`. `loadFinaliseGate` left untouched (already agnostic). | `qa-cycle.ts`, `qa-cycle-tool.ts`, `instruction-baselines.ts`, `instruction-templates.ts` |
| **F6** | The dogfood proof script reconciles `terminalReason` + workflow `status` (mirrors `run-outcome.ts`), exiting non-zero on a non-accepted run. | `scripts/dogfood-task1-run.sh` |

## Testing & QA

- `npm run typecheck`: pass · `npm run lint`: pass (pre-existing warnings only)
- Unit specs: 23 targeted (kind-aware discovery + numbered-heading + instruction byte-equivalence/flavour)
- Fullspine harness: 16/16 (both F1 branches: CONCERNS→`concerns-unfixable`, FAIL→`non-acceptance`)
- QA: cycle 1 CONCERNS (3 F6 script bugs found by adversarial diff review) → qa-fix → cycle 2 PASS (independently re-reviewed vs `run-outcome.ts`)

## Security & Compliance

- Security: PASS — no token leakage (comment/alias only), no command injection, F2/F3 regexes linear (no ReDoS).
- Compliance: N/A — internal pipeline tooling; no public-API / UI / data surface; repo has no CHANGELOG convention.

## Known Limitations / Follow-ups

- **Live re-validation (post-merge)**: run `scripts/dogfood-task1-run.sh poll` against `syntact-dogfood task.1`; expect `accepted` (ac/nfr confirmed) or a legible `concerns-unfixable`. Record as `task.39.review.6`.
- **F4** (finalise advisory agent intermittently lacks `readFileTool`) and **F5** (QA judge non-determinism) remain out-of-scope follow-ups (documented in the task doc).

## Impact

Unblocks autonomous acceptance of a clean task (prior Go/No-Go was NO-GO); every non-accept terminal is now legible.
