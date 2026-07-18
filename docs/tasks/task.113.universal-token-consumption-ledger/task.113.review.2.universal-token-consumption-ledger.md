---
id: task.113.review.2
title: "Task Review Report (re-review): task.113 — Universal per-run + per-stage token consumption ledger"
type: review
task-ref: task.113.universal-token-consumption-ledger.md
reviewed: 2026-07-14
review-depth: thorough
supersedes: task.113.review.1.universal-token-consumption-ledger.md
---

# Task Review Report (re-review): task.113 — Universal per-run + per-stage token consumption ledger

> **Implementation Status**: ✅ Both Important recommendations implemented — 2026-07-14 (Phase-6 guard swapped to a
> distinct `writeDevRecordTokens`/`isBaselineComparedDoc` signal across task Phase 6 + Success-Criteria-adjacent Risk
> row + plan; Files Summary renumbered contiguously 1–18). Optional items (append-only note, status reconciliation,
> effort estimate, Files Summary #9 wording) noted, not applied.

**Reviewed:** 2026-07-14
**Review Depth:** Thorough (re-review — verified review.1 fixes + audited the newly-added Phase 6)
**Task Status:** Ready for Development (body) / `planned` (frontmatter)
**Overall Assessment:** GOOD

---

## Executive Summary

All four Important recommendations from `review.1` were verified **applied and correct** against the current
document. Every symbol/path Phase 6 newly introduces (`DocHeadings.devAgentRecord`, `taskDocHeadings` →
`Implementation Record`, `DevAgentRecordData`, `buildDevAgentRecord`, `dev-record-tool.ts`, `stageTokenDeltas`,
`formatRunTokenUsage`, `commit-step.ts:225`) was cross-referenced against the live codebase and found accurate.
GitHub issue #440 is now linked (was Optional #3 in review.1).

This re-review focused on **Phase 6**, which did not exist when review.1 ran (review.1 describes "5 phases"; the
current doc has 6). It surfaced **one Important semantic defect**: Phase 6 gates the Dev-Record token block on the
`writeCentralLedger` signal, but that signal is the *wrong axis* and inverts in the two cases that matter. One
Important consistency defect (Files Summary renumbering) and two Optional carry-overs round it out.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both in the new Phase 6 / its Files Summary rows)
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** NEEDS REVISION (light — two Phase-6 refinements, then ready)

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file).

### Q2 — Phase 6 guard (`writeCentralLedger` vs a distinct live/non-baseline signal)
- **Decision:** **Introduce a distinct live/non-baseline signal**, orthogonal to `writeCentralLedger`.
- **Impact:** Phase 6, Success Criteria, and Risk-table wording must stop saying "same signal as
  `writeCentralLedger`" and instead specify an independent guard (e.g. `writeDevRecordTokens` /
  `isBaselineComparedDoc`). See finding #1.

---

## Verification of review.1 Recommendations

**Status:** ✅ All 4 Important applied and correct.

