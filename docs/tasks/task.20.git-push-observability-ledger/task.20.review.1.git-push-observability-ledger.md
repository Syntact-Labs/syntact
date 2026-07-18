# Task Review Report: Task 20 — Per-stage git/push observability ledger

**Reviewed:** 2026-06-20
**Review Depth:** Standard (code-grounded verification of every claim)
**Task Status:** Planned
**Overall Assessment:** GOOD — strong, well-grounded task with two understated design gaps (both resolved by user decisions below)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-20 (task + plan updated; bootstrap-or-append wording corrected, commit-stage row omitted, line refs refreshed).

---

## Executive Summary

Task 20 is an unusually well-grounded, low-risk **additive observability** task: nearly every code claim it makes (return shapes, discarded return values, report plumbing, re-entry branches) verifies against the live codebase. Two issues required user decisions before implementation: (1) the plan mischaracterises how new report sections get created — there is **no section-bootstrap helper**, and the existing `appendToSection` *silently no-ops on a missing heading*, so a naive append would produce a **silently-empty ledger**; and (2) the **commit stage's own hash is born too late** to land in the committed/pushed report. Both are now resolved (new bootstrap-or-append helper; omit the commit-stage row).

**Critical Issues:** 1 🚨 (resolved by decision)
**Important Issues:** 1 ⚠️ (resolved by decision)
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 7/10 (→ READY once the fixes below are applied)
**Recommendation:** NEEDS REVISION → fixes applied in Step 8.5 bring it to READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report.
- **Impact:** This file.

### Q2 — How are the new `## Git Ledger` / `## Out-of-Scope` sections created?
- **Decision:** **New bootstrap-or-append helper** that creates the heading if absent, then appends.
- **Impact:** The plan's "reuse the existing `appendToSection` / section-bootstrap helper" wording is corrected. `appendToSection` (`implementation-report.ts:207`) returns content unchanged when the heading is missing (`// section missing → skip`), and `reportSkeleton` (`:54-81`) does **not** seed these two sections. Reusing it verbatim would write nothing. The new helpers must own heading creation. Skeleton stays untouched, so the "sections only appear when written" byte-equivalence criterion holds.

### Q3 — How is the commit-stage ledger row handled given the hash-timing problem?
- **Decision:** **Omit the commit-stage row.** The ledger covers create-pr + each qa-fix cycle only.
- **Impact:** In `commit-step.ts`, the finalisation/staging/commit sequence (`:104` `appendStageTransition` → `:105` `finaliseReport` → `:110` `assertReportFinalised` → `:136` `stageReport` → `:137` `commitAndPush` → `:143` hash known) makes the commit's own hash unavailable until *after* the report is already committed. Rather than restructure the FR11 single-commit-of-report flow, the commit hash stays surfaced via `commit-step`'s existing output (`return { ok: true, commitHash }`, `:158`). Motivation problem #4 (hash-less commit row note) is **accepted as-is / deferred**, not implemented. Commit-stage **exclusions** are still captured (they are written before `stageReport`, so they remain durable in the PR).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, Change Log).
- Filename convention correct: `task.20.git-push-observability-ledger.md` (dots as separators, hyphens within name).
- Frontmatter complete: `status: Planned`, `priority: Medium`, `estimated_effort_hours: 4`, `risk_level: low`, `github_issue: 216`.
- Tracker linkage present and consistent: `github_issue: 216` + body link `[#216](https://github.com/Gamaroff/syntact/issues/216)`.
- No unfilled placeholders in core sections (Implementation Record / QA Results placeholders are expected pre-development).

**No issues.**

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (1 critical mischaracterisation, otherwise highly accurate)
**Hallucinations Detected:** 1

### Verified accurate (high confidence)
- `commitAndPush` / `pushExisting` return `{ commitHash, pushed }` — `commit.ts:179, 198, 212, 255, 271`. ✅
- `reportOutOfScopeUntracked` returns `string[]` and logs via `console.warn` default — `commit.ts:132-152`. ✅
- All three push sites discard the relevant return:
  - `create-pr-step.ts:101` — `await commitAndPush(...)` return discarded; `:100` exclusions discarded. ✅
  - `qa-loop-body-step.ts:750` — `await commitAndPush(...)` return discarded; `:749` exclusions discarded. ✅ *(note: not `:715`/`:714` — see Optional below)*
  - `commit-step.ts:137-143` — captures `commitHash`, drops `pushed`. ✅
- Report plumbing: `appendStageTransition` supports `progressNote`/`historyRow` (`implementation-report.ts:223-259`); `flipStageRow` embeds `progressNote` into the Notes cell and can update it on an already-flipped row (`:190-199`). ✅
- `assertReportFinalised` keys only on `Finished` / `Final Status` / `## Pipeline Progress` pending rows (`:353-379`) — it will correctly **ignore** new sections. ✅
- Re-entry branches exist as described: `pushExisting` (`commit-step.ts:145`) and `resolveHead` no-op (`:148`). ✅

