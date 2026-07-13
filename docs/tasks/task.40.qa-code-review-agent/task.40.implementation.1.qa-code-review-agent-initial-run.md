# Implementation Report: Diff-level code-review agent in the Mastra QA loop (pipeline parity)

**Task**: `task.40.qa-code-review-agent.md`
**Run Number**: 1
**Started**: 2026-06-25 15:00
**Status**: In Progress

---

## Summary

Initial automated pipeline run for task.40 — add an analysis-tier `qaCodeReviewAgent` to the Mastra QA loop (advisory by default, opt-in deterministic blocking) so the autonomous pipeline reaches diff-review parity with the `/qa-task` + `/qa-story` skills.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | medium |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ (mutation confirmed; item-list verify inconclusive — non-blocking) |
| Tracker Issue | #252 (GitHub) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.40.*` exists in git | Branch `feature/task.40.qa-code-review-agent` created from develop at `6cca7cb`, pushed; issue #252 commented + board → In Progress | — |
| 2. review-task | ✅ Done | `task.40.review.{N}.{name}.md` exists (or skip logged) | Clean pass — 9/10 READY; `task.40.review.1.qa-code-review-agent.md`; status promoted planned→Ready for Development; #252 commented | review: 2 Explore pre-pass agents |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Implemented all 5 phases; status → Ready for Review; 14 files (+685/-42); typecheck/biome/test/harness green (full-spine 8/8 incl. CR1/CR2). resume-run harness flaked on NFR3 timing under parallel load — passes in isolation (271ms), not a regression | loop-audit: inline (status+boxes verified) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #253 (https://github.com/Gamaroff/syntact/pull/253) → develop; commit `452a8f8` (16 files, report excluded — held aside, Step-8-bound); #252 commented + board → In Review; no leaks | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.40.qa.{N}.*.md`; `task.40.gate.{N}.*.yml`; PR comment posted | 2 cycles: cycle 1 FAIL (REL-1 — stale code-review re-block found via adversarial diff review) → qa-fix `b6cb6d7` → cycle 2 PASS (100/100). gate.2 PASS; bug.1 Closed; CR3 regression added | mapper: `.summaries/qa-traceability-matrix.md`; qa: adversarial code-review subagent |
| 7. finalise | ✅ Done | `task.40.dod.{N}.*.md`; task `status: accepted` | `/finalise` invoked (4 parallel DoD agents all PASS); `task.40.dod.1.*.md` written; status → accepted; DoD body + canonical comment on PR #253; issue #252 closed + board → Done; sprint-review-summary.md created | finalise: 4 Explore DoD agents (AC/security/compliance/docs) |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + sprint-review + QA-cycle-2 doc committed and pushed; lock removed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-25
- Phase 0a-parallel agents dispatched: tracker poller + lite-mode detector (resolver skipped — explicit file path supplied). No failures.
- PIPELINE_MODE = standard. Boolean recompute (`risk_ok ∈ {low,absent} AND phase_count<3 AND single_module`): risk_level=medium → risk_ok=false → standard. Agrees with CLI `pipeline_mode`.
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).
- Tracker: github, issue #252 (OPEN, board column "Backlog", 1 comment).
- Task status `planned` — noted; Step 2 (/review-task) will validate and update status autonomously. No user prompt.
- Q1 (branch base): **develop** — current branch; standard for standalone technical task.
- Q2 (PR target): **develop** — standard flow for technical tasks.
- qa-planning gate: skipped (auto — no prompt).
- Pre-existing uncommitted edits to task.40 docs (task.40.qa-code-review-agent.md + task.40.plan.qa-code-review-agent.md) present at startup — will be carried onto the feature branch.

### Step 2 — review-task — 2026-06-25
- review-task output: Comprehensive report — required for pipeline audit trail (auto).
- review-task Step 0a branch setup: auto-skipped (already on `feature/task.40.qa-code-review-agent`).
- Phase 1.5 pre-pass: 2 Explore agents (codebase verification + architecture alignment). Codebase: all 16 referenced seams EXIST + accurate, `implementation_status: not-started`, 0 hallucinations. Architecture: `aligned` (ADR 0001 Invariant 2 + ADR 0003 LLM-judge path; deterministic gates byte-unchanged). No blocking findings.
- Outcome: READY TO IMPLEMENT, readiness 9/10. 0 critical, 0 important, 2 optional (implementation reminders only).
- review-task Step 8.5 auto-answered: Yes, apply all critical + important fixes — but 0 to apply (clean pass).
- review-task Step 9 auto-answered: Yes, fixes complete — status promoted `planned → Ready for Development`. Added `**Review**:` note to task body.
- Review outcome comment posted to GitHub issue #252.
- Review report: docs/tasks/task.40.qa-code-review-agent/task.40.review.1.qa-code-review-agent.md

