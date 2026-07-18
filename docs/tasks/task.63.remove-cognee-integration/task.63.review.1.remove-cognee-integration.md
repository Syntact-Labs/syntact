---
type: review
task-ref: task.63.remove-cognee-integration.md
review-number: 1
reviewed: 2026-07-01
review-depth: thorough
---

# Task Review Report: Task 63 — Remove Cognee Integration

**Reviewed:** 2026-07-01
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ All 1 actionable recommendation implemented — 2026-07-01

---

## Executive Summary

This is an unusually accurate, well-scoped task document. Every file claimed for deletion (12) and modification (14) exists at the stated path, all 6 agent registrations were verified at the exact lines cited in the plan, the set of modules importing the doomed code is fully self-contained within the deletion list (no external importer would be orphaned), and the instruction-fragment/baseline locations, config lines, and registry row all match the codebase byte-for-byte. The task correctly untangles the two unrelated "Cognee" surfaces (out-of-git plugin vs. task.47 pipeline feature) and scopes the global plugin uninstall out.

The one substantive gap was in the **verification strategy**: it named `npm test` as "the full test suite," but that runner executes under `--experimental-strip-types`, which (per this repo's known constraint) cannot load `@mastra/core` and therefore never runs the `*.harness.ts` suite the Testing Strategy itself cites as the integration guard. The CI `lint` gate was also omitted. This was corrected during review.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (verification gate completeness — fixed)
**Optional Improvements:** 1 💡 (effort estimate — user elected to keep)

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9.5/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Question Point 1: Output Format
- **Q:** Comprehensive report vs. action plan?
- **User Decision:** Comprehensive report.
- **Impact:** This file was generated and co-located with the task.

### Question Point 2: Verification Gates
- **Q:** The task runs only `npm test`, which under `--experimental-strip-types` cannot load `@mastra/core` and never runs the `*.harness.ts` pipeline harnesses the Testing Strategy cites; `npm run lint` (a CI gate) is also omitted. Add these?
- **User Decision:** Add `npm run harness` + `npm run lint`.
- **Impact:** Phase 4, Testing Strategy (new Integration action + new Lint Check), Code Quality success criteria, and the plan's verification block were all updated.

### Question Point 3: Effort Estimate
- **Q:** `estimated_effort_hours: 16` looks high for a pure, pre-mapped deletion (rubric ≈ 4–8h). Keep or adjust?
- **User Decision:** Keep 16h — intentionally budgets for the full develop-task lifecycle (review, QA iterations, finalise).
- **Impact:** No change; rationale recorded here.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview → Rollback Plan), including Breaking Changes, Risk Assessment with probability/impact/mitigation/rollback per item, and a three-tier Rollback Plan.
- Filename `task.63.remove-cognee-integration.md` follows the `task.{n}.{kebab-name}.md` convention. Plan co-located as `task.63.plan.remove-cognee-integration.md`.
- **OKF frontmatter:** `type: task` ✅, `description` ✅, `tags` is a YAML list ✅, `status`/`priority`/`estimated_effort_hours`/`github_issue` all present.
- **Tracker linkage:** `github_issue: 312` present; verified live — issue #312 `[Task 63] Remove Cognee integration from syntact` exists and is `OPEN`. Body cross-reference link `[#312](…/issues/312)` matches frontmatter. ✅
- No unfilled placeholders (`[TBD]`, `???`, etc.) found.

No issues.

---

## 2. Technical Accuracy (Anti-Hallucination)

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every technical claim was cross-checked against the live codebase:

| Claim | Verification | Result |
|---|---|---|
| 12 files to delete exist | `test -f` on each | ✅ all 12 present |
| 14 files to modify exist | `test -f` on each | ✅ all 14 present |
| `cogneeQueryTool` registered on 6 agents | `git grep` | ✅ import + registration in all 6, at the plan's cited lines |
| No importer outside the deletion set + 6 agents + factory | `git grep` for module imports | ✅ confirmed self-contained (harness/factory/query-tool inter-imports are all within the deleted set) |
| `cogneeIngestStep` wired in factory L16 + L157 | `git grep` | ✅ exact match |
| `cogneeRecall` fragment + 3 interpolation sites | `git grep` | ✅ L107–109 fragment; call sites L218, L292, L368 |
| 3 baseline blocks in `instruction-baselines.ts` | `git grep` | ✅ L94–95, L165–166, L238–239 |
| `.claude/settings.json` 2 Cognee env vars | `git grep` | ✅ L50–51 |
| `cognee:ingest` in `package.json` | `git grep` | ✅ L23 |
| Registry row 47 present | `git grep` | ✅ L59 |
| No barrel/index re-export of cognee tools | `git grep 'index.ts'` | ✅ none |
| Repo-wide cognee references limited to documented scope | `git grep -il cognee` | ✅ only in-scope files + preserved task.47/48/49 history |

