---
id: task.39.review.1
title: "Review Report: Controlled live run of develop-task against syntact-dogfood"
type: review
task-ref: task.39.dogfood-controlled-run.md
reviewed: 2026-06-25
review-depth: thorough
---

# Task Review Report: Task 39 — Controlled dogfood run

**Reviewed:** 2026-06-25
**Review Depth:** Thorough (verified against live codebase)
**Task Status:** planned
**Overall Assessment:** EXCELLENT (one citation fix)

> **Implementation Status**: ✅ All recommendations (I1 + O1–O2) implemented — 2026-06-25. task.39 doc + plan corrected; I1 task-resolver note also added to `docs/development/dogfood-test-repo.md`.

---

## Executive Summary

Task 39 is the strongest of the three E2E docs and is essentially implementation-ready. It correctly frames itself as the supervised single-item bridge between task.37 (stubbed wiring) and task.38 (agent contracts) and an unattended dogfood sweep, with an explicit `depends_on: task.37, task.38` and a hard entry gate. Every operationally load-bearing claim was verified exactly against the codebase: the `scripts/pipeline.ts` CLI flags, the four approval-gate names, the `CRED_<UPPER_SNAKE(ref)>_GIT/TRACKER_TOKEN` contract, the `task.1.eslint-prettier-config` dogfood item, and the `ready-for-development` non-terminal status.

The one substantive issue is a **wrong-resolver citation**: §3 and the plan's Step 5b attribute task ref-resolution to the *story* resolver (`classifyRef` / `resolve-story.ts` / the dogfood doc's story-only Step 5b), but the develop-task pipeline resolves via a **separate** `classifyTaskRef` / `resolveTaskRef` (`pipelines/develop-task/resolve-task.ts`). Critically, the *guidance* the citation supports is still correct — a bare dotted `task.1.<name>` classifies as `'dir'` and HALTs (`resolve-task.spec.ts:69`), and the Phase 2 command uses the full path, which resolves cleanly — so this misleads only someone debugging a ref HALT, it does not break the runbook.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10 (→ 9/10 after the citation fix)
**Recommendation:** ⚠️ NEEDS REVISION (one citation correction — then ready)

---

## User Decisions & Clarifications

**Q1 — How far should the resolver-citation fix reach?**
- **Decision:** Fix task.39 doc + plan **and** add a task-resolver note to `docs/development/dogfood-test-repo.md` (whose Step 5b is story-only).
- **Impact:** Resolves I1 and O2 together; future task-pipeline runs get an accurate reference instead of extrapolating from the story rules.

**Q2 — Output format.**
- **Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance — PASS

All required sections present. Frontmatter complete and notably strong: `depends_on: task.37, task.38`, `priority: High`, `estimated_effort_hours: 4`, `risk_level: medium`, `github_issue: 250`, body cross-reference link present. Filename + plan-file naming follow convention. No placeholders. The Part 3/3 framing and the explicit entry gate are exemplary.

---

## 2. Technical Accuracy — One inaccuracy (I1); everything else verified