### Critical (Hallucination)
- **Invented "section-bootstrap helper."** Both the task (`§6 Phase 1`) and plan (`:25-50`) claim the new helpers can "reuse the existing private `appendToSection` / section-bootstrap helpers already used by `appendStageTransition`" to "bootstrap `## Git Ledger` on first write."
  - **Reality:** `appendToSection` (`implementation-report.ts:203-215`) does the **opposite** — `if (!m) return content; // section missing → skip`. And `reportSkeleton` (`:54-81`) seeds Decisions/Issues/Approvals/QA Cycle History but **not** Git Ledger/Out-of-Scope. There is no bootstrap helper.
  - **Consequence if implemented literally:** `appendToSection(content, 'Git Ledger', [row])` writes nothing — a **silently-empty ledger**, i.e. the primary deliverable fails with no error.
  - **Resolution (Q2):** new bootstrap-or-append logic that creates the heading if absent. Pre-seeding the skeleton is rejected because it would violate the byte-equivalence success criterion.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (both resolved by decisions)

### Important — commit-stage row hash-timing gap
The plan's `commit-step.ts` guidance ("write the note once, after the hash is known", plan `:78-88`) does not reconcile with the actual ordering: `finaliseReport` (`:105`) and `assertReportFinalised` (`:110`) and `stageReport`+`commitAndPush` (`:136-137`) all execute **before** the commit hash is resolved (`:143`). Therefore:
- Writing the commit-stage row/note after `:143` leaves it **out of the committed/pushed report** and **leaves the report dirty** post-final-commit.
- Moving `appendStageTransition({stage:'commit'})` after the commit would make `assertReportFinalised` (`:110`) observe the commit row still `⏳ Pending` → the success gate **fails**.
- **Resolution (Q3):** omit the commit-stage ledger row; keep the commit hash in `commit-step`'s output. create-pr + qa-fix rows are unaffected (they are committed later by `stageReport`).

### Strengths
- Per-site code snippets with concrete call signatures.
- Correctly notes `reportPath` in create-pr is resolved *after* the push site (`:123-132`) and must be hoisted (plan `:65`).
- Testing strategy is strip-types-aware (cites the relevant project-memory constraints).

---

## 4. Consistency & Completeness

**Status:** MINOR ISSUES

- **Out-of-scope section name drift:** task `§3`/`§6` use `## Out-of-Scope (not committed)`; plan body references both `## Out-of-Scope` and `Out-of-Scope (not committed)`. Pick one canonical heading so helper + tests + (if ever needed) any parser allow-list agree.
- **Success criterion vs commit-row reality:** `§9` Functional bullet 1 says "Every push (create-pr, each qa-fix cycle, commit incl. re-entry branches) writes a `## Git Ledger` row." Post-Q3 this overstates scope — the commit row is omitted. Criterion reworded in fixes.
- Testing Strategy (`§8`) and Risk Assessment (`§10`) are complete and align with the deliverables.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (genuinely strong)

- Byte-equivalence (shared-step regression), parser-break, and noisy-ledger risks are all identified with probability/impact and concrete mitigations.
- Rollback plan is realistic (revert is isolated and side-effect-free on git behaviour; partial-revert and forward-fix paths given; clear triggers).
- One addition worth making: the rollback/risk framing should note the **silently-empty-ledger** failure mode (Critical above) as the thing tests must guard against — a ledger that writes nothing is worse than a noisy one because it looks like success.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. Correct the Phase-1 wording (task + plan): the helpers must **create the `## Git Ledger` / `## Out-of-Scope` heading on first write** (new bootstrap-or-append logic), because `appendToSection` no-ops on a missing heading and the skeleton does not seed these sections. Add a test asserting a row is actually written into a freshly-bootstrapped report (guards the silently-empty-ledger failure).

### Should Fix (Important) — 1
2. Reflect the **omit-commit-stage-row** decision in task `§1/§3/§6/§9` and the plan's `commit-step` section: ledger = create-pr + qa-fix only; keep commit-stage **exclusions** capture; the commit hash stays in `commit-step`'s output. Mark Motivation #4 as accepted/deferred.

### Consider (Optional) — 3
3. **Stale line numbers** (siblings 14–19 landed concurrently): qa-loop push `:715→:750`, exclusions `:714→:749`, `qaLoopBodyOutputSchema :219-223→:239`. Prefer "grep for `commitAndPush`" over hard line refs.
4. **Canonical Out-of-Scope heading** — pick one string.
5. **Phase-3 state module** — `lastFilesModified` lives in `pipeline-state.ts:132`, not `work-item-extension.ts`; verify the correct module before adding optional `excludedUntracked?`/`gitLedger?` fields (Phase 3 is optional, low impact).

---

## Implementation Readiness Assessment

**Score:** 7/10

- Template Compliance: 10/10
- Technical Accuracy: 7/10 (one hallucinated helper; otherwise excellent)
- Implementation Clarity: 6/10 (commit-stage timing gap) → 8/10 after Q3
- Consistency: 7/10
- Risk Management: 9/10

**Confidence Level:** High (after fixes)

**Recommendation:** ⚠️ **NEEDS REVISION** as written → ✅ **READY TO IMPLEMENT** once the Critical + Important fixes are applied (done in Step 8.5 below).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-20
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.20.git-push-observability-ledger/task.20.git-push-observability-ledger.md`
- **Source verified:** `commit.ts`, `implementation-report.ts`, `create-pr-step.ts`, `qa-loop-body-step.ts`, `commit-step.ts`, `pipeline-state.ts`
