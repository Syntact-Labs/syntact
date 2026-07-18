# Sprint Review Summary — Task 41

**Task:** Baseline-skill triage & disposition — keep the Mastra baseline minimal
**Status:** ✅ Accepted (2026-07-01)
**PR:** [#315](https://github.com/Gamaroff/syntact/pull/315) → `develop`
**Issue:** [#314](https://github.com/Gamaroff/syntact/issues/314)

## Summary

Re-scoped Task 41 from a proposed 15-skill migration into the Mastra host baseline to a **triage/disposition
decision** (superseded by ADR 0003/0004). Outcome: the baseline stays minimal (`repo-conventions` only) and
every candidate skill is routed to the seam the ADRs already designate.

## Key Deliverables

- **Per-skill disposition table** (18 candidates) — each routed to Already-native (repo linter via
  `runLintGate`), QA-judge rubric (`buildQaInstructions`), Advisory-only (repo `.agents/skills/`), or Drop.
  Net baseline change: **none**.
- **`src/mastra/skills/README.md`** — new "What does *not* belong here" note citing `runLintGate`, the
  QA-judge rubric, and ADR 0001/0003/0004.
- **Review lineage** — `review.1` marked historical; `review.2` (direct verification) and `review.3`
  (pipeline review) added.
- **Registry** — task 41 row retitled; status synced.

## Quality

- QA Gate: **PASS** (100/100). No issues.
- Review: READY TO IMPLEMENT (10/10).
- No runtime code changed; `sync-registry --check` clean; zero new format errors.

## Impact

Removes the skill-drift failure mode by keeping each standard in exactly one place. No breaking changes.

## Follow-ups (not built here)

- QA-judge-rubric dimensions for the judgment-bucket skills (`buildQaInstructions`) — deferred, repo-agnostic.
- Cosmetic: enumerate the "3 comparison skills" in the Success Criteria line.
