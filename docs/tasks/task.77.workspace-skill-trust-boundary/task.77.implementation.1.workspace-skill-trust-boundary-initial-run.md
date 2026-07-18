# Implementation Report: Trust boundary for target-repo workspace skills pulled into privileged pipeline agents

**Task**: `task.77.workspace-skill-trust-boundary.md`
**Run Number**: 1
**Started**: 2026-07-06 06:11
**Status**: Completed

---

## Summary

Establish a trust boundary on the repo-skill provider path (Control C hard gate + refined Control B firewall; A′ lockfile staged), so untrusted target repos degrade to baseline-only skills and cannot inject instructions into the six privileged skill-carrying pipeline agents.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (frontmatter has no `risk_level`) |
| Pipeline mode | lite (CLI: risk absent, phase_count 0, single_module) |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.77.*` exists in git | Pre-existing branch at develop HEAD (a1cbed9); develop is ancestor; lock written; #347 → In Progress | — |
| 2. review-task | ✅ Done | `task.77.review.2.pipeline-readiness.md` | READY TO IMPLEMENT 9/10; 0 crit/0 imp/3 opt; pre-pass verified all code claims; status Planned→In Progress | `.summaries/review2-prepass.json` |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Phases 1–3 implemented (C+B+scenario defaults); Phase 4 deferred; 14 files changed. All green: typecheck, lint, spec 1476/1476, harness 60/60, byte-lock 15/15 | `.summaries/review2-prepass.json` (pre-develop map in Decisions Log) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #351 → develop (commit f0475e1); issue #347 commented; board → In Review; no scope leak; report held aside + restored | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.77.qa.1.pipeline-readiness.md`; `task.77.gate.1.pipeline-readiness.yml`; PR comment posted | Cycle 1 = **PASS** (100/100), 0 fix cycles. Step 3b code review: 0 bugs, 2 advisory cleanups. Gate PASS → exit loop → Step 7 | code-review subagent (Step 3b) |
| 7. finalise | ✅ Done | `task.77.dod.1.pipeline-readiness.md`; task `status: accepted` | 4 parallel DoD agents all PASS; ACCEPTED; DoD body + canonical summary → PR #351; issue #347 CLOSED; board → Done; sprint-review-summary.md created | 4 DoD Explore subagents |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final `docs(task.77)` commit + push; lock removed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-06
- Feature branch base: develop — standard task convention (feature/task.* from develop); user-confirmed via AskUserQuestion Q1.
- PR target branch: develop — standard task convention; user-confirmed via AskUserQuestion Q2.
- qa-planning gate: skipped (auto — no prompt).
- Phase 0 agents dispatched: tracker poller ✅, lite-mode detector ✅ (resolver skipped — path already supplied).
- PIPELINE_MODE=lite — CLI decision (risk_level absent, phase_count 0, single_module true); boolean recompute agrees. Note: security-hardening task touching production pipeline code; lite mode trims Step 5 QA depth only. Proceeding per protocol (CLI authoritative, no prose re-derivation).
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).
- Tracker: GitHub issue #347 OPEN, board column "Backlog", 1 comment.
- Task status `planned` — noted; Step 2 review-task will validate and update autonomously (no user prompt per status table).

### Step 2 — review-task — 2026-07-06
- Output format: Comprehensive report (auto — pipeline audit trail).
- Step 0a branch setup: auto-skipped (already on `feature/task.77.*`).
- Pre-pass dispatched 2 Explore agents (architecture alignment + codebase status), both in parallel. Results in `.summaries/review2-prepass.json`.
  - Architecture: **aligned** — every code claim verified to the line (skill-tools.ts:39-57/135-142/66-105/107-128; skill-adapter.ts:44-47/35-43; six agents; ADRs 0001-0004 exist).
  - Codebase: **not-started** — all 5 deliverables unbuilt; `skillTrust` zero hits outside doc.
