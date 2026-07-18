# QA Traceability Matrix — task.43 (finalise must accept + emit DoD)

Cycle 1 — generated at QA Step 5 (standard mode).

| # | Success Criterion | Implementation | Tests | Coverage |
|---|---|---|---|---|
| 1 | Status promoted to `accepted` (frontmatter + body), persisted and pushed | `finalise-step.ts` accept path (`applyStoryEdits` promoteTo + re-read `isStatusAccepted`); `finalise-deterministic.ts` `isStatusAccepted` | Unit: `finalise-deterministic.spec.ts` (isStatusAccepted); Integration: fullspine happy path asserts pushed doc `status: accepted` | **FULL** |
| 2 | DoD artifact written in item dir, included in PR | `finalise-step.ts` `writeFileSync(dodBody)`; `finalise-deterministic.ts` `resolveDodArtifact`/`deriveDodSlug`/`buildWorkItemStem` | Unit: `finalise-deterministic.spec.ts` (resolveDodArtifact fresh+reuse, deriveDodSlug, buildWorkItemStem); Integration: fullspine happy path asserts DoD on pushed branch w/ canonical marker | **FULL** |
| 3 | `status=success` implies acceptance; non-acceptance yields distinct terminal reason | `finalise-step.ts` `evaluateAcceptance` + non-acceptance `bail()` with `terminalReason: 'non-acceptance'`; `pipeline-state.ts` enum value | Unit: `finalise-output.spec.ts` (evaluateAcceptance matrix); Integration: fullspine "terminal contract" test (terminalReason=non-acceptance, commit never runs) | **FULL** |
| 4 | task.37 harness updated + green | `develop-task-fullspine.harness.ts` (happy + terminal-contract) | Integration: 11/11 full-spine harness tests pass | **FULL** |
| 5 | Live task.39 dogfood re-run (task.1 accepted + DoD) | DEFERRED (live paid run) | Deterministic harness is the automated equivalent (FULL); live re-run not executed | **NONE (deferred)** |

## Summary
- 5 criteria: 4 FULL, 1 DEFERRED (criterion 5 — live dogfood; automated equivalent is green).
- Only criterion 5 lacks a live-run check; its end-state assertions are covered by the deterministic full-spine harness.
