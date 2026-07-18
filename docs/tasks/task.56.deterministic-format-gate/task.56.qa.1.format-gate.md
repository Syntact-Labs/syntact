# QA Report: Task 56 — Deterministic Format Gate

**Task**: [task.56.deterministic-format-gate.md](./task.56.deterministic-format-gate.md)
**Gate File**: [task.56.gate.1.format-gate.yml](./task.56.gate.1.format-gate.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, lite mode)
**Review Date**: 2026-06-29
**Gate Status**: CONCERNS

---

## Executive Summary

All four implementation phases are complete and verified against the committed diff; `tsc --noEmit` is
clean, Biome lint + format are clean, and 115 co-located unit specs pass. The adversarial diff code
review (Step 3b) found one **medium** scope-leak defect against the task's own Risk #1 mitigation
(`stageFormatHeal` does not exclude the vendored `.agents`/`.claude` trees) plus two low/efficiency
hardening items. Routed to qa-fix.

**Overall Assessment**: CONCERNS · **Deployment Recommendation**: CONDITIONAL (fix STY-1 before merge)

---

## Review Methodology

Adaptive strategy override: **lite mode — direct tools only**. Step 3b diff code review ran as a single
read-only Explore subagent. Verification: targeted `node --experimental-strip-types --test` over the new
+ touched specs, `tsc --noEmit`, and per-file Biome lint/format.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 1. `gates/format-gate.ts` (runFormatGate, schema, buildGateFromFormatVerdict) | PASS | Verified | Present; @mastra/core-free; spec PASS/SKIP/HEALED/FAIL green |
| 2. `extractFormatCommands` + export `detectFormatter` | CONCERNS | Verified | Correct, but `resolveFormatCommands` probes the detector on the script hot path (MNT-1) |
| 3. QA-loop Step 2f wiring + `stageFormatHeal` + `failOnFormat`/`resolveFormatPolicy` | CONCERNS | Verified | Wired correctly; **STY-1** vendored exclude missing; **STY-2** un-wrapped HEALED commit |
| 4. `qaFix` hardening + baseline | PASS | Verified | Instruction edits + golden baseline regenerated; spec green |

**Overall Phase Completion**: 4/4 implemented (2 with concerns).

## Success Criteria

Functional: `runFormatGate` PASS/HEALED/FAIL/SKIP verified via injected fake runner ✅; HEALED commits
the source diff excluding the work-item dir ✅ (STY-1: must also exclude vendored trees); no Static/Test/
Lint behaviour change, SKIP when no script ✅. Performance: bounded gate, zero LLM tokens ✅ (MNT-1 hot-path
probe). Code quality: `@mastra/core`-free ✅; tsc + Biome clean ✅; co-located specs ✅.

## Breaking Changes

None — additive. The only changed export is `detectFormatter` (promoted internal→exported). Verified via
`git diff origin/develop...HEAD`.

## NFR Assessment

- **Security — PASS**: no secrets; repo's own formatter via the NFR9 sandbox seam; no host child_process.
- **Performance — CONCERNS**: bounded + zero-token, but per-cycle detector probing on the script path (MNT-1).
- **Reliability — PASS**: single write+re-check (no loop); residual FAIL → advisory; empty-stage guarded.
- **Maintainability — CONCERNS**: STY-1 scope-leak gap vs the documented Risk #1 mitigation.

## Code Review (Step 3b — advisory + opt-in routed)

**Correctness bugs (3):**
- [medium/medium] `tools/commit.ts` (stageFormatHeal) — missing vendored `.agents`/`.claude` excludes → STY-1.
- [low/medium] `gates/format-gate.ts` — biome bare `format .` check may exit 0 on unformatted input (biome-without-script repos only; non-regressive, advisory — documented in code).
- [low/low] `loops/qa-loop-body-step.ts` — HEALED commitAndPush not wrapped → STY-2.

**Cleanups (3):**
- `gates/format-gate.ts` — `resolveFormatCommands` eager detectFormatter on the script hot path → MNT-1.
- `loops/qa-loop-body-step.ts` — `gitCredential` read twice per cycle (negligible; accepted).
- `loops/qa-loop-body-step.ts` — HEALED report line claims "committed" even when `fmtStaged` was false → MNT-1.

## Test Artifacts

- Specs (115 pass): `gates/format-gate.spec.ts`, `tools/commit.spec.ts`, `state/work-item-dod.spec.ts`,
  `agents/instruction-templates.spec.ts`. `tsc --noEmit` clean. Biome lint + format clean.

## Final Assessment

**Gate Status**: CONCERNS · **Quality Score**: 80/100 · **Deployment**: CONDITIONAL.
**Next Steps**: qa-fix addresses STY-1 (must-fix), STY-2, MNT-1; biome-fallback (low) and credential
double-read (negligible) accepted as advisory.
