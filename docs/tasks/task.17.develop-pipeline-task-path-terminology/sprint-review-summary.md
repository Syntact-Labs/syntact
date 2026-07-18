# Sprint Review Summary — Task 17

**Task:** Reduce story-centric terminology on the generic develop-pipeline task path
**Status:** ✅ Accepted (2026-06-19)
**PR:** [#213](https://github.com/Gamaroff/syntact/pull/213) → develop · **Issue:** [#212](https://github.com/Gamaroff/syntact/issues/212)

## Summary

A Tier A readability cleanup of the generic `src/mastra/pipeline/` layer so its shared steps read as
work-item-generic (they drive task runs as well as story runs). This directly de-risks the class of
concealed "story-shaped assumption" bugs fixed in task 14 — without touching durable state or behaviour.

## What was delivered

- Clarifying comments at every generic `state.resolvedStoryFile` read site (11 files) noting the field is
  the work-item doc path on a task run (kept story-named only for state byte-equivalence, CR1).
- Contained local-variable renames to `workItem*` in 7 step/loop files.
- Documented that `deriveStoryBranch` is intentionally story-specific.
- Durable-field neutralisation **decision recorded and deferred**: Tier B′ (additive
  `resolvedWorkItemFile ?? resolvedStoryFile`) recommended if ever pursued; the destructive Tier B rename
  is not recommended. Durable schema left untouched.

## Quality

- **QA Gate:** PASS (100/100) · **Tests:** 905 full suite + 456 pipeline specs, 0 failures · **tsc:** clean
- **Byte-equivalence:** `work-item-extension.ts` empty diff; no agent-prompt string literal changed.

## Known limitations / future work

- `qa-loop-body-step.ts` retains story-named locals (annotated, not renamed) — a deliberate low-risk scope
  boundary. Optional follow-up: complete the rename in lockstep with its module-helper params.