- Outcome: **READY TO IMPLEMENT**, 9/10, 0 critical / 0 important / 3 optional.
- Step 8.5 auto-answered: Yes, apply all critical + important fixes — none critical/important; applied 3 optional clarifications (spec-is-new + harness IV1-IV3 must be updated; Phase 1 threading-site note).
- Step 9 auto-answered: Yes, fixes complete. Status promoted **Planned → In Progress** (NOT "Ready for Development" — that value is unmapped in `scripts/registry-sync.ts:normaliseTaskStatus` and throws, breaking `sync-registry --check`; `in progress` is the registry-valid forward state). `updated:` bumped to 2026-07-06.
- Step 10: review outcome comment posted to GitHub issue #347.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

- **Stop-hook misfire (Step 2):** the `Stop` hook fired during a legitimate in-flight wait for the two background pre-pass agents and tried to force Step 2→3. Advancing would have run `/develop` against an un-promoted (still `Planned`) task with no review report. Declined the premature advance; completed review-task properly (report + status promotion + tracker comment) before advancing. Pipeline integrity preserved.

---

## (Step 3 context)

### Pre-develop surface map: 12 files identified in src/mastra/pipeline + pipelines + scripts/e2e
Core edit sites (Phases 1–3):
- `src/mastra/pipeline/tools/skill-tools.ts` — gate repo provider in `resolveRunSkills` (:39-57, read `requestContext.get('skillTrust')`); append firewall wording to `workspaceSkillInstructionFragment` (:135-142, appended — no byte-lock impact).
- `src/mastra/pipeline/tools/skill-adapter.ts` — `adaptWorkspaceSkills` `get`/`readFile` boundary-token wrap (trusted path).
- `src/mastra/pipelines/develop-task/input-schema.ts:11` + `develop-story/input-schema.ts:13` — add `skillTrust: z.enum(['trusted','untrusted']).default('untrusted')`.
- `src/mastra/pipeline/state/work-item-extension.ts:29` — state mirror field.
- `src/mastra/pipeline/workspace/steps/parse-repo-url-step.ts:50-51` — seed run-input→state (next to `codeReviewBlocking`).
- `src/mastra/pipeline/workspace/steps/bind-sandbox-step.ts:56-58` — `requestContext.set('skillTrust', state.skillTrust)` next to `set('workspace', …)`.
- `scripts/e2e/run-e2e-live.ts:266-277` + `scripts/pipeline.ts:118-127` — set `skillTrust: 'trusted'` for dogfood/self-owned scenarios.
Tests:
- NEW `src/mastra/pipeline/tools/skill-tools.spec.ts` (strip-types-safe; stub requestContext) — baseline-only when untrusted/unset, repo included when trusted, nonce-delimited bodies.
- Extend `src/mastra/pipeline/tools/skill-tools.harness.ts` — update IV1–IV3 (`providers.length===2`, `source==='repo'`) for the trusted path; add untrusted vector asserting repo provider dropped.
- Note: six agent files (`src/mastra/agents/{develop-story,develop-task}/…`) are *consumers* of the appended fragment — no agent edits needed.
- Plan file found: `task.77.plan.workspace-skill-trust-boundary.md` — included as implementation context for /develop (has exact per-phase code snippets).
- **Scope decision:** implement Phases 1–3 (Control C gate + Control B firewall/delimiting + scenario defaults + tests). Phase 4 (A′ lockfile) DEFERRED per the plan's "keep out of initial ship if C+B sufficient" — success criteria are satisfied by C+B; land the hash-gate seam as a follow-up. Recorded as autonomous default.
- Always-load: `docs/architecture/concepts/coding-standards.md` read (ESM/named-exports/kebab/zod; type-strip-safe pure modules; `generateStructured`/`jsonStructuredOutput`; additive `index.ts` registration).

