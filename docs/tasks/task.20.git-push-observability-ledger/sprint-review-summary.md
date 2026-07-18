# Sprint Review Summary — Task 20

**Task:** Per-stage git/push observability ledger for the develop pipeline
**Status:** ✅ Accepted — 2026-06-20
**PR:** [#218](https://github.com/Gamaroff/syntact/pull/218) → develop
**Issue:** [#216](https://github.com/Gamaroff/syntact/issues/216)
**QA Gate:** PASS (100/100)

---

## Summary

Added purely-additive git/push observability to the develop pipeline. The data was already produced at every commit/push site (`commitAndPush`/`pushExisting` return `{ commitHash, pushed }`; `reportOutOfScopeUntracked` returns excluded paths) but was discarded or `console.warn`-only. This task captures it and writes a durable `## Git Ledger` + `## Out-of-Scope (not committed)` record into the implementation report, plus surfaces intermediate commit hashes in the Mastra step outputs — so an operator can audit exactly what landed at each stage. **No change to git behaviour, staging scope, or control flow.**

## Success Criteria Met (8/8)

- **Functional:** Git Ledger row per intermediate push (create-pr + each qa-fix cycle) with stage/cycle, short hash, pushed/no-op; row verifiably written into a freshly-bootstrapped report (no silently-empty ledger); excluded untracked files recorded durably at all three sites; `commitHash` / `lastFixCommitHash` exposed in step outputs.
- **Code Quality:** `npm test` 935/935 (9 new), `tsc --noEmit` clean, `biome lint` clean; no duplication — existing returns captured, helpers reuse the `appendToSection` idiom.
- **Migration:** develop-story byte-equivalent (sections appear only when written; optional output field; no state-schema change); no doc naming violations.

## Key Features Implemented

1. `appendGitLedgerRow` + `appendExcludedUntracked` bootstrap-or-append report helpers (`ensureSection` for heading bootstrap), idempotent and resume-safe, invisible to `assertReportFinalised`.
2. Wired the three develop-pipeline push sites (create-pr, qa-fix cycle, commit) — commit stage captures exclusions only (no ledger row; its hash is born after the report is finalised — review Q3).
3. Additive step-output fields (`commitHash` on create-pr, optional `lastFixCommitHash` on the qa-loop body).

## Files Modified / Added

**Modified:** `implementation-report.ts`, `create-pr-step.ts`, `qa-loop-body-step.ts`, `commit-step.ts`
**Added:** `implementation-report.git-ledger.spec.ts` (9 tests)

## Testing & QA

- Unit: 9 co-located ledger specs (bootstrap, append, cycle/no-op rendering, idempotence, exclusion no-op/list/dedupe, gate-invisibility, byte-equivalence).
- Regression: full spec suite 935/935; pipeline-integration harnesses 5/5; `assertReportFinalised` + byte-equivalence asserted.
- QA gate: PASS (100/100), 0 issues; NFR Security/Performance/Reliability/Maintainability all PASS.

## Security & Compliance

- Security: PASS — records public git metadata only; no secrets/PII; markdown-escaped; no dependency changes.
- Compliance: N/A (internal developer tooling).

## Known Limitations / Future Work

- Optional pipeline-state fields (`gitLedger?`/`excludedUntracked?`) were deliberately deferred — the implementation report is the durable channel and the fields would have no reader. Revisit if per-stage push telemetry is later wanted in the Mastra run record beyond the create-pr/qa-loop outputs.

## Demo Notes

After any develop-pipeline run, the implementation report now contains a `## Git Ledger` section (one row per intermediate push) and, when the allowlist leaves files behind, a `## Out-of-Scope (not committed)` section — no log-scraping required.
