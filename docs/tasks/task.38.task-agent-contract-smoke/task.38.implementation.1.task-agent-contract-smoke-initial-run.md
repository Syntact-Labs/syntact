# Implementation Report: Live agent-contract smoke for the develop-task agents

**Task**: `task.38.task-agent-contract-smoke.md`
**Run Number**: 1
**Started**: 2026-06-25 18:51
**Status**: In Progress

---

## Summary

Add `scripts/agent-contract-smoke.ts` — a guarded, token-spending smoke runner that calls each of the six develop-task role agents through the production `generateStructured` wrapper and asserts schema-valid structured output on the configured model tier.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | feature/task.38.review-seed-fix |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | medium |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | Backlog → In Progress (set in Step 1) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.38.*` exists in git | Branch `feature/task.38.task-agent-contract-smoke` created from `feature/task.38.review-seed-fix` at `cf9d6b0`; pushed; doc-review fixes carried forward. Issue #249 → In Progress. | — |
| 2. review-task | ✅ Done | `task.38.review.{N}.{name}.md` exists (or skip logged) | review.4 written. READY TO IMPLEMENT (10/10). All concrete claims codebase-verified. Status `planned` → `Ready for Development`. 0 critical/important, 1 optional (finalise also uses maxSteps:50). | Claim-verify + arch-align Explore agents (inline) |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 1 iteration. Added scripts/agent-contract-smoke.ts + smoke:agents script + dogfood-doc ref. typecheck/lint/format clean; guard zero-spend verified. Live smoke 6/6 PASS on configured DeepSeek tier (first-shot, no fallback). All phases + success criteria ticked; status → Ready for Review. | Surface map reused from Step 2 verification |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #255 → develop. Scope-staged commit `9aa482a` (impl report held aside). Issue #249 commented + board → In Review. No leaks. | prBodySummariser skipped (body authored directly) |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.38.qa.{N}.*.md`; `task.38.gate.{N}.*.yml`; PR comment posted | Cycle 1: Gate PASS (100/100) — clean, no qa-fix needed. gate.1 + qa.1 written. Full suite 1119/1119; 0 issues; 0 code-review findings. PR + issue commented. | traceability mapper + Step 3b code review (inline) |
| 7. finalise | ✅ Done | `task.38.dod.{N}.*.md`; task `status: accepted` | DoD ACCEPTED. dod.1 + sprint-review-summary written; status → accepted (frontmatter + body). DoD body posted to PR #255; issue #249 commented + closed (confirmed CLOSED); board → Done. | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final commit `9ffe752` (QA + finalise artifacts + finalised report). Pushed; lock removed. | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-25
- Feature branch base: feature/task.38.review-seed-fix — user-selected (Q1). Current branch has 0 commits vs develop; carries uncommitted doc-review fixes (review.3 + applied corrections) forward into the implementation branch.
- PR target branch: develop — user-selected (Q2).
- qa-planning gate: skipped (auto — no prompt).
- Phase 0 fan-out: tracker poller + lite-mode detector dispatched (resolver skipped — file known). Both returned.
- PIPELINE_MODE: standard (boolean recompute: risk_level=medium → risk_ok=false → standard; agrees with CLI `pipeline_mode`).
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).
- Tracker: github, issue #249 (OPEN, board column Backlog).
- Pre-existing review files (review.1, review.2, review.3) present; task readiness recorded as 10/10 per task header. Step 2 (review-task) re-validated.

### Step 2 — review-task — 2026-06-25
- review-task output: Comprehensive report (auto — pipeline audit trail). Step 0a branch setup auto-skipped (already on feature/task.38.*).
- Review report: task.38.review.4.task-agent-contract-smoke.md (readiness 10/10, READY TO IMPLEMENT).
- Codebase verification (anti-hallucination): all 6 claim groups VERIFIED — agent/schema exports, generateStructured signature, model tiers, repoRoot throw-without-workingDir (L24-28 exact string), maxSteps:50 gotcha (develop-loop-body-step.ts L344-349), scripts/pipeline.ts invocation. Smoke artifacts NOT FOUND (correct — to be created). qaCodeReviewAgent (task.40) exists, review-tier, schema qaCodeReviewOutputSchema.
- Architecture alignment pre-pass: aligned — no drift/conflict.
- review-task Step 8.5 auto-answered: Yes, apply all critical + important fixes — none existed to apply (0 critical, 0 important).
- review-task Step 9 auto-answered: Yes, fixes complete — promoted Planned → Ready for Development.
- Optional finding (non-blocking): finalise-step.ts (review-tier) also passes maxSteps:50; implementer should mirror generate options per-step, not assume code-tier-only.
- Review outcome comment posted to GitHub issue #249.