### Step 3 — develop — 2026-07-06
- Greenfield (pre-pass confirmed nothing pre-implemented). CALLER_MODE=orchestrated.
- **Key design decision (strip-types constraint):** `skill-tools.ts` imports `createTool` (runtime `@mastra/core`), so a `.spec.ts` importing `resolveRunSkills` cannot load under `--experimental-strip-types`. Extracted the security-critical decision logic into the pure `@mastra/core`-free `skill-ops.ts`: `isRepoSkillTrusted` (Control C fail-closed gate) + `wrapUntrustedSkillBody` (Control B delimiting). `skill-tools.spec.ts` (new, strip-safe) unit-tests those; the harness covers full `resolveRunSkills` wiring (IV9/IV10).
- **Nonce design:** per-run `crypto.randomUUID()` seeded in `bind-sandbox-step` onto `requestContext.skillNonce`, beside `skillTrust`. `resolveRunSkills` reads both; `adaptWorkspaceSkills(skills, 'repo', { nonce })` wraps `get` + `readFile` bodies. Baseline provider passes no nonce (verbatim, trusted host content).
- **Threading (Phase 1):** `skillTrust` added to `develop-task`/`develop-story`/neutral input schemas (default `'untrusted'`) → `parse-repo-url-step` seeds `state.skillTrust` → `bind-sandbox-step` sets `requestContext`. State field appended LAST in `work-item-extension.ts` (CR2 snapshot order).
- **Phase 3 scenario defaults:** `run-e2e-live.ts` dogfood task+story → `skillTrust: 'trusted'`; `scripts/pipeline.ts` → opt-in `--trust-repo` flag (default fail-closed).
- **Phase 4 (A′ lockfile) DEFERRED** per ratified "ship C+B first". Seam left: `AdaptWorkspaceSkillsOptions.lock?: ReadonlyMap<string,string>` (unused) so the hash-gate drops in without a signature change. Recorded as autonomous default (matches task §6 + plan).
- Six skill-carrying agents auto-inherit the refined firewall fragment (all append `+ workspaceSkillInstructionFragment` — no agent edits). Verified.
- Validation: `npm run typecheck` clean; `biome lint` clean (1 pre-existing info on untouched code); `npm test` 1476/1476; `npm run harness` 60/60 (skill-tools IV1–IV10 incl. new untrusted + delimiting vectors); `instruction-templates.spec.ts` 15/15 (byte-locks intact).
- Files changed (14): skill-ops.ts, skill-tools.ts, skill-adapter.ts, skill-tools.spec.ts (new), skill-tools.harness.ts, input-schema.ts ×3, work-item-extension.ts, parse-repo-url-step.ts, bind-sandbox-step.ts, input-schema.spec.ts ×2, run-e2e-live.ts, pipeline.ts.
- Development completion comment posted to GitHub issue #347.

