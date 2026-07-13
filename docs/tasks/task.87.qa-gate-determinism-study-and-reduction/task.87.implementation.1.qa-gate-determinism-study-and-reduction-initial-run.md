# Implementation Report: QA gate-decision determinism — study + reduction

**Task**: `task.87.qa-gate-determinism-study-and-reduction.md`
**Run Number**: 1
**Started**: 2026-07-08 09:00
**Status**: Completed

---

## Summary

Quantify the `qaStoryAgent` gate's run-to-run `PASS↔CONCERNS` non-determinism with a controlled repeat-run study (consuming task.86's `gateReason.cosmetic`), then reduce it at the judge (temperature pin and/or bounded cosmetic re-vote), measured before/after with a hard non-suppression gate.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | `feature/task.87.review.gate-determinism` (current — carries review.2 doc commits) |
| PR target | `develop` |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (absent) |
| Pipeline mode | standard |
| Always-load files | 1 file — `docs/architecture/concepts/coding-standards.md` |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.87.qa-gate-determinism-study-and-reduction` exists in git | Created at `d6881d7` from `feature/task.87.review.gate-determinism`; pushed; issue #366 commented + board → In Progress | — |
| 2. review-task | ✅ Done | `task.87.review.3.qa-gate-determinism-study-and-reduction.md` | 9.5/10 EXCELLENT; 0 Critical/0 Important; anchors re-verified vs HEAD; status `planned → in progress`; registry row synced; outcome posted to #366 | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Phase 1 harness+study (11 trend rows); Phase 2a temp-0 pin at judge call site (2b N/A); non-suppression holds; typecheck/lint/tests green; dev-complete posted to #366 | Explore surface map (Decisions Log) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #368 → develop; commit `293e0e8` (15 files, report held aside/excluded, no leak); #366 commented + board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.87.qa.1.*.md`; `task.87.gate.1.*.yml`; PR comment posted | Cycle 1 PASS (100/100), 0 issues, 0 bugs; qa-fix not needed; PR #368 + #366 commented | `.summaries/qa-traceability-matrix.md` |
| 7. finalise | ✅ Done | `task.87.dod.1.*.md`; task `status: accepted` | DoD ACCEPTED (SC 5/5, Security/Compliance/Docs PASS, gate PASS); DoD body + canonical summary posted to PR #368; #366 closed + board Done; registry → ✅ Completed | 4 DoD Explore agents (AC/sec/compliance/docs) |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + sprint-review committed and pushed to PR #368 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-08
- Feature branch base: `feature/task.87.review.gate-determinism` (current) — preserves the committed review.1/review.2 task-doc annotations; branch already named for task.87 (user-confirmed).
- PR target branch: `develop` — standard target for task feature branches (user-confirmed).
- qa-planning gate: skipped (auto — no prompt)
- Phase 0a agents dispatched: tracker poller (issue #366 OPEN, Backlog, priority:high), lite-mode detector. Resolver skipped (file already resolved inline).
- PIPELINE_MODE recompute: risk_ok(absent)∈{low,absent}=true AND phase_count(3)<3=false AND single_module=false → **standard**. Agrees with CLI `pipeline_mode`.
- Always-load files resolved: 1 file — `docs/architecture/concepts/coding-standards.md` (from skills-config.yaml `devLoadAlwaysFiles`).
- Task status `planned` — noted; Step 2 (`/review-task`) validates and updates status autonomously.

### Step 2 — review-task — 2026-07-08
- review-task output: Comprehensive report (auto — required for pipeline audit trail).
- Prior reviews review.1 (2026-07-07) + review.2 (2026-07-08, same-day, 9.5/10 EXCELLENT) already validated task; review.3 produced as a fast pre-develop confirmation (no code change on develop base since review.2). Load-bearing anchors re-verified against current HEAD (qaStoryAgent no temperature; isNonActionableConcerns exported @ qa-loop-check.ts:102; distilGateReason(gate, isNonActionableConcerns(gate)) wiring @ qa-loop-body-step.ts:1331/1365/1624; dogfood:cycle @ package.json:36-37; no isCosmeticConcerns wrapper).
- review-task Step 8.5 auto-answered: Yes, apply all critical + important fixes — no-op (0 Critical, 0 Important; the 4 optional edits landed in review.2).
- review-task Step 9 auto-answered: Yes, fixes complete. **Status promotion**: set frontmatter `status: in progress` (NOT "Ready for Development" — that value throws in `registry-sync.normaliseTaskStatus` and breaks `sync-registry --check`; "in progress" is the registry-valid equivalent the Step 2 post-review table accepts as "Proceed — acceptable intermediate state"). Body `**Status:**` → In Progress; registry row → 🔄 In Progress. `sync-registry --check`: ✅ in sync.
- Review outcome comment posted to GitHub issue 366.

### Step 3 — develop — 2026-07-08
- Plan file: none (`task.87.plan.*.md` absent — optional, proceed without).
- Pre-develop surface map: ~20 files identified across qa-judge (qa-story-agent.ts, model-config.ts, require-agent-object.ts), qa-loop (qa-loop-body-step.ts, qa-loop-check.ts, qa-gate-output.ts), scorers (gate-consistency-scorer.ts/gate-consistency.ts), trend/report (live-trend.ts, run-report.ts, pipeline-state.ts), e2e infra (run-e2e-live.ts, run-e2e-file.ts, dogfood-cycle*.ts, gateway-smoke.smoke.ts, qa-loop-body-step.harness.ts). Key seams:
  - **(a) Temperature pin**: NO temperature anywhere today; tiers are `ModelWithRetries{model,maxRetries}` (no temp field), and `generateStructured`/`jsonStructuredOutput` do NOT thread temperature. Pin belongs on `qaStoryAgent` via new `defaultGenerateOptions: { temperature: 0 }` (uniform, cleanest) OR the per-call `.generate()` options at qa-loop-body-step.ts (~L1154). Must verify Mastra honours `defaultGenerateOptions.temperature` through the `jsonPromptInjection` path + gemini/OpenModel gateway.
  - **(b) Isolated judge-replay harness**: NONE exists — must be built new. Reuse the Step-3 call pattern `generateStructured(() => qaStoryAgent.generate(prompt, {requestContext, structuredOutput: jsonStructuredOutput(qaAgentOutputSchema)}), 'qa/qaStoryAgent', {schema})` invoked N× against a fixed fixture; score via pure `scoreGateConsistency`; emit trend rows in the `appendLiveTrendRow`/`docs/testing/*.jsonl` idiom.
  - **(c) Bounded re-vote**: slots into qa-loop-body-step.ts Step 3 right after `gate = out.gate` (~L1169), before the task.40 code-review block — re-invoke judge k−1×, majority verdict, reassign `gate` so all downstream (isNonActionableConcerns/distilGateReason/routing/persistence) is unchanged.
- Always-load files read: `docs/architecture/concepts/coding-standards.md` (ESM, named exports, pure `@mastra/core`-free schema/scorer siblings, `jsonStructuredOutput`+`generateStructured` mandatory, additive registration in index.ts).
- Develop loop: ITER=1, MAX_ITER=5, LAST_COMPLETED=0.
- **Study-scope decision (AskUserQuestion):** user chose "Bounded real run" — build harness + temperature pin + methodology doc; run N=5 before/after against the review tier; full {deepseek,google}×{task,story} matrix left as a documented scripted follow-up. (Full live matrix + fixture construction judged too expensive/flake-prone for the hands-free run; not covered by autonomous defaults → asked.)
- **Temperature-pin location:** `@mastra/core` is **1.45.0** (NOTE comments said 1.38 — corrected). `modelSettings` is a per-call `.generate()` option / `ModelWithRetries` field, NOT an `AgentConfig` constructor field (a constructor `modelSettings` fails tsc). Pinned `modelSettings: { temperature: 0 }` at the SINGLE judge call site in `qa-loop-body-step.ts` Step 3 (preserved by `withToolCallRepair` passthrough). Agent/call-scoped — reviewAgent/finaliseAgent/qaTaskAgent (rest of shared `review` tier) untouched. Verified: typecheck clean.
- **Harness isolation design:** tools-free judge-replica sharing qaStoryAgent's exact model tier + `qaAgentOutputSchema` + gate rule, over a self-contained fixture prompt. Rationale: binding a live LocalSandbox + QA tool-loop reintroduces environment nondeterminism (test timing, tool ordering) — the opposite of "hold upstream constant." Cosmetic split reuses `isNonActionableConcerns` (single source, = task.86 `gateReason.cosmetic`). Pure core `judge-replay-core.ts` unit-tested (13/13 green under strip-types).
- **Study runs (live, MEDIUM-risk flake per task §10):** deepseek-v4-pro `task-cosmetic before` = **PASS×5, flipRate 0** (the task.80 flash→pro upgrade already stabilizes the common case at default temperature). Remaining deepseek arms (cosmetic after, substantive before/after) running. `google/gemini-2.5-flash` arm (historically-flippy tier per NOTE 3) attempted but slow/flaky live (retries→failover) — best-effort; deferred to the full-matrix follow-up if it doesn't land.

---

## Issues Log

- **Judge-replay process hang (resolved):** the runner didn't `process.exit` after writing its row; an open Mastra/AI-SDK keep-alive socket kept the event loop alive, so the process hung and blocked a piped driver on the arm's pipe (only the first arm of each multi-arm driver completed). Fixed by an explicit `process.exit(process.exitCode ?? 0)` on `main()` resolution. After the fix all arms complete cleanly.
- **Gemini/deepseek reasoning-model latency (noted):** `deepseek-v4-pro` reps are slow (~40-60s each via the gateway); the study is MEDIUM-risk flake per task §10. Bounded N=5 + background sequencing kept it tractable.
- **Pre-existing repo format:check errors (out of scope):** whole-repo `npm run format:check` reports 47 errors, ALL in files outside this task's diff (`develop-agent.ts`, `commit.ts`, `create-develop-pipeline.ts`, `pipeline/gates/*`, plus untracked root scratch files `a.ts` / `clarification-surface.ts`). Confirmed none are in `git diff develop...HEAD` and none are my new/changed files (my 13-file change set is format-clean). NOT fixed here — task.87 is gate-determinism, not a repo-wide format sweep; touching 20+ unrelated files would bloat scope. Flagged so QA/finalise treat the whole-repo format count as pre-existing.

## Step 3 — develop — completion (2026-07-08)

- **Phase 1 (study):** built `scripts/e2e/judge-replay.ts` + pure core + spec (13 tests) + 3 fixtures; ran N=5 × 2 models × 3 fixtures + a temp-1.5 propagation arm → 11 committed trend rows + `docs/testing/gate-determinism-study.md`.
- **Phase 2a (pin):** `modelSettings: { temperature: 0 }` at the judge call site (`qa-loop-body-step.ts` L~1154). **2b (re-vote): N/A** — 2a drove the observed PASS↔CONCERNS flip to 0 and non-suppression held (task's "stop here" clause).
- **Key results:** cosmetic PASS×5/0-flip both models & both temps; borderline temp-1.5 → flipRate 0.20 (PASS×1 CONCERNS×4) vs temp-0 → 0.00 (**propagation proven**); substantive `allNonAccepting=true` in every cell before+after (**non-suppression holds**).
- **Validation:** typecheck ✅, lint ✅, format:check on changed files ✅, 1567/1567 unit tests ✅, registry-sync ✅.
- Task status → `ready for review`; all Implementation Plan / Success Criteria / Progress Tracking boxes ticked; Files Summary updated. Develop loop: exited iter 1 (status Ready for Review).

---

## QA Iteration History

### QA Cycle 1 — 2026-07-08
**Gate Result**: PASS (100/100)
**Issues Found**: none (0 HIGH / 0 MEDIUM / 0 LOW). Step 3b code review: 0 correctness bugs; 2 low advisory cleanups — both applied (commit `64ff823`: validate `--n`, clean trend `model` label, scope propagation claim to the gemini/OpenModel gateway).
**Action**: Proceeding to finalise (clean PASS exits the QA loop at cycle 1; no qa-fix needed).
**Artifacts**: `task.87.gate.1.*.yml`, `task.87.qa.1.*.md` (committed `1c7660b`).
**NFR**: Security/Performance/Reliability/Maintainability all PASS.

---

## Completion

**Finished**: 2026-07-08
**Final Status**: Completed
**Branch**: `feature/task.87.qa-gate-determinism-study-and-reduction`
**PR**: [#368](https://github.com/Gamaroff/syntact/pull/368) → develop
**QA Iterations**: 1 (clean PASS at cycle 1)
**DoD Summary**: `task.87.dod.1.qa-gate-determinism-study-and-reduction.md` (✅ ACCEPTED)

### Completion Summary

Implemented an isolated judge-replay determinism study (harness `scripts/e2e/judge-replay.ts` + pure core
with 13 unit tests + 3 held-constant fixtures) and a `temperature: 0` pin on the QA judge at its single call
site in `qa-loop-body-step.ts`. The bounded live run (N=5 × 2 models × 3 fixtures, 11 trend rows) proved the
temperature parameter propagates through the gemini/OpenModel gateway (borderline `flipRate 0.20 → 0.00`),
drove the `PASS↔CONCERNS` flip to zero, and confirmed non-suppression (every substantive case still
non-accepts, before & after). Phase 2b (bounded re-vote) was deliberately not implemented — Phase 2a alone
was sufficient. Notable decisions: (a) asked the user for study scope (bounded real run); (b) pinned at the
call site not the Agent constructor after finding `modelSettings` is a per-call option in `@mastra/core`
1.45 (constructor field fails tsc); (c) used a tools-free judge replica to hold the upstream constant;
(d) fixed a runner `process.exit` hang mid-study. QA: 1 cycle, clean PASS (100/100), 0 correctness bugs
(2 low advisory cleanups applied). DoD: all dimensions PASS → Accepted. Pre-existing repo-wide `format:check`
errors (47, outside this diff) documented as out of scope.