### Step 3 — develop — 2026-06-25
- Pre-develop surface map: reused the Step 2 verification agent's line-accurate map (12 files: 6 agent modules under src/mastra/agents/develop-task/, require-agent-object.ts, model-config.ts, repo-root.ts, develop-loop-body-step.ts, qa-loop-body-step.ts, create-pr-step.ts, finalise-step.ts, commit-step.ts, scripts/pipeline.ts). No separate Explore dispatch needed — claim verification already mapped the exact surface.
- Plan file found: task.38.plan.task-agent-contract-smoke.md — included as implementation context for /develop (code-level guide for all 3 phases).
- Always-load files: docs/architecture/concepts/coding-standards.md read and passed to /develop.
- Convention note passed to /develop: scripts/ files run via tsx and DO carry .ts extensions on relative imports (per scripts/pipeline.ts), unlike src/ (bundler, no extensions).
- Deliverables: scripts/agent-contract-smoke.ts (new); package.json smoke:agents script; docs/development/dogfood-test-repo.md pre-dogfood gate reference.
- Static gates: tsc --noEmit clean; biome lint clean; biome format clean.
- Guard: bare `npm run smoke:agents` prints usage, exits 0 — zero spend (verified).
- One typecheck fix during dev: widened ZodTypeAny schema field made safeParse return unknown (unassignable to generateStructured's SafeParseable bound) → resolved via generic `contractRun<O extends object>` keeping each schema concrete at the call.
- **Tier matrix (Testing Strategy §8) — configured tier is DeepSeek** (`.env` MODEL_TIER_* → deepseek/deepseek-v4-flash + deepseek-v4-pro — the fence-prone family this smoke targets):
  | agent | tier | model | result | fallback |
  |-------|------|-------|--------|----------|
  | review | review | deepseek/deepseek-v4-flash | PASS | no |
  | develop | code | deepseek/deepseek-v4-pro | PASS | no |
  | qa | review | deepseek/deepseek-v4-flash | PASS | no |
  | qaFix | code | deepseek/deepseek-v4-pro | PASS | no |
  | finalise | review | deepseek/deepseek-v4-flash | PASS | no |
  | commit | analysis | deepseek/deepseek-v4-flash | PASS | no |
  **6/6 PASS, 0 FAIL, zero fence-fallback — first-shot schema-valid output on every agent.** (Gemini-default + OpenModel second run not executed — the configured tier already exercises a reasoning model; a follow-up tier-swap run is on-demand.)
- Development-complete comment posted to GitHub issue #249.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-06-25
**Gate Result**: PASS (quality score 100/100)
**Issues Found**: none (HIGH 0, MEDIUM 0, LOW 0)
**Evidence**: full suite 1119/1119 pass (no regressions); typecheck/lint/format clean; live `smoke:agents --run` 6/6 agents PASS first-shot on configured DeepSeek tier; Step 3b code review 0 findings; 3/3 phases verified; 9/9 success criteria met; all NFRs PASS.
**Action**: Proceeding to finalise (clean PASS — no qa-fix cycle).
**Artifacts**: task.38.gate.1.task-agent-contract-smoke.yml, task.38.qa.1.task-agent-contract-smoke.md, .summaries/qa-traceability-matrix.md.

---

## Completion

**Finished:** 2026-06-25 19:40
**Final Status:** Completed
**Branch:** feature/task.38.task-agent-contract-smoke
**PR:** #255 — https://github.com/Gamaroff/syntact/pull/255
**QA Iterations:** 1 (clean PASS on cycle 1 — no qa-fix needed)
**DoD Summary:** docs/tasks/task.38.task-agent-contract-smoke/task.38.dod.1.task-agent-contract-smoke.md

### Completion Summary

Implemented `scripts/agent-contract-smoke.ts` (+ `smoke:agents` npm script + a pre-dogfood-gate reference in `docs/development/dogfood-test-repo.md`): a guarded, token-spending smoke runner that drives the six develop-task role agents (and, behind `--helpers`, the five analysis-tier helpers) through the production `generateStructured` wrapper and asserts schema-valid structured output on the configured model tier. Guard-first design keeps a bare invocation at zero spend; a throwaway `mkdtempSync` working dir lets the tool-bearing agents' `repoRoot` resolve; generate options mirror each real step (`maxSteps: 50` for `develop`/`qaFix`/`finalise`); a pre-flight config check distinguishes a missing credential (CONFIG ERROR, exit 2) from a contract FAIL. Notable decisions: reused the Step 2 verification agent's line-accurate surface map (no separate Explore dispatch); resolved one typecheck issue by keeping each schema concrete through a generic `contractRun<O extends object>` helper; ran the live `--run` matrix because credentials were configured — **6/6 agents PASS first-shot, zero fence-fallback, on the configured DeepSeek tier** (the exact fence-prone family the smoke guards against). QA: 1 cycle, clean PASS (100/100) — full suite 1119/1119, 0 issues, 0 code-review findings. Single review-fix wrinkle handled cleanly: the pre-existing `feature/task.38.review-seed-fix` branch's uncommitted doc-review fixes were carried forward into the implementation branch.