### Step 3 — develop — 2026-06-25
- Pre-develop surface map: 16 files identified (reused from Step 2 codebase-verification pre-pass — functionally identical to a dedicated Explore map, avoids redundant dispatch). Key seams: `agents/shared/analysis-outputs.ts`, `agents/shared/traceability-mapper-agent.ts` (template), `agents/model-config.ts` (`reviewModelConfig` L223), `pipeline/state/work-item-dod.ts` (`resolveLintPolicy`/`buildGateFromLintVerdict`), `pipeline/steps/lite-mode-check.ts` (`shouldRunTraceabilityMapper`), `pipeline/state/work-item-extension.ts` (`mapperContext`), `pipeline/loops/qa-loop-body-step.ts` (diff capture ~L664, mapper block ~L746, generateStructured L771+), `pipeline/loops/qa-loop-check.ts` (`isQaGateExit`), `agents/shared/qa-gate-output.ts` (`top_issues` shape, `decideGate`), `pipeline/tracker/tracker-stage-wiring.ts` (`wireQaCycleComment`), `pipeline/agents/require-agent-object.ts` (`generateStructured`/`jsonStructuredOutput`), `pipeline/gates/lint-scope.ts` (`changedLintFiles`/`DEFAULT_CHANGED_FILE_CAP`), `src/mastra/index.ts`, `pipelines/develop-task/develop-task-fullspine.harness.ts` (5 mocks today).
- Plan file found: docs/tasks/task.40.qa-code-review-agent/task.40.plan.qa-code-review-agent.md — included as implementation context for /develop.
- Always-load files: docs/architecture/concepts/coding-standards.md read + prepended to /develop context.

---

## Issues Log

- **REL-1 (QA cycle 1, HIGH, fixed `b6cb6d7`)** — cached cycle-1 code-review findings re-blocked on cycle 2+ under opt-in `codeReviewBlocking`. Fixed by gating the blocking append on a fresh run (`codeReviewRanThisCycle`).
- **Post-acceptance review hardening (`cd166c0`)** — a user-requested self-review (independent Explore reviewer + manual trace) found three further issues after the pipeline completed:
  1. **Cross-cycle cache silently broken (correctness + cost).** `codeReviewContext` was persisted by the code-review block's `setState`, but the continue-path `setState` (Step 12) re-spread the entry `state` snapshot via `resolved` and dropped it (setState replaces, not merges) — so the agent re-ran every cycle and the "cycles ≥2 reuse cache" success criterion (Risk #3 cost mitigation) was non-functional. This also revealed the original CR3 regression never reached cycle 2 (its qa-fix stub wrote an *untracked* file, which Step 8b's `git diff HEAD` ignores → cycle-1 "unfixable" HALT). Fixed by hoisting `codeReviewContext` to first-pass scope and threading it through `resolved`; CR3 stub now modifies a tracked file so the multi-cycle path is genuinely exercised (asserts code review runs exactly once + loop converges).
  2. **Dead state.** Removed the `lastCodeReview` field (vestigial after the REL-1 fresh-run guard).
  3. **Gate-verdict consistency.** The blocking append now sets `gate.gate='FAIL'` (matching the lint/test synthesized-gate precedent + `decideGate`), so a persisted gate with a high-severity issue is self-consistent.
  All re-validated: typecheck 0 · biome clean · unit 69/69 · full-spine harness 9/9.
- **Skill-parity follow-up** — after the user reinstalled the updated agent-skills, a comparison against the refreshed canonical `qa-code-review-prompt.md` found the **opt-in switch had diverged**: the `/qa-task` + `/qa-story` skills use document **frontmatter** `code_review_blocking: true`, while the pipeline used `dod-json` `codeReviewBlocking` — so the same lens had a different switch on each surface (a parity gap the task existed to prevent). Fixed: the pipeline now ALSO honours the frontmatter key (`parseCodeReviewBlockingFrontmatter`, threaded as the `resolveCodeReviewPolicy` fallback so an explicit dod-json value still wins). Also refreshed the agent instructions to mirror the canonical prompt's exact sub-categories/discipline/sort + added the `reviewed` output field. New harness scenario CR5 + unit tests. typecheck 0 · biome clean · unit 77/77 · full-spine harness 10/10.

