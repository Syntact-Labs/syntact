# Sprint Review Summary — Task 94

**Task:** Restore develop-task finalise NFR gate-load parity
**Status:** ✅ Accepted (2026-07-09)
**PR:** [#384](https://github.com/Gamaroff/syntact/pull/384) → `develop`
**Issue:** [#383](https://github.com/Gamaroff/syntact/issues/383)
**QA Gate:** PASS (100/100)

## Summary

Closed the observability gap and restored story/task NFR parity behind the 2026-07-09 dogfood divergence, where the develop-task finalise reported `nfr:NEEDS_MANUAL_REVIEW` while the same cycle's story finalise reported `nfr:PASS`. Task-path sibling of task.92.

## Key outcomes

- **Observability (SC1):** finalise now distinguishes the four NFR-absent states in logs — file-absent, `readFileSync`-race (logged, not swallowed), gate-loaded-but-`nfr_validation`-absent, and verdict-only fallback — so the next occurrence is diagnosable from committed logs without a re-run.
- **Empirical correction (SC2):** an 11-payload round-trip classifier **disproved** the task's own root-cause hypothesis (a raw newline desyncing the parser). The parser was already newline-tolerant; the only reproduced defect was `esc()` crashing on a nullish `notes`, and the live divergence traces to a runtime branch-(1) null gate-load (dir-mismatch structurally ruled out).
- **Robustness (SC3):** `esc()` is now nullish-safe and escapes control chars into valid single-line YAML, with an exact-inverse single-pass decode in `unquoteYaml` — round-trip stays byte-exact.
- **Parity (SC4):** 6 new regression tests (task-named gate ⇒ `nfr:PASS`, task/story parity, raw-newline / control-char / literal-`\n` / nullish-notes guards). Proven **live**: the task's own gate round-trips to `nfr:PASS` through the real parser chain.

## Files changed

- `src/mastra/pipeline/steps/finalise-deterministic.ts` — `unquoteYaml` single-pass decode; `loadFinaliseGate` observability; CR-1 cleanup.
- `src/mastra/agents/shared/qa-gate-output.ts` — `esc()` nullish-safe + control-char escaping.
- `src/mastra/pipeline/steps/finalise-step.ts` — branch-3 + verdict-only-fallback warns.
- `src/mastra/pipeline/steps/finalise-deterministic.spec.ts` — 6 new tests.

## Testing & QA

- `npm test`: 1591/1591 pass (0 fail); harness 61/61; `tsc --noEmit` 0 errors; `biome lint`/`format` clean.
- QA cycle 1: PASS (100/100), lite mode; Step 3b code review: 0 bugs, 1 advisory cleanup (applied).

## Known limitations / future work

- A full `--kind all` dogfood cycle would confirm both story and task paths end-to-end; the task-path assessment is already proven live here. NFR remains advisory-only (acceptance stays gate-authoritative).
