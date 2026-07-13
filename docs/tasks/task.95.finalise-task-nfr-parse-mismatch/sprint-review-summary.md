# Sprint Review Summary — Task 95

**Task:** Fix develop-TASK finalise NFR branch-3 parse mismatch
**Status:** ✅ Accepted (2026-07-10)
**PR:** #386 → develop
**Issue:** #385

## Summary

Fixed the recurring develop-task finalise **branch-3** divergence (`NFR unassessed — gate loaded but
nfr_validation absent (parse mismatch)`). Root cause was pinned from the **actual committed dogfood gate
bytes**: a YAML pretty-printer reflowed `serializeGateYaml`'s single-line `nfr_validation` block into
multi-line form (statuses all clean `PASS`), which the strict single-physical-line `NFR_DOMAIN_RE` could
not parse — dropping the whole block. This **refuted** the task's leading candidate-A (off-enum status)
hypothesis; the task/story asymmetry is **environmental** (the `--kind task` dogfood scenario installs a
formatter; the story one does not).

## Key Changes

- **`parseNfrValidation` hardened** with a `parseNfrValidationTolerant` fallback (single-pass precomputed
  marker scan) that reads the multi-line / re-quoted reformatted block. The strict single-line matcher
  keeps precedence per domain, so serializer-written (story-path) gates are byte-unchanged.
- **`normalizeNfrStatus`** write-side normalization as defence-in-depth for the latent off-enum-leak risk.
- **Skill-doc reconciliation** — 4 parser-unreadable multi-line `nfr_validation:` templates collapsed to
  single-line flow across qa-gate/qa-task/qa-story SKILL.md.

## Verification

- **SC1** ✅ gate captured + root cause pinned (candidate B), offending shape quoted
- **SC2** ✅ parser hardened without weakening the story path
- **SC3** ✅ 8 regression tests (headline parses the real captured shape); 117 gate-spec tests green
- **SC4** ✅ live before/after: `nfr:NEEDS_MANUAL_REVIEW`→`nfr:PASS`, parse-mismatch 1→0
- QA gate PASS (100/100); typecheck + biome clean; 0 correctness bugs in adversarial code review

## Files

- `src/mastra/pipeline/steps/finalise-deterministic.ts` (parser + fallback)
- `src/mastra/agents/shared/qa-gate-output.ts` (`normalizeNfrStatus`)
- `src/mastra/pipeline/steps/finalise-deterministic.spec.ts` (8 new tests)
- `.agents/skills/{qa-gate,qa-task,qa-story}/SKILL.md` (template reconciliation)

## Follow-ups (deferred)

- Land the SKILL.md single-line reconciliation in the canonical `agent-skills` repo (re-vendor safety).
- Optional source-level `qaGateSchema.safeParse` at the unvalidated agent-output boundary (kept out of
  scope per task.95 non-goals).