---

## QA Iteration History

### QA Cycle 1 — 2026-06-25
**Gate Result**: FAIL (80/100)
**Issues Found**: 1 HIGH — REL-1: cached cycle-1 code-review findings re-block on cycle 2+ under opt-in `codeReviewBlocking` (cache pattern copied from the document-anchored mapper, but code review is diff-anchored) → opt-in blocking loop doesn't converge. Default advisory path byte-correct.
**Method**: adversarial Explore diff-review (dogfooding the lens this task adds) + traceability matrix (9 SCs). typecheck/biome/unit(69)/harness(8/8) all green.
**Action**: Running qa-fix (cycle 1 of 5).
**Artifacts**: `task.40.qa.1.*.md`, `task.40.gate.1.*.yml`, `task.40.bug.1.stale-code-review-reblock.md`
**Fixes Applied**: Gated the post-judge blocking append on `codeReviewRanThisCycle` (fresh-run-only) so cached findings never re-block; cached summary stays advisory for the judge preamble (cost optimization preserved). Added CR3 multi-cycle regression scenario.
**Commit**: `b6cb6d7`

### QA Cycle 2 (re-review) — 2026-06-25
**Gate Result**: PASS (100/100)
**Issues Found**: none — REL-1 verified FIXED (bug.1 → Closed).
**Verification**: typecheck 0 · biome clean · unit 69/69 · full-spine harness 9/9 (CR1/CR2/CR3). CR3 proves the opt-in blocking loop converges (code review runs once, qa-fix once, PASS exit).
**Action**: Exit QA loop → Step 7 finalise. Status → Ready for Review.
**Artifacts**: `task.40.qa.2.*.md`, `task.40.gate.2.*.yml`

---

## Completion

**Finished**: 2026-06-25
**Final Status**: Completed
**Branch**: feature/task.40.qa-code-review-agent
**PR**: #253 — https://github.com/Gamaroff/syntact/pull/253
**QA Iterations**: 2 (cycle 1 FAIL → REL-1 fix → cycle 2 PASS 100/100)
**DoD Summary**: docs/tasks/task.40.qa-code-review-agent/task.40.dod.1.qa-code-review-agent.md

### Completion Summary

Implemented `qaCodeReviewAgent` — a diff-level reviewer (advisory by default, opt-in deterministic blocking) — into the autonomous Mastra QA loop, mirroring the `traceabilityMapperAgent` integration across all 8 seams, bringing the pipeline to parity with the `/qa-task` + `/qa-story` skills. Shipped in 3 commits (`452a8f8` impl, `b6cb6d7` REL-1 fix + CR3, `a91d3e5` QA cycle-2 docs) on PR #253 → develop.

**QA: 2 cycles.** Cycle 1 used an adversarial diff-review subagent (dogfooding the exact lens this task adds) and caught a real HIGH correctness bug — **REL-1**: the code-review cache-reuse pattern was copied from the document-anchored traceability mapper, but code review is diff-anchored, so under opt-in blocking the cached cycle-1 findings re-blocked an already-fixed bug and the loop never converged. Fixed by gating the deterministic blocking append on a fresh code-review run this cycle (`codeReviewRanThisCycle`), with a CR3 multi-cycle harness regression proving convergence. Cycle 2 → PASS (100/100). This is the headline outcome: the new lens found a convergence bug in its own implementation that the document-anchored judge structurally could not.

**Notable decisions:** (1) the pure helpers `mapCodeReviewToTopIssues`/`serializeCodeReview` were placed in `analysis-outputs.ts` (zod-only) rather than co-located in the workflow step, so they remain strip-types unit-testable (project memory: `test-runner-strip-types-constraints`); (2) the full-spine harness QA judge was switched to a `cloningStub` after the in-place `gate.top_issues` append leaked across scenarios. Final validation: typecheck 0 · biome clean · unit 69/69 · full-spine harness 9/9 (one unrelated `resume-run` NFR3 timing flake under parallel load, passes in isolation).
