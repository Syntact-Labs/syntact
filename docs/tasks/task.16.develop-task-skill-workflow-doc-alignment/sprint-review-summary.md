# Sprint Review Summary — Task 16

**Task:** Align /develop-task skill ↔ workflow/code: docs, status-vocabulary, and deterministic lite-mode detection
**Status:** ✅ Accepted (2026-06-19)
**PR:** [#211](https://github.com/Gamaroff/syntact/pull/211) → `develop`

## Summary

Closed the divergence between the `/develop-task` **skill** (Claude Code orchestrator) and the Mastra **`developTaskWorkflow`** — the two execution surfaces of the same 8-stage pipeline. Documented the surfaces + four approval gates (M2), pinned the status-vocabulary reconciliation with a test (L1), and made the Phase-0 lite-mode decision deterministic via a CLN CLI that calls the production parsers (M3).

## Key Features Delivered

- **Execution Surfaces doc** in `develop-task` SKILL.md + factory `@see` pointers — one read reveals both surfaces, the four opt-in gates, and the inactive-gate HALT-artifact difference.
- **`normalizeStatus` regression test** locking the full skill↔workflow status vocabulary + deprecated synonyms; documented why `ready-for-development` is absent from `statusLifecycle`.
- **`scripts/lite-mode.ts` CLI** (`npm run lite-mode`) — a pure, strip-types-safe wrapper over the production FR3/FR17 parsers; the Phase-0 detector now runs it and recomputes the mode from booleans (set-membership) instead of re-deriving the rule in prose.
- **Parser correctness fix** (user-approved scope expansion): `sliceSection`/`sliceSubsection` mis-anchored on an earlier inline-prose mention of a heading; now anchored on the regex match `.index`. Restores the task.14 → `standard` classification.

## Technical Details

- **Files changed:** 17 (5 vendored skill docs, 2 review reports, task doc, package.json, 5 src files incl. the parser fix, scripts/lite-mode.ts + spec).
- **Cross-repo:** canonical skill-doc edits released as **agent-skills v0.15.3** and re-vendored into syntact (`.agents/skills/*`; `.claude/skills` symlink mirrors).
- **Tests:** 905 pass / 0 fail; `tsc --noEmit` clean; `biome lint` clean.

## QA & Acceptance

- QA Gate: **PASS** (100/100) — `task.16.gate.1.*.yml`
- DoD: all criteria verified — `task.16.dod.1.*.md`
- 0 HIGH / 0 MEDIUM / 0 LOW issues.

## Known Limitations / Future Work

- Optional: add the real task.14 doc as a fixture to the lite-mode CLI smoke spec (prose-mention regression is currently guarded at the parser layer).
- The full agent-skills GitHub release (v0.15.3) was cut as part of this run; downstream consumers pick it up via `setup-consumer.sh --update`.
