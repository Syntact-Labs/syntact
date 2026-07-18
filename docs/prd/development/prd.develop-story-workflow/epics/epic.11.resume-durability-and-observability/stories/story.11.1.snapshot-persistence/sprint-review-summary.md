# Sprint Review Summary — Story 11.1

**Story:** Snapshot persistence on existing LibSQL store
**Epic:** Epic 11 — Resume Durability & Observability
**Status:** ✅ ACCEPTED
**Accepted:** 2026-06-10
**PR:** [#118](https://github.com/Gamaroff/syntact/pull/118) → `feature/epic.11.resume-durability-and-observability`
**Issue:** [#114](https://github.com/Gamaroff/syntact/issues/114)

---

## Summary

Established (and verified) that `developStoryWorkflow` runs persist their Mastra snapshots durably on the **already-registered LibSQL composite store** — with no new store and no schema migration. This is the durability foundation that Story 11.2's kill-and-resume builds on.

**Outcome: verification-only — no source code changed.** The installed `@mastra/core 1.38.0` default `shouldPersistSnapshot = () => true` already persists snapshots for every workflow status, strictly broader than the `suspended` + preserved-HALT states the epic needs. No `options.shouldPersistSnapshot` was added; the existing `options: { onFinish, onError }` bag is untouched.

## Acceptance Criteria Met

| AC / IV | Result |
|---------|--------|
| AC1 — persist without altering existing tables (CR2/NFR6) | ✅ 33 tables identical before/after; additive snapshot row only |
| AC2 — reuse store, no new store/migration | ✅ single `MastraCompositeStore`, LibSQL `default`; snapshot in existing `mastra.db` |
| IV1 — existing workflows unaffected | ✅ `weatherAgent` answers normally |
| IV2 — snapshot row written | ✅ live run wrote a 3562-byte row to `mastra_workflow_snapshot` |
| IV3 — `tsc --noEmit` clean | ✅ exit 0 |

## Technical Details

- **Store routing**: `src/mastra/index.ts:57-68` — only `observability` is split to DuckDB; the workflows/snapshot domain falls through to the LibSQL `default`.
- **Default persistence proof**: `@mastra/core 1.38.0` resolves `shouldPersistSnapshot` to `() => true` (`chunk-DV4HM5AG.js:15248`); persist is gated on the predicate at per-step/finish and run-creation sites.
- **Snapshot table**: `mastra_workflow_snapshot` (framework-auto-created, additive).
- **Secrets boundary (NFR8)**: snapshot carries `credentialsRef` only — no resolved tokens.

## Files Modified

No source files. Documentation only: story document (Dev Agent Record, QA Handoff, DoD), plus co-located review/QA/gate/DoD artifacts.

## Testing & QA

- **QA Gate:** PASS (100/100), gate `story.11.1.gate.1.snapshot-persistence.yml`.
- **Verification:** harness-level (`tsc`, `mastra build`, live snapshot row, weatherAgent regression). No unit tests — verification-only, consistent with the strip-types testing boundary.

## Known Limitations / Future Work

- End-to-end durability across a **killed-and-resumed process** is Story 11.2's scope; this story verifies the initial-snapshot persist and durable storage.

## Demo Notes

Boot `npm run dev`, create a `develop-story-workflow` run via the Studio API, then query `mastra_workflow_snapshot` in `src/mastra/public/mastra.db` to show the persisted row alongside the unchanged pre-existing tables.
