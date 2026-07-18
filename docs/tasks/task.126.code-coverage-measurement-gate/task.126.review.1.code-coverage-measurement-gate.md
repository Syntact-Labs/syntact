# Task Review Report: Task 126 — Code-coverage measurement + threshold gate

**Reviewed:** 2026-07-18
**Review Depth:** Standard
**Task Status:** Planned → Ready for Development
**Overall Assessment:** NEEDS IMPROVEMENT (pre-fix) → GOOD (post-fix)

> **Implementation Status**: ✅ All 7 critical + important recommendations implemented — 2026-07-18

---

## Executive Summary

Task 126 proposes a genuinely valuable and well-bounded change (measure coverage, gate it, feed the scorecard). Phases 1–2 are sound. **Phase 3 rests on a mistaken premise** and would, as written, produce a semantically wrong metric. Two file paths named in the task do not exist. The threshold design does not state its denominator, which materially changes what number gets gated.

All findings were verified against the live repo — including an empirical run proving the coverage flags work.

**Critical Issues:** 2 🚨
**Important Issues:** 5 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 asked — autonomous pipeline run; every decision was evidence-driven (each fix below is a correction of a verifiable factual error, not a preference call). Decisions logged in §User Decisions.
**Implementation Readiness:** 6/10 pre-fix → **8.5/10 post-fix**
**Recommendation:** ✅ **READY TO IMPLEMENT** (post-fix)

---

## User Decisions & Clarifications

This was an autonomous `/develop-next` → `/develop-task` run, so no interactive questions were asked. Every fix applied is the correction of a **verified factual error**, not a preference judgement. The one genuine scope decision is recorded here explicitly for human audit:

**D1 — Phase 3 re-scope (the significant one).**
The task asserts `coveragePct: null` is a "defined-but-unwired" field, i.e. an oversight. **This is incorrect.** Both call sites grade artifacts generated *in the dogfood repo*, not syntact itself. The adjacent `acCoverage` field is `null` at the same call site for exactly this reason, with an explicit code comment saying so (`scripts/e2e/eval-matrix.ts:181-182`). Injecting syntact's own `npm run test:coverage` number would score **syntact's** coverage as though it were the **generated artifact's** quality — falsifying the metric that the scorecard exists to provide.

- **Decision**: re-scope Phase 3 from "replace null with the measured value" to "wire a *correctly-sourced* per-artifact figure when the graded run emits one; otherwise keep `null` with a documented rationale comment mirroring the existing `acCoverage` precedent." Success Criterion 3 rewritten accordingly.
- **Rationale**: an unmeasurable-but-honest `null` is strictly better than a confidently wrong number, especially in a scorecard used for cross-model comparison.
- **Impact**: Phase 3 shrinks; the task's headline value (Phases 1–2) is unaffected.
- **⚠️ Flagged for human confirmation** — this changes a stated deliverable. See §Next Steps.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Change Log). No placeholders or TBD markers in core sections. Filename follows `task.{id}.{name}.md` with dot separators. OKF frontmatter conformant: `type: task` present, `description` present, `tags` is a YAML list.

Metadata complete: `status: planned`, `priority: Medium`, `estimated_effort_hours: 8`, `github_issue: 457` (verified to exist and be open).

**Effort estimate check**: 8h against 3 low-risk phases and 5 success criteria — rubric-consistent, no divergence flag. Post-rescope, 8h is if anything slightly generous; left unchanged as the denominator/globs decision in Phase 1 absorbs it.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 2 (both path-level)

### Critical

**C1 — Non-existent file paths.** The task and plan both name `src/mastra/evals/eval-matrix.ts` and `src/mastra/evals/eval-grade-pr.ts`. Neither exists.
- **Location:** task §7 Files Summary (line 101); plan §Phase 3 (line 32)
- **Evidence:** actual call sites are `scripts/e2e/eval-matrix.ts:180` and `scripts/e2e/eval-grade-pr.ts:133`. Confirmed by `package.json`: `eval:matrix` → `scripts/e2e/eval-matrix.ts`. Only `eval-scorecard.ts` itself lives under `src/mastra/evals/`.
- **Fix applied:** ✅ paths corrected in both documents.

