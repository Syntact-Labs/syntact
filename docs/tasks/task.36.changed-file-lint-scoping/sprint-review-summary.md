# Sprint Review Summary — Task 36: Changed-file Lint Scoping

**Status:** ✅ ACCEPTED
**Accepted:** 2026-06-25
**PR:** [#247](https://github.com/Gamaroff/syntact/pull/247) → `develop`
**Issue:** [#245](https://github.com/Gamaroff/syntact/issues/245)
**QA Gate:** PASS (100/100)

---

## Summary

Extended the task.34 Lint Gate so it can judge **only the lint violations the current change introduced**, making `failOnLint:true` safe on repos that carry pre-existing lint debt. The pipeline computes the change's file set (`git diff --name-only <base>...HEAD`) and substitutes it into the repo's own lint command via a generic `{{changed}}` token. No product/tool strings enter `pipeline/` — tool knowledge stays in the repo's `lintCommandOverride` (ADR 0004).

## Success Criteria Met

- ✅ `{{changed}}` override + `failOnLint:true` → violation in a changed file blocks (synthesized QaGate → qaFixAgent).
- ✅ Violation only in an unchanged file (pre-existing debt) does not block.
- ✅ Empty changeset → SKIP; diff error / unresolvable base → unscoped + advisory (task.34 byte-equivalent).
- ✅ Changed set over the 200-file cap → unscoped + advisory (Risk #2 mitigation).
- ✅ Strip-types-safe helpers; diff via the injected runner (NFR9); no product/tool strings in `pipeline/`.

## Key Features Implemented

- New pure helper module `gates/lint-scope.ts` (`changedLintFiles`, `substituteChangedToken`, `hasChangedToken`, `stripChangedToken`, `CHANGED_TOKEN`, `DEFAULT_CHANGED_FILE_CAP`).
- Step 2e wiring in `loops/qa-loop-body-step.ts`: token guard → base-relative diff → substitute → scoped/SKIP/safe-degrade routing (degrade forces advisory).
- DoD seam documentation (`state/work-item-dod.ts`) for the per-repo opt-in.

## Files Modified

| File | Change |
|------|--------|
| `src/mastra/pipeline/gates/lint-scope.ts` | New — pure scope helpers |
| `src/mastra/pipeline/gates/lint-scope.spec.ts` | New — 20 unit tests |
| `src/mastra/pipeline/loops/qa-loop-body-step.ts` | Step 2e changed-file scoping + safe-degrade |
| `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` | Scenario E1–E6 |
| `src/mastra/pipeline/state/work-item-dod.ts` | DoD seam docs |

## Testing & QA

- Unit: 20 tests (`lint-scope.spec.ts`). Integration: harness E1–E6. Full suite: 1088 pass / 0 fail. Typecheck + lint clean.
- QA gate PASS 100/100; all NFRs PASS; 0 issues.

## Demo Notes

A repo opts into blocking-on-changed by authoring a scoped override and turning on `failOnLint`:

```json
{ "deterministicConstraints": { "lintCommandOverride": ["npm","run","lint","{{changed}}"], "failOnLint": true } }
```

## Impact

Unblocks the headline benefit of the Lint Gate (auto-fix lint before the PR) for real-world repos with lint debt, without forcing a clean-slate prerequisite. Fully additive — repos that do nothing keep task.34's whole-repo/advisory behaviour byte-for-byte.

## Known Limitations / Future Work

- Blocking-on-changed stays per-repo opt-in until validated against a real repo with debt (global default unchanged: `failOnLint:false`).
- Optional `lintFileGlobs?` DoD field (Risk #3) deferred — relevant only if mixed file types in the changed set prove problematic for a JS linter.
- Output-filtering of whole-repo lint explicitly rejected for v1 (brittle across linter output formats).