The full-repo `git grep -il cognee` returned **exactly** the in-scope set plus the deliberately-preserved historical docs (task.47 dir, incidental task.48/task.49 mentions). No CI-workflow, `.mcp.json`, or other config file references Cognee — nothing outside the plan.

No issues.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Four phases, each with explicit files, concrete per-line changes, risk levels, and independent single-commit revertibility.
- The plan reaches the level of exact line numbers, before/after snippets for prose rewrites (`setup-dev.sh` header comments, `getting-started.md` intro), and comma-placement warnings for the JSON edit — well above the "actionable without guesswork" bar.
- Deletion-before-unwiring ordering is justified (nothing outside the deleted set depends on the deleted modules once Phase 2's call sites go in the same PR).

**Effort estimate (Optional / Low):** `estimated_effort_hours: 16` diverges from a rubric estimate of ≈ 4–8h for a pure, fully-pre-mapped subtraction. **User elected to keep 16h** to budget for the full develop-task lifecycle. Non-blocking; no gate impact.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND → FIXED

### ⚠️ Important (FIXED): Verification gate did not run the cited integration guard

- **Problem:** Testing Strategy §Integration states "existing **pipeline harnesses** exercise this path," but Phase 4 and the plan operationalized verification as `npm run typecheck` + `npm test` only. Per this repo's runner setup, `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`, which **cannot load `@mastra/core`** and does **not** run `*.harness.ts` at all (those run via `npm run harness` = `node --import tsx … "src/**/*.harness.ts"`). So the integration guard the doc relied on was never actually invoked. Separately, `npm run lint` (biome) — one third of the CI `typecheck + lint + test` trio — was omitted.
- **Location:** §6 Phase 4; §8 Testing Strategy; §9 Code Quality; plan §Phase 4 verification block.
- **Fix applied (per user decision):**
  - Phase 4: run command now lists `typecheck` + `lint` + `test` + `harness` with the strip-types rationale.
  - Testing Strategy: added an Integration "Actions: run `npm run harness`…" line and a new **Lint Check** subsection.
  - Code Quality success criteria: added `npm run lint` and `npm run harness` checkboxes; split the old "full test suite" line into `npm test` + `npm run harness`.
  - Plan verification block: annotated all four commands.
- **Note:** `npm run typecheck` (tsc across the whole tree) remains the primary and sufficient guard against orphaned imports in the 6 agents + factory; the harness addition primarily proves the pipeline still *builds and runs* without the ingest step.

### Other consistency checks — PASS
- Overview / Scope / Files Summary / phases are mutually consistent; the "Untouched" list matches the preserved-history grep result.
- Byte-equivalence approach is sound: the baselines bake the `story` variant of `${f.workItemNoun}` (existing behaviour, unchanged by this task); removing all three from both sides preserves equivalence.
- Success criteria are measurable and map to the stated benefits.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risks are correctly tiered: Medium for the byte-equivalence spec (the genuine footgun — forgetting one of three baseline copies) and renumbering drift; Low for orphaned imports (typecheck-guarded).
- Each risk has probability, impact, mitigation, and rollback.
- Rollback plan is realistic and layered (immediate `git revert` of the merge; partial revert of just the instruction-template commit; forward-fix for cosmetic misses), with explicit triggers.

No issues.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **Verification gate completeness** — add `npm run harness` + `npm run lint` to Phase 4 / Testing Strategy / Code Quality. ✅ **Applied during review.**

### Consider (Optional) — 1
1. **Effort estimate** — 16h is high vs. a ~4–8h rubric for a pre-mapped deletion. ⏭ **User elected to keep 16h** (budgets for full develop-task lifecycle).

---

## Implementation Readiness Assessment

**Score:** 9.5/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 10/10
- Consistency: 9/10 (verification-gate gap, now fixed)
- Risk Management: 10/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues, the single Important finding is resolved.

---

## Next Steps

1. Perform the out-of-scope prerequisite separately if desired: uninstall the global Cognee Claude Code plugin (`/plugin uninstall cognee-memory@cognee` + `~/.claude` cleanup) — this affects every project for the user, not just syntact, and is not part of this PR.
2. Run the task via `/develop-task docs/tasks/task.63.remove-cognee-integration/task.63.remove-cognee-integration.md`, or implement phase-by-phase.
3. Gate on Phase 4: `npm run typecheck` + `npm run lint` + `npm test` + `npm run harness` + the grep sweep.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-01
- **Review Depth:** Thorough
- **Task File:** docs/tasks/task.63.remove-cognee-integration/task.63.remove-cognee-integration.md
- **Verification:** live codebase `git grep` + `test -f` sweep across all 26 in-scope files; `gh issue view 312`
