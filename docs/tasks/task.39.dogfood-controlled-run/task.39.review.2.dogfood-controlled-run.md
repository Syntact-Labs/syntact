---
id: task.39.review.2
title: "Review Report (re-review): Controlled live run of develop-task against syntact-dogfood"
type: review
task-ref: task.39.dogfood-controlled-run.md
reviewed: 2026-06-25
review-depth: thorough
supersedes: task.39.review.1.dogfood-controlled-run.md
---

# Task Review Report (Re-review): Task 39 — Controlled dogfood run

**Reviewed:** 2026-06-25
**Review Depth:** Thorough (re-verified against live codebase)
**Task Status:** planned
**Overall Assessment:** EXCELLENT — implementation-ready

> This is the second review pass. Review.1 raised one Important issue (I1 — wrong resolver citation) plus two optional refinements (O1, O2), all marked implemented on 2026-06-25. This pass confirms those fixes held and re-verifies every load-bearing claim against the current codebase.

---

## Executive Summary

Task 39 is implementation-ready. Re-verification confirms that all three review.1 recommendations were correctly applied **and** that none of the operational claims have decayed since the first pass:

- **I1 (resolver citation) — fixed and correct.** §3 and the plan now cite `classifyTaskRef` / `resolveTaskRef` in `src/mastra/pipelines/develop-task/resolve-task.ts`, with the story `classifyRef` referenced only as the analogous precedent. Verified against the source: `^task\.\d+\.` → `'dir'` (`resolve-task.ts:146`), bare-id classification (`:141`), and the spec assertions at `resolve-task.spec.ts:69` (dotted → `dir`) and `:139` (bare-id ambiguity).
- **O1 (bare-number semantics) — applied.** The plan now states the task bare-id form resolves as an exact recursive glob `**/task.{id}.*.md`, distinct from the story substring match.
- **O2 (dogfood doc note) — applied.** `docs/development/dogfood-test-repo.md:330-333` now carries a first-class task-resolution subsection.

No new issues found. The hard entry-gate dependencies are both satisfied: **task.37 and task.38 are `accepted`**, and the `harness`, `pipeline`, and `smoke:agents` npm scripts all exist.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡 (status promotion — process, not content)

**User Clarifications:** 1 (output format → comprehensive report)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT (subject to the doc's own entry gate, which is now satisfiable)

---

## Re-verification Matrix

| Claim | Source | Result |
|---|---|---|
| Approval-gate names | `pipeline/gates/approval-gates.ts:9-12,35-51` | ✅ `review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt` — exact |
| Credential env contract | `pipeline/tracker/auth/secret-backend.ts:3-4,24-32` | ✅ `CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN`/`_TRACKER_TOKEN`; non-alnum→`_` |
| CLI flags | `scripts/pipeline.ts:86-100` | ✅ `--kind/--file/--gates/--repo-url/--credentials-ref/--base-branch` (default base `develop`) |
| Task ref resolver (I1) | `pipelines/develop-task/resolve-task.ts:140-146` | ✅ dotted `task.<id>.<name>`→`'dir'`; bare-id→recursive glob |
| Resolver spec assertions | `resolve-task.spec.ts:69,139` | ✅ both line citations accurate |
| Dogfood task-resolution note (O2) | `dogfood-test-repo.md:330-333` | ✅ present and accurate |
| `pipeline/` vs `pipelines/` split | filesystem | ✅ real — gates/tracker under `pipeline/`, develop-task under `pipelines/`; doc cites each correctly |
| Entry-gate deps | task.37 / task.38 frontmatter | ✅ both `status: accepted` |
| npm scripts | `package.json:28-30` | ✅ `harness`, `pipeline`, `smoke:agents` all defined |

---

## 1. Template Structure Compliance — PASS

All required sections present; frontmatter complete (`depends_on`, `priority`, `estimated_effort_hours: 4`, `risk_level: medium`, `github_issue: 250`). Body cross-reference link present. Filenames follow convention. No placeholders.

## 2. Technical Accuracy — PASS (all claims re-verified)

No inaccuracies. The single inaccuracy from review.1 (I1) is resolved and the correction is itself correct. See the matrix above.

## 3. Implementation Plan Completeness — Complete

Exact command, env, gate selection, verbatim observation checklist, and first-class cleanup commands. O1 refinement folded in.

## 4. Consistency & Completeness — Consistent

Gate selection (`qa-clarifications,pre-finalise,on-halt`) is internally consistent with §3. Success criteria map to the live remote (branch pushed, PR vs `develop`, real `npm test`/`npm run lint`, doc → `accepted`, commit pushed). Cleanup resets the dogfood item to `ready-for-development` so it re-runs.

## 5. Risk & Rollback Assessment — Strong

Risks ranked and mitigated; rollback reversible with explicit critical/non-critical triggers; "syntact bug → separate fix task" boundary correctly drawn.

---

## Optional (process, not content)

**O3 — Status promotion.** The doc's `status:` is still `planned`, but both review passes are complete, all fixes applied, and the entry-gate dependencies are `accepted`. Consider promoting the status to reflect review-passed/ready when you're ready to execute. Non-blocking; no content change required.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (all operational claims re-verified exact)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10

**Confidence:** High. The runbook command, credentials/gates/flags, and resolver guidance are all accurate; the dependencies are green; the run will execute as written.

**Recommendation:** ✅ **READY TO IMPLEMENT.** Honour the doc's own entry gate — task.37 (`npm run harness`) and task.38 (`npm run smoke:agents -- --run`) are both `accepted`, so the gate is satisfiable. Execute under the configured supervision gates and capture the observation report.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-06-25
- **Task File:** docs/tasks/task.39.dogfood-controlled-run/task.39.dogfood-controlled-run.md
- **Supersedes:** task.39.review.1.dogfood-controlled-run.md
- **Sources consulted:** `scripts/pipeline.ts`, `pipeline/gates/approval-gates.ts`, `pipeline/tracker/auth/secret-backend.ts`, `pipelines/develop-task/resolve-task.ts` (+ `.spec.ts`), `docs/development/dogfood-test-repo.md`, `package.json`, task.37 + task.38 frontmatter.
