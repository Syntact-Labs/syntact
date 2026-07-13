# Sprint Review Summary — Task 98

**Task:** QA-loop convergence: early-accept hysteresis + cross-cycle decision ledger
**Status:** ✅ Accepted (2026-07-10)
**PR:** [#393](https://github.com/Gamaroff/syntact/pull/393) → develop
**Issue:** [#392](https://github.com/Gamaroff/syntact/issues/392)
**QA Gate:** PASS (100/100)

## Summary

Fixed the QA-loop relitigation ping-pong that, in dogfood 2026-07-10 run3, ran 5 oscillating cycles
(PASS→CONCERNS→PASS→FAIL→PASS) burning ~1.54M tokens after cycle 1 had already returned a score-100 PASS.
Two additive changes to the **shared** QA loop → both develop-story and develop-task benefit.

## Key features delivered

1. **Early-accept hysteresis (Step 5a).** A PASS gate whose residual `top_issues` are all `severity: low`
   now exits the loop as accepted (residuals advisory) instead of forcing qa-fix cycles. Pure predicate
   `isQaGateEarlyAccept`; runs after CR-blocking and the zero-issue exit so genuine regressions still gate.
2. **Cross-cycle decision ledger.** Per-cycle verdicts + issues + fix disposition persisted in state and
   rendered into the cycle-≥2 judge preamble with an anti-relitigation instruction — changing the judge's
   input contract (which pinned `temperature: 0` alone could not).
3. **Escape hatch.** `qa_early_accept: false` (frontmatter / dod-json) restores strict zero-issue exit —
   full `code_review_blocking` mirror.

## Technical details / files

- New: `qa-decision-ledger.ts` (+spec) — pure, zero-import ledger helpers.
- Modified: `qa-loop-check.ts` (+spec), `qa-loop-body-step.ts` (+harness), `work-item-dod.ts` (+spec),
  `pipeline-state.ts` (+spec), 3 input schemas, `parse-repo-url-step.ts`.
- Docs: QA-loop exit taxonomy in `agent-loops.md`.

## Testing & QA

- Full suite **1665 pass / 0 fail**; loops harness 20 pass; typecheck 0 non-pre-existing errors;
  lint/format clean; `sync-registry --check` in sync.
- Adversarial Step 3b diff code review: 0 correctness bugs.
- QA: single clean first-cycle PASS (100/100), all NFRs PASS.

## Impact

Runs shaped like the trigger exit at cycle 1 (~60% story-path token saving); relitigation ping-pong is
structurally prevented; false-non-acceptance risk at the cap is reduced. No QA weakening — blocking CR +
deterministic-gate FAILs are preserved before the early-accept check.

## Known limitations / future work

- Post-merge advisory (not a gate): one live `dogfood:cycle --kind story --keep-branches` capture to
  record qaCycles/tokens vs the {1,2,4,5,6} trend band.
- Documented forward-fix: tighten the predicate to non-dev-owned lows if evidence warrants.
- agent-skills repo QA-loop doc parity (cross-repo follow-up).