**C2 — Phase 3 premise is wrong (see D1).** "Defined-but-unwired" mischaracterises a deliberate `null`.
- **Location:** task §1 Overview (lines 32–33), §6 Phase 3, §9 SC3
- **Evidence:** `scripts/e2e/eval-matrix.ts:178-183` scores `record.diff` (a dogfood-repo diff); `scripts/e2e/eval-grade-pr.ts:125` calls `fetchPrDiff({ owner: DOGFOOD_OWNER, repo: DOGFOOD_REPO, ... })`. The sibling comment at `eval-matrix.ts:181-182` reads: *"AC → test mapping needs the dogfood work-item ACs (in the dogfood repo, not here); left unscored in v1."* — the identical rationale applies to `coveragePct`.
- **Fix applied:** ✅ Overview, Phase 3, and SC3 rewritten.

### Verified-accurate claims (no action)

- ✅ `coveragePct` weight is 0.1 of the objective score — `eval-scorecard.ts:35-41`.
- ✅ Type is nullable — `eval-scorecard.ts:118` (`z.number().nullable()`), `:208` (`coveragePct?: number | null`).
- ✅ `.githooks/pre-push` exists at that exact path and runs the four-gate chain.
- ✅ `ci.yml` `verify` job runs on Node `22.x`, four gates, coverage absent.
- ✅ No coverage tooling exists anywhere (no `c8`, no `nyc`, no coverage script, no `.gitignore` entry).

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

### Important

**I1 — The MEDIUM risk is resolved; the plan should say so.** The task's headline risk is `--experimental-test-coverage` being incompatible with `--experimental-strip-types`, with a c8+tsx fallback.
- **Evidence:** empirically disproven during this review. Running `node --experimental-strip-types --experimental-test-coverage --test "src/mastra/evals/eval-scorecard.spec.ts"` produced a full coverage table (`all files | 84.54 | 94.57 | 79.45`). The flags coexist. The spec suite is *deliberately* `@mastra/core`-free (`docs/architecture/concepts/coding-standards.md:25-27`), which is exactly why strip-types works for it.
- **Fix applied:** ✅ risk demoted MEDIUM → LOW (now "verified compatible"); c8 demoted from planned fallback to unused contingency — **do not add the dependency speculatively**.

**I2 — The coverage denominator is unstated, and it is not the repo.** Node's coverage reports only modules the run actually *loaded*.
- **Evidence:** the single-spec run above reported `all files | 84.54` across just **6 files**. A full-suite run reports ~98.29% — but over the self-selecting subset of modules some spec imports. Every `@mastra/core`-dependent agent/workflow/tool is structurally excluded (it cannot load under strip-types). A threshold set on that number gates a flattering subset and will read far above true repo coverage.
- **Fix applied:** ✅ Phase 1 now requires stating the denominator explicitly and deciding `--test-coverage-include` / `--test-coverage-exclude` globs *before* any threshold number is chosen. SC1 and the Quality criterion updated.

**I3 — A separate coverage step doubles suite runtime.** The plan adds coverage *alongside* the existing `Test` step in both `ci.yml` and `.githooks/pre-push` — running the ~1,750-assertion, 133-file suite twice, on every push, for every developer.
- **Fix applied:** ✅ Phase 2 now specifies *replacing* the `Test` step with the coverage-enabled invocation (coverage is a superset — it still fails on test failure), preserving the documented "same four-gate sequence" invariant between the two files.

**I4 — `docs/architecture` update is out of scope but shouldn't be.** `docs/architecture/concepts/tech-stack.md:122-129` documents the test runner and the CI gate list verbatim; both change here.
- **Fix applied:** ✅ added to §7 Files Summary.