**Verified exactly against the codebase:**
- ✅ **CLI flags** (`scripts/pipeline.ts` USAGE + arg parsing): `--kind`, `--file`, `--gates`, `--repo-url` (`PIPELINE_REPO_URL`), `--credentials-ref` (`PIPELINE_CREDENTIALS_REF`), `--base-branch` (`PIPELINE_BASE_BRANCH`, default `develop`). The Phase 2 command is correct as written.
- ✅ **Gate names** (`approval-gates.ts:9-12`): `review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt` — exact.
- ✅ **Credential env** (`tracker/auth/secret-backend.ts:3-4,31-32`): `CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN` / `_TRACKER_TOKEN`; `dogfood-bot` → `CRED_DOGFOOD_BOT_GIT_TOKEN` (non-alphanumeric → `_`) — exact.
- ✅ **Dogfood item** (`dogfood-test-repo.md:373-374`): `task.1.eslint-prettier-config` is a real standalone task that "Exercises the develop-task pipeline."
- ✅ **Status value** (`dogfood-test-repo.md:52-54`): `ready-for-development` is a valid non-terminal status **in the dogfood-repo contract** (distinct from syntact's own task-status enum — correctly scoped).

**Issue (Important — I1): task ref-resolution cites the story resolver.**
- §3 says *"…resolves the tracker … and the task ref"* and *"never the dotted `task.1.<name>` form (see the doc's Step 5b on `classifyRef`)."* The plan's Step 5b says the same via *"mirrors `classifyRef` / `resolveStoryRef` in `resolve-story.ts`."*
- **Reality:** `classifyRef`/`resolveStoryRef` live only in `pipelines/develop-story/resolve-story.ts` and are keyed to `^story\.\d+\.\d+\.`. The develop-task pipeline resolves through `classifyTaskRef` / `resolveTaskRef` in `pipelines/develop-task/resolve-task.ts` (a thin wrapper over `resolve-work-item-common`).
- **The guidance survives the correction** — `classifyTaskRef` line 146 (`/^task\.\d+\./.test(base) → 'dir'`) and `resolve-task.spec.ts:69` (`classifyTaskRef('task.8.per-role-model-config') === 'dir' // bare task dir name`) confirm a bare dotted `task.1.<name>` is treated as a directory ref and HALTs unless it's a real path. So "use full path or bare number, never the dotted form" is correct for tasks too.
- **Fix:** cite `classifyTaskRef` / `resolveTaskRef` (`resolve-task.ts`) for the task path; keep the story `classifyRef`/Step 5b reference only as the analogous story precedent.

---

## 3. Implementation Plan Completeness — Complete

Phases are concrete and actionable (exact command, env, gates, verbatim observation checklist, cleanup commands). One refinement folded in as O1 below (bare-id semantics differ between tasks and stories). The runbook is reproducible and the cleanup step is first-class.

**Optional (O1): bare-number ambiguity characterization is borrowed from the story doc.**
- §3 leans on the dogfood doc's story Step 5b, where a bare `1.1` is *substring-matched* against story filenames (so `1.1` also matches `story.1.10.*`). For **tasks**, `classifyTaskRef('1')` → `'bare-id'`, resolved as an **exact-id recursive glob** `**/task.{id}.*.md` (`resolve-task.ts:141,191-194`), not a loose substring. Ambiguity for tasks comes from multiple `task.{id}.*` docs / a registry cross-check (`resolve-task.spec.ts:139`), not from numeric-prefix overlap. Worth a one-line clarification so the bare-number fallback isn't mischaracterized.

---

## 4. Consistency & Completeness — Consistent

- Gate selection is internally consistent: §3 lists all four opt-in gates; Phase 2 deliberately uses `qa-clarifications,pre-finalise,on-halt` (omitting `review-clarifications`, sensible for a controlled run). No conflict.
- Success criteria are measurable and map to the live remote (branch pushed, PR vs `develop`, real `npm test`/`npm run lint`, doc → `accepted`, commit pushed), not just the runner exit code.
- The cleanup/repeatability loop correctly resets the dogfood item from terminal `accepted` back to `ready-for-development` so the resolver's status gate lets it re-run — a subtle correctness point the task already handles.

**Optional (O2): the dogfood doc's Step 5b is story-only.** Per Q1, add a short task-resolution subsection to `dogfood-test-repo.md` Step 5b documenting `classifyTaskRef`/`resolveTaskRef` (dotted `task.<id>.<name>` → `dir` HALT; bare-id exact glob), so task-pipeline runs have a first-class reference. _Applied._

---

## 5. Risk & Rollback Assessment — Adequate / strong

Risks are well-identified and ranked (live integration failure, token overspend, dogfood drift, leftover PR/branch). Rollback is realistic and reversible: gate-decline / Ctrl-C, then close PR + delete branch + reset status, with explicit critical vs non-critical triggers. The "syntact bug → separate fix task, do not patch here" boundary is correctly drawn and consistent with the §4 out-of-scope.

---

## Summary of Recommendations

### Should Fix (Important) — 1
1. **I1 — Correct the task ref-resolver citation.** Replace `classifyRef`/`resolveStoryRef`/`resolve-story.ts` references for the task path with `classifyTaskRef`/`resolveTaskRef` (`pipelines/develop-task/resolve-task.ts`) in §3 and plan Step 5b. The dotted-form guidance stays. _Per Q1._

### Consider (Optional) — 2
1. **O1 — Clarify bare-number semantics for tasks** (exact-id recursive glob, not story substring matching).
2. **O2 — Add a task-resolution note to `dogfood-test-repo.md` Step 5b** (currently story-only). _Per Q1 — applied._

---

## Implementation Readiness Assessment

**Score:** 8/10 (→ 9/10 after I1)

- Template Compliance: 10/10
- Technical Accuracy: 8/10 (one wrong-resolver citation; all operational claims exact)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10

**Confidence:** High. The runbook command and all credentials/gates/flags are correct, so the run will execute as written; the only fix prevents a misleading debugging trail on a ref HALT.

**Recommendation:** ⚠️ **NEEDS REVISION** — apply I1 (+ O1/O2), then READY TO IMPLEMENT. Note the doc's own entry gate: do not execute until task.37 (`npm run harness`) and task.38 (`smoke:agents --run`) are green.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-06-25
- **Task File:** docs/tasks/task.39.dogfood-controlled-run/task.39.dogfood-controlled-run.md
- **Sources consulted:** `scripts/pipeline.ts`, `pipeline/gates/approval-gates.ts`, `pipeline/tracker/auth/secret-backend.ts`, `pipelines/develop-task/resolve-task.ts` (+ `.spec.ts`), `pipelines/develop-story/resolve-story.ts`, `docs/development/dogfood-test-repo.md`, task.37 + task.38 docs.