| # | review.1 Important rec | Evidence in current doc | Verdict |
|---|---|---|---|
| 1 | Reframe Phase 1 to reuse task.73 | Phase 1 title "Reuse task.73 per-stage series"; explicit "Do NOT build a new capture primitive"; `snapshotStageTokens`/`RUN_STAGE_TOKENS_KEY`/`StageTokenSnapshot`/`readStageTokens`/`volatile.perStageTokens` all removed (§3, Phase 1, Files Summary #3–4, Risk "RETIRED" row) | ✅ Applied |
| 2 | Correct §3 to credit task.73 | §3 "Per-stage capture already exists (task.73)" — 46 `withStageEvent` sites, `stageTokenDeltas`, gap scoped to *durability* | ✅ Applied |
| 3 | Drop eval-matrix from funnel | Removed consistently: Scope (§4), Phase 3 note, Files Summary #10 parenthetical, Success Criteria, `entrypoint` enum (`live-runner\|dogfood-cycle\|pipeline`) | ✅ Applied (all 4 locations) |
| 4 | Replace repo-basename guard with `writeCentralLedger` | Phase 3 bullet + Risk "MEDIUM — external target repo" both now specify an explicit flag, not `git rev-parse` basename | ✅ Applied |

**Optional carry-overs:** GitHub issue linked (#440) ✅. `estimated_effort_hours` still absent (deferred).
Phase 2 partial→final *replace* path retained (deferred) — see Optional #1.

---

## 1. Template Structure Compliance

**Status:** PASS (one minor status inconsistency)

- All required sections present; filename + co-located plan/review naming correct.
- OKF frontmatter conformant: `type: task`, `description`, `tags` list, `status: planned` (valid vocabulary),
  `github_issue: 440` present with a matching body cross-reference link (`[#440](…/issues/440)`) — verified live.

### Optional
- **Body `**Status:** Ready for Development` diverges from frontmatter `status: planned`** (and registry row 120
  shows "📋 Planned"). Harmless for `sync-registry --check` (it reads the frontmatter field, which is valid), but
  the body/frontmatter mismatch is cosmetically inconsistent. Note: "Ready for Development" is **not** a valid
  `sync-registry` *frontmatter* status — keep it out of the `status:` field (it currently is; only the body heading
  uses it).

---

## 2. Technical Accuracy (Phase 6 additions)

**Status:** ACCURATE
**Hallucinations Detected:** 0

New Phase-6 claims cross-referenced against the live codebase:

| Claim | Verified |
|---|---|
| `dev-record.ts`: `DevAgentRecordData { completionNotes, fileList, debugLogRefs }`, `buildDevAgentRecord` | ✅ lines 52–56, 161 |
| `DocHeadings` seam + `STORY_HEADINGS.devAgentRecord = 'Dev Agent Record'` | ✅ lines 16–30 |
| Task path supplies `Implementation Record` via `taskDocHeadings` in `resolve-task-step.ts` (`requestContext.set('docHeadings', …)`) | ✅ resolve-task-step.ts:72–75 |
| `dev-record-tool.ts` is the **agent** writer (Phase 6 correctly says *don't* route token numbers through it) | ✅ exists |
| `formatRunTokenUsage(state.tokenUsage)` in `usage-accounting.ts`; used by `pipeline.ts` | ✅ present |
| `stageTokenDeltas(state.stageEvents)` → `StageTokenDelta` | ✅ stage-events.ts:117,128 |
| `commit-step.ts:225` `upsertTokenCostLedger` (deterministic injection point Phase 6 reuses) | ✅ confirmed |

Minor: the "**46** `withStageEvent` call sites" figure is un-reverified here (grep shows 71 total occurrences incl.
definition/comments/specs across 16 files); the "46 call sites" claim is plausible but stale-prone. Non-blocking.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (one Phase-6 guard defect)

### Important

**Finding #1 — Phase 6 guards the token block on the wrong signal (`writeCentralLedger`).** _(Q2)_

Phase 6 (task lines 201, 298; plan line 196) says to gate the Dev-Record `### Token Usage` block on "the same
`writeCentralLedger`-style explicit signal." But `writeCentralLedger` answers *"is this syntact self-hosting?"* —
a **different axis** from *"is this a live, non-baseline-compared doc?"* They **invert** in both cases that matter:

| Run | `writeCentralLedger` | Dev-Record token block wanted? | Result if gated on `writeCentralLedger` |
|---|---|---|---|
| **Dogfood** (self-hosted clone; golden docs) | `true` | **No** — baseline-compared golden doc | ❌ block wrongly emitted → baseline-diff churn / non-reproducible golden |
| **External production** (`pipeline.ts` on another repo) | `false` | **Yes** — real live run, real target doc | ❌ block wrongly suppressed |

**Resolution (per Q2):** introduce a **distinct explicit flag** (e.g. `writeDevRecordTokens: boolean` or an
`isBaselineComparedDoc` guard) computed independently of `writeCentralLedger`, keyed on *live run AND not a
`variant: file` / dogfood-golden doc*. Update Phase 6 (both bullets), Success Criteria (the Dev-Record criterion),
and the "LOW — Non-deterministic token numbers (Phase 6)" Risk mitigation to reference the new signal, not
`writeCentralLedger`. Also reconcile the plan (`task.113.plan.*.md` line 196).

### Optional
- **Files Summary #9 ("deterministic finalise/commit caller") is ambiguous** — the plan pins the injection point to
  `commit-step.ts:225` (already Files Summary #6). Either name the concrete file or fold #9 into #6's note so the
  handoff doesn't imply a distinct, unnamed file.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (one numbering defect introduced by Phase 6)

### Important

**Finding #2 — Files Summary numbering broke when Phase 6 was inserted** (task lines 204–233):
- Two `#8`s (`dev-record.ts` under "Core modified" **and** `run-e2e-live.ts` under "Entrypoints").
- Two `#9`s (deterministic caller **and** `dogfood-cycle.ts`).
- Two `#15`s (`dev-record.spec.ts` **and** `token-ledger.jsonl`).
- `10 → 12` skip (old `#11` was the dropped `eval-matrix.spec`; fine to drop, but the gap is unexplained).

All paths are correct — this is purely a numbering/label defect in the handoff artifact. Renumber the four groups
contiguously (or switch to un-numbered bullets per group).

### Optional
- Scope/Success-Criteria/Phase-6 are otherwise internally aligned; Testing Strategy covers the new Phase-6 render
  (story `Dev Agent Record` + task `Implementation Record`, absent-summary omission).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk table is honest and current: the "resume double-count" row is correctly marked **RETIRED** (Phase-1 reuse of
  task.73); the external-repo central-write row correctly cites the explicit `writeCentralLedger` flag; the Phase-6
  non-determinism row is present. **After finding #1**, the Phase-6 risk mitigation wording must switch from "same
  explicit signal as `writeCentralLedger`" to the new distinct signal.
- Rollback plan remains thorough (net-new additive files, `finally`/no-throw funnel, `:data:v2`→`v1` tolerant
  fallback, forward-fix policy).

---

## Summary of Recommendations

### Should Fix (Important) — 2

1. **Phase 6 guard** — replace the `writeCentralLedger` gate with a **distinct live/non-baseline signal**
   (`writeDevRecordTokens` / `isBaselineComparedDoc`). Fix in Phase 6 (both bullets), Success Criteria, the
   Phase-6 Risk mitigation, and the plan (line 196). _(Q2)_
2. **Files Summary renumber** — fix the duplicate `#8`/`#9`/`#15` and the `10→12` gap; renumber contiguously.

### Consider (Optional) — 3

1. Phase 2 still keeps the partial→final **replace** path (read-modify-rewrite JSONL). review.1 flagged append-only
   as simpler/safer; consciously deferred. If kept, its idempotency/concurrency spec (plan line 107) must be honored.
2. Reconcile body `**Status:** Ready for Development` with frontmatter `status: planned` (cosmetic).
3. Add `estimated_effort_hours` (~10–14h) — PM tooling shows it as unestimated. Also clarify Files Summary #9.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 9/10 (Phase-6 symbols all verified)
- Implementation Clarity: 7/10 (Phase-6 guard axis wrong; Files Summary numbering)
- Consistency: 8/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High (after the two Important Phase-6 refinements).

**Recommendation:** ⚠️ **NEEDS REVISION** — light. No blockers; both fixes are localized to the newly-added Phase 6
and its Files Summary rows. The review.1 lineage is fully resolved.

---

## Next Steps

1. Apply the two Important Phase-6 fixes (guard signal + Files Summary renumber) — both decided/mechanical.
2. Optionally: append-only note for Phase 2, status reconciliation, effort estimate.
3. Run `/develop-task docs/tasks/task.113.universal-token-consumption-ledger/task.113.universal-token-consumption-ledger.md`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, thorough re-review)
- **Review Date:** 2026-07-14
- **Task File:** docs/tasks/task.113.universal-token-consumption-ledger/task.113.universal-token-consumption-ledger.md
- **Supersedes:** task.113.review.1.universal-token-consumption-ledger.md
- **Sources cross-referenced (this pass):** dev-record.ts, dev-record-tool.ts, resolve-task-step.ts,
  stage-events.ts, usage-accounting.ts, commit-step.ts, task-registry.md, GitHub issue #440
</content>