**I5 — Scorecard comparability break unmentioned.** `weightObjective` renormalises weights over *present* signals (`eval-scorecard.ts:~250-265`), so a `null → non-null` transition on `coveragePct` redistributes weight and shifts totals — making new scorecards non-comparable with historical eval records.
- **Fix applied:** ✅ noted in §5 Breaking Changes. (Largely mitigated by the D1 re-scope, which keeps `null` where a truthful number isn't available.)

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (minor)

### Optional

**O1 — Stale spec count.** §1 says "the 123 specs"; the actual count is **133** (125 under `src/`, 8 under `scripts/`).
- **Fix applied:** ✅ made count-agnostic to avoid re-staling.

**O2 — Missing `.gitignore` entry.** Coverage output would be committed. Precedent exists: `.e2e/` and `e2e-aggregate.json` are ignored with explanatory task-referencing comments.
- **Fix applied:** ✅ added to §7 Files Summary, following the existing commented style.

### Consistency verified

- Files Summary ↔ Implementation Plan phases: aligned post-fix.
- Testing Strategy covers all three phases.
- Success Criteria are measurable post-fix (SC3 was previously unsatisfiable-as-written — see D1).

**Scope/complexity:** 3 phases, all Low risk, single concern (coverage tooling). Well-sized for one task. **No split recommended.**

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (improved)

- The MEDIUM risk was verified-away (I1) and demoted to LOW.
- The LOW flaky-numbers risk has a sound mitigation (advisory first, margin below baseline) — retained.
- **Added risk** (was unidentified): threshold set against a non-representative denominator (I2). Mitigation: state the denominator and freeze the globs before choosing the number.
- Rollback plan is realistic and testable: dropping the coverage step restores prior pass/fail behaviour, with a clear trigger and a forward-fix path. Rollback is genuinely trivial here because the change is additive tooling — no data migration, no API surface.

---

## Summary of Recommendations

### Must Fix (Critical) — 2, all applied ✅
1. Correct `src/mastra/evals/eval-{matrix,grade-pr}.ts` → `scripts/e2e/` (C1)
2. Re-scope Phase 3 + SC3 off the mistaken "unwired field" premise (C2/D1)

### Should Fix (Important) — 5, all applied ✅
3. Demote the resolved compatibility risk; don't add c8 speculatively (I1)
4. State the coverage denominator + glob decision before thresholding (I2)
5. Replace — not duplicate — the `Test` step in CI and pre-push (I3)
6. Add `docs/architecture/concepts/tech-stack.md` to scope (I4)
7. Note the scorecard comparability break (I5)

### Consider (Optional) — 2, both applied ✅
8. De-stale the spec count (O1)
9. Add the `.gitignore` entry (O2)

---

## Implementation Readiness Assessment

**Score:** 8.5/10 (post-fix; was 6/10)

| Dimension | Pre-fix | Post-fix |
|---|---|---|
| Template Compliance | 10/10 | 10/10 |
| Technical Accuracy | 4/10 | 9/10 |
| Implementation Clarity | 6/10 | 8/10 |
| Consistency | 6/10 | 9/10 |
| Risk Management | 7/10 | 9/10 |

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** The two critical defects (wrong paths, wrong Phase 3 premise) are corrected from verified evidence, and the headline technical risk was empirically resolved during review rather than left as a spike. The remaining work is well-specified, low-risk, and additive.

---

## Next Steps

Task is ready for implementation. The developer should:

1. **Phase 1** — add `test:coverage` with native flags (compatibility already proven). **Decide and document the include/exclude globs and the denominator first** — this gates the threshold number.
2. **Phase 2** — *replace* the `Test` step in `ci.yml` and `.githooks/pre-push`; advisory first, then threshold at baseline-minus-margin.
3. **Phase 3** — wire `coveragePct` only from a correctly-scoped per-artifact source; otherwise leave `null` with a rationale comment mirroring `eval-matrix.ts:181-182`.

> **⚠️ Human confirmation invited on D1.** The Phase 3 re-scope narrows a stated deliverable. The evidence for it is strong (the sibling `acCoverage` field is `null` for the identical documented reason), but if the intent was in fact to score *syntact's own* coverage in the scorecard, that would require a different design — a separate self-scoring path — and should be raised before merge.

---

## Review Metadata

- **Reviewer:** Claude (autonomous `/develop-next` → `/develop-task` → `/review-task`)
- **Review Date:** 2026-07-18
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.126.code-coverage-measurement-gate/task.126.code-coverage-measurement-gate.md`
- **Docs Consulted:** `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/coding-standards.md`
- **Code Verified:** `package.json`, `.github/workflows/ci.yml`, `.githooks/pre-push`, `.gitignore`, `src/mastra/evals/eval-scorecard.ts`, `scripts/e2e/eval-matrix.ts`, `scripts/e2e/eval-grade-pr.ts`
- **Empirical check:** native coverage flags run against a spec file (passed; see I1/I2)