### Step 4 — create-pr — 2026-07-06
- SCOPE_PATHS: work-item dir + src/mastra/pipeline/{tools,state,workspace/steps} + src/mastra/pipelines/{develop-task,develop-story} + scripts. Staged precisely via `git add -- <scope>` (NOT `git add -u`, which would have grabbed the out-of-scope `docs/testing/live-trend.jsonl`).
- Pre-flight: implementation report held aside (excluded from PR commit; restored after). No out-of-scope untracked files.
- Commit `f0475e1` (single cohesive feat, issue ref #347). Leak check clean — all committed files in scope; live-trend.jsonl not committed.
- PR **#351** → develop; `--base develop --issue 347` pre-supplied (no interactive prompt). PR body composed directly (Closes #347).
- Issue #347 commented ("PR opened — #351"); board → In Review; lock `pr_url` updated.
- Review outcome comment posted to {TRACKER} issue: GitHub #347.

---

## QA Iteration History

### QA Cycle 1 — 2026-07-06
**Gate Result**: PASS (quality 100/100)
**Issues Found**: none (HIGH 0 / MEDIUM 0 / LOW 0)
**Step 3b code review**: 0 correctness bugs; 2 advisory cleanups (duplicated `skillTrust` zod block across 3 schemas — mirrors existing `codeReviewBlocking`; unconditional `skillNonce` read). Neither blocking; `code_review_blocking=true` promotes only high-confidence bugs, of which there were none.
**NFR**: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS.
**Action**: Proceeding to finalise (Step 7) — gate PASS, no qa-fix needed. Lite mode (direct tools + one Step 3b subagent).
**Decisions Log**: QA cycle 1 result comment posted to GitHub issue #347; PR #351 QA comment posted. Board already In Review (Step 4).

### Step 7 — finalise — 2026-07-06
- Task completed. `/finalise` invoked (not inlined). 4 parallel DoD Explore subagents (success-criteria, security, compliance, docs) — **all PASS**.
- Decision: **ACCEPTED**. QA gate PASS 100/100 + adversarial code review 0 bugs substitutes for a formal GitHub review (autonomous pipeline — no human reviewer; pr_review_decision empty by design).
- DoD summary: docs/tasks/task.77.workspace-skill-trust-boundary/task.77.dod.1.pipeline-readiness.md.
- DoD body posted to PR #351; canonical summary comment posted (idempotent marker).
- Document link re-point: no branch segment matched (unchanged; doc lands on develop after merge).
- GitHub Issue #347 — comment posted; close: CLOSED ✅ (verified via `gh issue view --json state`).
- GitHub Issue #347 — board: Done ✅.
- Status: ready for review → accepted (frontmatter + body); completed_date 2026-07-06; pr_number 351 added. `accepted` is registry-valid (`normaliseTaskStatus` → ✅ Completed).
- Sprint Review summary: docs/tasks/task.77.workspace-skill-trust-boundary/sprint-review-summary.md.

---

## Completion

**Finished:** 2026-07-06 07:06
**Final Status:** Completed
**Branch:** feature/task.77.workspace-skill-trust-boundary
**PR:** [#351](https://github.com/Gamaroff/syntact/pull/351) → develop
**QA Iterations:** 1 (PASS on cycle 1, 0 fix cycles)
**DoD Summary:** docs/tasks/task.77.workspace-skill-trust-boundary/task.77.dod.1.pipeline-readiness.md

### Completion Summary

Implemented task.77's trust boundary for target-repo workspace skills across Phases 1–3: **Control C** (fail-closed `resolveRunSkills` gate — repo skills omitted unless `skillTrust: 'trusted'`, decision in the pure `isRepoSkillTrusted`), **Control B** (per-run unforgeable boundary-token delimiting via `wrapUntrustedSkillBody` + a scoped-authority firewall fragment inherited by all six skill-carrying agents), and the trust plumbing (run-input → state → requestContext + `crypto.randomUUID()` nonce) with dogfood scenarios defaulted to `trusted` and an opt-in `--trust-repo` CLI seam. Phase 4 (A′ skill lockfile) deferred by the ratified "ship C+B first" plan, with the seam left via `AdaptWorkspaceSkillsOptions.lock`.

**QA:** 1 cycle, PASS on the first review (100/100), 0 fix cycles. Adversarial Step 3b code review found 0 correctness bugs. All four finalise DoD subagents returned PASS → task ACCEPTED.

**Notable decisions:** (1) Extracted the security-critical decision logic into the pure `@mastra/core`-free `skill-ops.ts` so it loads + unit-tests under `--experimental-strip-types` (a plain `skill-tools.spec.ts` importing `resolveRunSkills` cannot, because `skill-tools.ts` pulls `createTool`). (2) Promoted status via registry-valid vocabulary throughout (`in progress` / `ready for review` / `accepted`; never the unmapped "Ready for Development"). (3) Renamed `task.77.blast-radius-audit.md` → `task.77.audit.blast-radius.md` because the plain-slug name collided with `sync-registry`'s main-task-file pattern and shadowed the real task doc (surfaced when adding the task.77 registry row). (4) Declined two Stop-hook mis-fires that tried to force step advances while background pre-pass/QA subagents were legitimately in flight — completed each step properly before advancing, preserving pipeline integrity.
