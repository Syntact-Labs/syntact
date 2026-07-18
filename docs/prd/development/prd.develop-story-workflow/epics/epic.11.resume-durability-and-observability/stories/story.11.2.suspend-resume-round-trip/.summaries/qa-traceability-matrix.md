# QA Traceability Matrix

**Story**: story.11.2.suspend-resume-round-trip.md
**Generated**: 2026-06-10

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: resume from correct stage with state intact (FR12) | `resume-readiness.spec.ts` (validateResumeSnapshot × 5) | `resume-run.ts` (lines 99–145: resumeDevelopStoryRun entrypoint + state validation) | full | — |
| AC2: cold-process re-materialize before resume (FR12a) | `re-materialize.spec.ts` (cold re-clone path) + `resume-readiness.spec.ts` (validateColdReclone × 4) | `resume-run.ts` (lines 124–142: cold branch, reMaterialize composition) + `resume-readiness.ts` (lines 50–63: validateColdReclone predicate) | full | — |
| AC3: warm resume continues in <2s (NFR3) | `resume-run.harness.ts` (measured 341.2ms wall-clock) | `resume-run.ts` (lines 117–122: warm branch, isWorkingTreeReady + re-attach no-op) | full | — |
| IV1: kill-and-resume in fresh process, state + tree intact | `resume-run.harness.ts` (Tasks 4/5: execLog, state durability check) | `resume-run.ts` (lines 99–145) + `resume-readiness.ts` (lines 32–43: validateResumeSnapshot) | partial | Live cold-process re-clone (delete tree, fresh process) is manual QA step; unit-tested via `re-materialize.spec.ts` + predicate validation |
| IV2: warm resume completes in <2s | `resume-run.harness.ts` (Task 5: performance.now() timing, 341.2ms) | `resume-run.ts` (lines 117–122: warm path, createRunSandbox re-attach) + `re-materialize.ts` (lines 70–93: isWorkingTreeReady short-circuit) | full | — |
| IV3: existing workflows unaffected (weatherAgent + scorers + composition) | — (no regression suite for legacy agents) | `develop-story-workflow.ts` (spine unchanged; additive only, no edits to lines 47/80/82) | integration | No new agent/scorer edits; `mastra build` confirms composition loads; weatherAgent answer verified manually |
| IV4: tsc --noEmit clean | — (type-check gate, not a testable module) | `resume-run.ts` (type-verified structural interface ResumableRun/ResumableWorkflow) + `resume-readiness.ts` (zod-free, strip-types safe) | unit | — |

## Notes

- **AC1/AC2/AC3** map to the three acceptance criteria from the story frontmatter (lines 44–47).
- **IV1–IV4** are integration verification items from the epic, explicitly listed in the story (lines 49–54).
- **Spec coverage**: 12 unit tests in `resume-readiness.spec.ts` (validateResumeSnapshot + validateColdReclone variants) + harness proof-of-concept in `resume-run.harness.ts`.
- **Source files**: `resume-run.ts` (166 lines, entrypoint with warm/cold branches) + `resume-readiness.ts` (64 lines, pure predicates) + `resume-run.harness.ts` (throwaway verification harness, not part of the spine).
- **Reused Epic 6 primitives** (`isWorkingTreeReady`, `reMaterialize`, `createRunSandbox`, `resolveGitAuth`, `resolveSecret`, `cloneRepo`) are co-located in `re-materialize.ts`, `sandbox.ts`, `provision.ts`, and verified by their own `*.spec.ts` suites.
- **Cold-process manual step** (IV1/FR12a): delete the per-run tree, kill the process, resume in a fresh process → tree re-clones from origin. This path is unit-tested via `re-materialize.spec.ts` (cold fixture) and `validateColdReclone`, but the live round-trip requires a real remote and a second process, so it is documented as a manual QA step (story Manual Testing Steps section).
