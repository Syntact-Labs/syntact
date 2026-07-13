# Task Review Report: Task 67 — findings → task-doc loop (closes the loop)

**Reviewed:** 2026-07-02
**Review Depth:** Standard
**Task Status:** Planned (→ review-complete, ready for development)
**Overall Assessment:** GOOD (after fixes)

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-07-02

---

## Executive Summary

Task 67 is a well-scoped, low-risk advisory-tooling task with clear intent and a genuinely
convention-aware design (advisory-only, no auto-numbering/registry mutation). The review surfaced one
**critical wiring gap** — the generator's declared input (`./.e2e/findings/*.json`) is not produced by
anything today — and one **important internal contradiction** between the proposed enriched `Finding`
schema (§3) and the "type-only move; behaviour identical" claim (§5). Both were verified against the live
codebase and fixed. The task is now internally consistent and describes a fully-wired loop.

**Critical Issues:** 1 🚨 (fixed)
**Important Issues:** 2 ⚠️ (fixed)
**Optional Improvements:** 2 💡 (1 fixed, 1 noted)

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10 (was ~6/10 pre-fix)
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — Findings source (the generator's input)
- **Finding:** `run-e2e-file.ts:246-248` and `run-e2e-live.ts:273` compute `diffRunReport()` but only
  `console.log(formatRegressions(...))`; nothing writes `./.e2e/findings/*.json`, which the generator
  claims to read. The closed loop was only half-wired, and no runner change was in scope.
- **User Decision:** **Add persistence to runners** — both runners serialize `result.regressions` to
  `./.e2e/findings/<scenario>.json` on regression.
- **Impact:** Added `run-e2e-file.ts` + `run-e2e-live.ts` to In-Scope, Implementation Plan (Phase 2),
  Files Summary, Testing, and Success Criteria.

### Q2 — Schema shape
- **Finding:** §3 proposed `{ …, stage/field, …, frameworkSha }` but the current inline `Finding`
  interface (`run-report-diff.ts:21`) has only 6 fields `{ scenario, variant, field, expected, actual,
  severity }` — no `stage`, no `frameworkSha`. This contradicted §5's "type-only move; behaviour identical."
- **User Decision:** **Enrich schema (+`frameworkSha`, +`stage`)** — `frameworkSha` from
  `actual.meta.frameworkSha` (already on every `RunReport`), `stage` optional.
- **Impact:** §3 now states the enriched shape explicitly; §5 rewritten (it is *not* a type-only move —
  `run-report-diff.ts` builders must populate the new fields and the diff spec must be updated); Phase 1,
  Files Summary, Testing, and Success Criteria updated.

### Q3 — Tracker sync
- **Finding:** `github_issue: null`.
- **User Decision:** **Sync to GitHub.**
- **Impact:** Created issue [#328](https://github.com/Gamaroff/syntact/issues/328), added to project
  board, wrote `github_issue: 328` to frontmatter + body cross-reference link.

### Q4 — Output format
- **User Decision:** **Comprehensive report** (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview → Rollback Plan). Filename follows `task.{n}.{name}.md`. ✅
- OKF frontmatter conformant: `type: task` present; `description` present; `tags` is a YAML list. ✅
- No unfilled placeholders. ✅
- Tracker linkage: `github_issue` was `null` → **fixed** (now `328`, board-added, body link inserted).

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND → fixed. **Hallucinations Detected:** 0

Every claim was traceable to the codebase. The one discrepancy was the schema shape (Q2) — an
*under-specification* rather than a hallucination: `frameworkSha` is real but lives on `RunReport.meta`,
not on `Finding`. Verified:
- `run-report-diff.ts:21` — inline 6-field `Finding` interface (confirmed the "lift into module" premise). ✅
- `run-report.ts:39,122` + baselines — `frameworkSha` exists on `meta` (valid source for enrichment). ✅
- `.e2e/` is gitignored (`.gitignore:36`) — the "write-to-gitignored" claim is accurate. ✅
- task.62 exists as a template reference. ✅

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND → fixed

- **Critical (fixed):** the findings-persistence step was missing entirely — Phase 2 read an input no
  step produced. Added an explicit "persist findings" bullet to Phase 2 covering both runners.
- **Important (fixed):** Phase 1 did not mention populating the new `frameworkSha`/`stage` fields in
  `strictRegressions`/`structuralRegressions`. Added.
- **Optional (fixed):** the generator reads `./.e2e/findings/*.json` and writes stubs to the same dir —
  a re-run would re-ingest its own output. Added an exclusion/naming note (`*.stub.md` / distinct subdir).

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND → fixed

- **Important (fixed):** §3 (enriched schema) vs §5 ("type-only move; behaviour identical") contradiction —
  §5 rewritten to describe the real internal behaviour change and its blast radius (diff spec update,
  `formatRegressions` output), while correctly noting `*.baseline.json` are `RunReport` snapshots and do
  **not** need regeneration and all `diffRunReport` call-sites keep their signature.
- **CI accuracy (fixed):** §3/Phase 3 claimed the task adds the artifact upload — but `e2e.yml` and
  `e2e-live.yml` already upload the whole `.e2e/` dir on `always()`. Reworded: the real CI increment is
  echoing the `/create-task` hint; the findings JSON rides the existing artifact for free.
- No Mermaid diagrams present; none required (prose conveys the linear detect→persist→generate→hint flow).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk correctly rated **LOW** — advisory tooling, no pipeline/registry auto-mutation, gitignored writes.
- The schema enrichment adds a small internal behaviour change (findings now carry `frameworkSha`/`stage`),
  captured in the rewritten §5; risk remains Low.
- Rollback is a clean PR revert; no persisted registry/pipeline state changes. ✅

---

## Summary of Recommendations

### Must Fix (Critical) — 1 (✅ fixed)
1. Wire findings persistence in both runners so the generator has a real input source.

### Should Fix (Important) — 2 (✅ fixed)
1. Reconcile the enriched schema with §5 (no longer a type-only move; populate new fields).
2. Correct the CI claim (artifact upload pre-exists; increment is the hint echo).

### Consider (Optional) — 2
1. ✅ Guard the generator against re-ingesting its own emitted stubs (distinct name/subdir).
2. 💡 (Noted, not applied) Consider a grouped-stub mode (one stub per scenario rather than per finding)
   to avoid stub sprawl when many fields regress at once — a generator design detail, safe to decide at
   implementation time.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical or important issues remain open.

---

## Next Steps

1. Implement Phase 1 (enriched `finding.ts` + populate in diff), then Phase 2 (persistence + generator),
   then Phase 3 (CI hint).
2. Run `npm test` / `typecheck` / `lint` after each phase.
3. Decide the grouped-vs-per-finding stub mode (Optional #2) during Phase 2.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-02
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.67.e2e-findings-to-task-loop/task.67.e2e-findings-to-task-loop.md`
- **Sources Consulted:** `src/mastra/evals/run-report-diff.ts`, `run-report.ts`, `scripts/e2e/run-e2e-file.ts`,
  `scripts/e2e/run-e2e-live.ts`, `.github/workflows/e2e.yml`, `.github/workflows/e2e-live.yml`,
  `.gitignore`, `docs/tasks/task-registry.md`
