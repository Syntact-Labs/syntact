# Sprint Review Summary — Task 92

**Task:** Ensure the story QA gate artifact is persisted and discoverable at finalise (NFR parity)
**Status:** ✅ ACCEPTED — 2026-07-09
**PR:** [#381](https://github.com/Gamaroff/syntact/pull/381) → `develop`
**Issue:** [#375](https://github.com/Gamaroff/syntact/issues/375)
**QA Gate:** PASS (100/100)

---

## Summary

Fixed a develop-story finalise defect: the NFR Definition-of-Done dimension reported
`nfr: NEEDS_MANUAL_REVIEW — no .gate.*.yml found in story directory` while the identical develop-task run
reported `nfr: PASS`. The story/task path parity is restored so finalise now assesses the NFR dimension
deterministically from the QA gate on both paths.

## What Changed

- **`finalise-deterministic.ts`** — new `parseNfrValidation`; `parseGateYaml` now populates
  `QaGate.nfr_validation` (previously only the verdict + waiver were parsed, so it was always `undefined`).
- **`finalise-step.ts`** — overrides `out.dimensions.nfr = checkNfrValidation(gate)` immediately after the
  gate is loaded — parallel to the task.57 `ac` override — removing the flaky LLM agent's self-discovery
  from the NFR value entirely.
- Reused the pre-existing (but never wired-in) `checkNfrValidation` (`finalise-output.ts`).

## Root Cause

Hypothesis **B**: the story gate *is* persisted and *is* bound deterministically by `loadFinaliseGate`
(feeding `gate=PASS`), but (a) `parseGateYaml` never parsed `nfr_validation` and (b) the finalise step
never overrode `out.dimensions.nfr` (unlike `ac`, overridden by task.57). The NFR row therefore came from
the LLM finalise agent's own `qaCycleTool`/`readFileTool` re-discovery, which misses the story-named gate.

## Testing & QA

- Full suite **1578/1578** pass; typecheck / lint / format clean.
- **+7 regression tests**: story-named gate round-trips to `nfr:PASS` (was `NEEDS_MANUAL_REVIEW`);
  verdict-only gate still `NEEDS_MANUAL_REVIEW`; FAIL domain still surfaces as FAIL (no masking).
- Diff code review: 0 correctness bugs; 1 cleanup applied (single `matchAll` pass).
- QA gate PASS (100/100); all four NFR domains PASS.

## Files Modified

- `src/mastra/pipeline/steps/finalise-deterministic.ts`
- `src/mastra/pipeline/steps/finalise-step.ts`
- `src/mastra/pipeline/steps/finalise-deterministic.spec.ts`
- `docs/tasks/task.92.story-qa-gate-finalise-discovery/*` (task doc, QA report, gate, DoD)
- `docs/tasks/task-registry.md`

## Impact

- Story runs get a true NFR assessment at finalise; DoD artifacts are accurate; story/task parity restored.
- Advisory only — acceptance stays gate-authoritative (`acceptByGate`); no acceptance-policy change.

## Known Limitations / Future Work

- Live `dogfood:cycle:story` (or `--kind all`) confirmation of the assessed `nfr` advisory is **deferred
  post-merge** — the fix is fixture-driven and model-independent (proven deterministically), so live
  confirmation is confirmatory-only (same precedent as the task.81 live benchmark).

## Demo Notes

Run the finalise round-trip spec:
`npx tsx --test src/mastra/pipeline/steps/finalise-deterministic.spec.ts` — see the task.92 parity tests
assert a story-named gate yields `nfr:PASS`.
