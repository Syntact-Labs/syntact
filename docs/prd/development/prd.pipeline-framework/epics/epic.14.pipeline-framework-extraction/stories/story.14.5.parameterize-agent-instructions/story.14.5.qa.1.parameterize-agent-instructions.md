# QA Report: Story 14.5 — Parameterize agent instructions (shared templates + descriptor fragments)

**Epic**: Epic 14 — Pipeline Framework Extraction
**Story**: 14.5 — Parameterize agent instructions
**QA Engineer**: QA Story Agent (develop-story pipeline)
**Testing Completed**: 2026-06-15
**Status**: PASS

---

## Executive Summary

Behaviour-preserving refactor that factors the six develop-story pipeline agents' inline `instructions`
strings into shared role templates (`pipeline/agents/instruction-templates.ts`) + descriptor-supplied
fragments (`pipelines/develop-story/story-agent-fragments.ts`), re-pointing each agent's `instructions`
field at the assembled string. The headline risk for this story — silent prose drift, since no agent
`*.spec.ts` existed before — is fully mitigated: every assembled instruction string is **character-identical**
to its captured pre-extraction baseline, proven by the new `instruction-templates.spec.ts`. All gate-critical
checks pass. **Gate: PASS (100/100).**

## Review Methodology

- Adaptive strategy: **direct tools** (rule 1 — story documents >500 tests; 675 across 58 spec files).
- Traceability: caller-supplied matrix consumed (`.summaries/qa-traceability-matrix.md`, 9 ACs + 6 tasks).
- Independent re-verification run at the committed PR head.

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status  | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 | ✅ PASS | Verified | Six role builders + shared sub-fragments + `section()` helper exist in `pipeline/agents/instruction-templates.ts`; story fragments in `story-agent-fragments.ts` sourced from `storyDescriptor`. |
| AC2 | ✅ PASS | Verified | Each `*-agent.ts` `instructions` is the assembled string; `model`/`tools`/`outputSchema` unchanged. Six `*-output.spec.ts` pass unedited → identical structured outputs. |
| AC3 | ✅ PASS | Verified | `git diff` shows no `*-output.ts` / `clarification.ts` change; `qaGateSchema` untouched. |
| IV1 | ✅ PASS | Verified | 57 pre-existing spec files + 12 harnesses pass, **assertions unedited** (1 spec added). 675 tests total. |
| IV2 | ✅ PASS | Verified | `isWritableStorySection` / tool guards / workspace path guard unchanged. |
| IV3 | ✅ PASS | Verified | Assembled strings character-identical to baselines (`instruction-templates.spec.ts`) → no token/latency drift. |

## Verification Commands Executed

```
npm test                          → 675 tests / 58 spec files, 0 fail
./node_modules/.bin/tsc --noEmit  → clean
instruction-templates.spec.ts     → 8 tests pass (6 byte-equiv + label re-flavour + section() guard)
12 *.harness.ts                   → all green
git diff …output.ts/tools/        → none (AC3/IV2 frozen)
layering grep (pipeline/agents/)  → no import from pipelines/ (module; spec import is intended)
```

## NFR Compliance Assessment

- **Security** ✅ PASS — no security surface; prose-only re-sourcing; no tracker/commit tool added (ADR 0001 inv 2); `commitAgent` stays tool-less; no secrets.
- **Performance** ✅ PASS — byte-identical instructions → no token/latency change (IV3); builders are one-time pure concatenation.
- **Reliability** ✅ PASS — no runtime/lifecycle change; `section()` fails loudly on an off-surface label (build/test-time drift catch).
- **Maintainability** ✅ PASS (improved) — single-source `writableSections` const; six hand-authored blobs replaced by role-generic templates; new byte-equivalence spec guards the one surface no prior test covered.

## Issues Found

None — no HIGH/MEDIUM/LOW issues. No bug reports created.

## Requirements Traceability

All 3 ACs + 3 IVs map to verifying tests/checks (see `.summaries/qa-traceability-matrix.md`). Coverage: 9/9
mapped, 0 gaps. The byte-equivalence proof (`instruction-templates.spec.ts`) closes the one historically
untested surface (agent instruction prose).

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs + IVs verified; full suite + harnesses + tsc green with assertions unedited; output
schemas and enforcement path frozen; behaviour provably preserved via character-identical instruction
assembly.

### Deployment Recommendation: APPROVED

**Conditions**: None.

### Next Steps

1. Proceed to finalise (DoD verification) and accept.

---

**Gate File**: [story.14.5.gate.1.parameterize-agent-instructions.yml](./story.14.5.gate.1.parameterize-agent-instructions.yml) (co-located)
