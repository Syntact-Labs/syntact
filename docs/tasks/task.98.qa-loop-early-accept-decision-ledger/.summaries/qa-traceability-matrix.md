# QA Traceability Matrix

**Task**: task.98.qa-loop-early-accept-decision-ledger.md
**Generated**: 2026-07-10

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: PASS + all-low `top_issues` exits accepted, residuals recorded advisory (gate persisted, cycle log annotated `early-accept`) | `qa-loop-check.spec.ts`, `qa-loop-body-step.harness.ts` | `qa-loop-check.ts` (`isQaGateEarlyAccept`), `qa-loop-body-step.ts` (Step 5a, `appendQaCycleLog` `'early-accept'`) | full | — |
| SC2: PASS with any medium/high issue still routes to qa-fix (no change) | `qa-loop-check.spec.ts`, `qa-loop-body-step.harness.ts` | `qa-loop-check.ts`, `qa-loop-body-step.ts` | full | — |
| SC3: Blocking CR findings + deterministic-gate failures unaffected (FAIL driven before early-accept check) | `qa-loop-body-step.harness.ts` (CR-blocking interplay), `qa-loop-check.spec.ts` (gate.4 replay) | `qa-loop-body-step.ts` (CR blocking before Step 5a) | full | — |
| SC4: `qa_early_accept: false` frontmatter restores strict zero-issue exit | `work-item-dod.spec.ts` (policy matrix + frontmatter reader), `qa-loop-body-step.harness.ts` (escape hatch) | `work-item-dod.ts` (`resolveQaEarlyAcceptPolicy`, `readQaEarlyAcceptFrontmatter`), `qa-loop-body-step.ts` | full | — |
| SC5: On cycle ≥ 2 judge prompt contains rendered decision ledger + anti-relitigation instruction | `qa-decision-ledger.spec.ts` (render), `qa-loop-body-step.harness.ts` (ledger accumulate/render) | `qa-decision-ledger.ts` (`renderDecisionLedger`), `qa-loop-body-step.ts` (preamble render, shared body) | full | — |
| SC6: Ledger survives qa-gate/qa-fix suspend → resume (persisted in pipeline state) | `pipeline-state.spec.ts` (round-trip / resume-compat) | `pipeline-state.ts` (`qaDecisionLedger` optional field) | full | — |
| SC7: Fixture replay — trigger-run cycle-1 gate exits at cycle 1 under the new predicate | `qa-loop-check.spec.ts` (gate.1 replay → true), `qa-loop-body-step.harness.ts` (gate.1 early-accepts) | `qa-loop-check.ts` | full | — |
| SC8: Ledger preamble growth bounded (hard char cap per entry; O(cycles), ≤ ~2KB) | `qa-decision-ledger.spec.ts` (bounds/truncation) | `qa-decision-ledger.ts` (LEDGER_*_MAX + `.slice()` truncation) | full | — |
| SC9: `qa-loop-check.ts` stays zero-import / strip-types-safe; predicate side-effect-free | `qa-loop-check.spec.ts` (strip-types runner) | `qa-loop-check.ts` (0 imports) | full | — |
| SC10: Typecheck, lint, full test suite pass (modulo 2 documented pre-existing develop reds) | — | CI / build | none | Not statically grep-verifiable; Dev Agent Record asserts green (1665 pass; typecheck 0 non-preexisting; lint/format clean). Requires live CI |
| SC11: Test coverage maintained on the loops module | `qa-loop-check.spec.ts`, `qa-decision-ledger.spec.ts`, `qa-loop-body-step.harness.ts` | `src/mastra/pipeline/loops/` | full | — |
| SC12: Task registry row for task.98 added; "Next Available Task Number" = 99 | — | `docs/tasks/task-registry.md` | integration | Doc-only — verified by read |
| SC13: Older persisted state without `qaDecisionLedger` parses unchanged (resume-compatible) | `pipeline-state.spec.ts` (optional-field parse / resume-compat) | `pipeline-state.ts` (additive optional) | full | — |
| SC14: QA-loop exit-rule documentation updated | — | `docs/architecture/concepts/agent-loops.md` (early-accept / Step 5a taxonomy) | integration | Doc-only — verified by grep |

Coverage: 11 full, 2 integration (doc-only SC12/SC14), 1 none (SC10 — CI-gated). 1 uncertainty flag (SC10).
