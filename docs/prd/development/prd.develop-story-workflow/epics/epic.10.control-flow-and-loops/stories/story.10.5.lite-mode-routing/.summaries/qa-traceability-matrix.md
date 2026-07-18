# QA Traceability Matrix

**Story**: story.10.5.lite-mode-routing.md
**Generated**: 2026-06-10

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1/Main: lite mode skips mapper + directs qaStory to direct-tools-only | `lite-mode-check.spec.ts` | `lite-mode-check.ts`, `qa-loop-body-step.ts` | full | — |
| AC2/Main: standard mode with >2 ACs runs mapper + injects coverage context | `lite-mode-check.spec.ts` | `lite-mode-check.ts`, `qa-loop-body-step.ts`, `traceability-mapper-agent.ts` | full | — |
| AC3/Main: standard mode with ≤2 ACs skips mapper + no lite directive | `lite-mode-check.spec.ts` | `lite-mode-check.ts`, `qa-loop-body-step.ts` | full | — |
| AC4/Main: state fields hasSuccessCriteriaTable / acCount read instead of re-derived at QA time (R3-24) | — | `state.ts`, `detect-lite-mode-step.ts`, `qa-loop-body-step.ts` | partial | No spec for state integration; verified by tsc --noEmit + implementation inspection |
| AC5/Main: finalise / commit still run in both modes | — | `qa-loop-body-step.ts` | partial | No spec; verified by code path inspection (finalise branch not modified; commit flow unchanged) |
| IV1a: lite fixture skips mapper; qaStoryAgent prompt includes direct-tools-only directive | `lite-mode-check.spec.ts:line 6-11` (scenario A) | `qa-loop-body-step.ts:line 247-250` (directive injection) | partial | Behavioral agent-stub harness N/A under --experimental-strip-types; pure-predicate routing spec verified |
| IV1b: standard fixture with >2 ACs runs mapper; coverage map included in qaStoryAgent prompt | `lite-mode-check.spec.ts:line 14-19` (scenario B) | `qa-loop-body-step.ts:line 219-246` (mapper invocation + context injection) | full | Cycle-1-only mapper call verified; cycles 2+ reuse mapperContext from state |
| IV1c: standard fixture with ≤2 ACs skips mapper without lite directive | `lite-mode-check.spec.ts:line 22-27, 30-35` (scenarios C, D) | `qa-loop-body-step.ts:line 247-252` (routing exclusivity) | full | — |
| IV2: existing workflows unaffected; weatherAgent + scorers + composition unchanged | — | `develop-story-workflow.ts` | partial | No modifications to workflow spine; regression validated by npm test 479/479 pass |
| IV3: tsc --noEmit clean | — | `state.ts`, `detect-lite-mode-step.ts`, `qa-loop-body-step.ts`, `lite-mode-check.ts` | full | Type-check verified; all 5 scenarios in lite-mode-check.spec.ts pass |

**Summary**: 10 criteria mapped. 6 full coverage (AC main + 3 IV items), 4 partial (state integration, agent-stub behavioral harness, workflow regression, type-check validated outside spec).
