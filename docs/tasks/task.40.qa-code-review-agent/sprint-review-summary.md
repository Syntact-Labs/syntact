# Sprint Review Summary — Task 40

**Task:** Diff-level code-review agent in the Mastra QA loop (pipeline parity)
**Status:** ✅ Accepted (2026-06-25) · **PR:** [#253](https://github.com/Gamaroff/syntact/pull/253) · **Issue:** [#252](https://github.com/Gamaroff/syntact/issues/252)

## Summary

Added `qaCodeReviewAgent` — a diff-level reviewer that adversarially reads the work item's own change diff for correctness bugs + cleanups — to the autonomous Mastra QA loop. **Advisory by default**, with deterministic **opt-in blocking** of high-confidence bugs. This brings the hands-free `developTaskWorkflow` / `developStoryWorkflow` to parity with the `/qa-task` + `/qa-story` skills, closing a structural blind spot: the document-anchored QA judge never read the diff for logic errors.

## Key Features Delivered

- New review-tier, pure-reasoning `qaCodeReviewAgent` + `qaCodeReviewOutputSchema` (mirrors `traceabilityMapperAgent`).
- Opt-in `codeReviewBlocking` DoD flag + `resolveCodeReviewPolicy`; standard-mode-only `shouldRunCodeReview`.
- QA-loop wiring: gated, lint-scope diff capture (capped), cached across cycles, judge-preamble injection, advisory PR/issue comment, and opt-in post-judge `top_issues` append routed to qa-fix via the unchanged router.
- Test parity: 6th full-spine harness mock + CR1/CR2/CR3 scenarios + lite-skip; unit specs.

## Testing & QA

- typecheck 0 · biome clean · unit 69/69 (13 new) · full-spine harness 9/9.
- **2 QA cycles**: cycle 1 (adversarial diff review — dogfooding this task's own lens) found a real HIGH correctness bug (REL-1: stale code-review findings re-blocking under opt-in blocking); fixed and verified by the CR3 multi-cycle regression → cycle 2 PASS (100/100).

## Security & Compliance

Pure reasoning node (no tools), no secrets, no credential/auth-surface change, zero-token harness proof. Regulatory N/A (internal tooling); ADR 0001 Invariants 1–4 all met; additive registration.

## Demo Note

The standout: the new code-review lens, exercised on its *own* implementation during QA, caught a convergence bug that the document-anchored judge structurally could not — exactly the gap this task closes.

## Known Limitations / Future Work

- task.38's live agent-contract runner is unimplemented; its doc already lists `qaCodeReviewAgent` as the 7th CORE check — the live contract check lands with task.38.
- Reviewer logic is duplicated from the separate agent-skills repo via a header cross-repo pointer; a future shared-spec mechanism could collapse the duplication.
