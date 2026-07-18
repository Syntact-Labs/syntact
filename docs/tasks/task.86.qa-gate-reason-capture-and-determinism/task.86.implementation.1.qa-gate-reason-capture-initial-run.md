# Implementation Report: QA gate-reason capture

**Task**: `task.86.qa-gate-reason-capture-and-determinism.md`
**Run Number**: 1
**Started**: 2026-07-07 19:45
**Status**: Completed

---

## Summary

Capture the terminal QA gate's reason (`top_issues` roll-up) and thread it additively through state → RunReport (`volatile.gateReason`) → live-trend → findings, so a non-acceptance is diagnosable from committed artifacts without a re-run. Additive/observability-only; no change to routing, finalise, or judge behaviour (determinism work is task.87).

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | absent (frontmatter); §10 self-assessed MEDIUM |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |
| Tracker Issue | #364 (GitHub) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.86.*` exists in git | Created from develop at `f9736b4`; pushed + tracking; comment on #364; board → In Progress | — |
| 2. review-task | ✅ Done | `task.86.review.2.gate-reason-capture-anchor-verification.md` | READY TO IMPLEMENT (9/10); 0 critical, 3 important (clarity — fixed), 1 optional; status Planned → In Progress; comment on #364 | anchor-verify Explore agent (inline) |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Phases 1–3 done; typecheck+test(1554/0)+harness(61/0)+lint green; 17 baselines → schema 6, e2e --check green; non-accept baseline carries populated gateReason | reused Step-2 anchor map (no re-dispatch); completion verified directly from green validations + all phase checkboxes [x] |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #367 → develop (commit d5f9760); scoped stage (38 files, no task.85/report leak); #364 commented; board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.86.qa.1.*.md`; `task.86.gate.1.*.yml`; PR comment posted | Cycle 1 PASS (100/100), 0 issues, 0 bugs (1 advisory cleanup); no qa-fix needed; PR #367 + #364 commented | code-review Explore subagent (inline) |
| 7. finalise | ✅ Done | `task.86.dod.1.*.md`; task `status: accepted` | ACCEPTED; DoD PASS; full DoD body posted to PR #367; #364 closed + board Done; doc-link already on develop; sprint-review-summary written; registry → ✅ Completed | — |
| 8. commit-changes | ⏳ In progress | All artifacts committed and pushed | | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-07
- Feature branch base: develop — current review branch has 0 commits ahead of develop and no upstream; develop is the clean canonical base.
- PR target branch: develop — project convention (feature/* → develop).
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard (lite-mode CLI: risk_level=absent, phase_count=3, single_module=false → standard; boolean recompute agrees).
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles; verified on disk).
- Tracker: github, issue #364 (OPEN).
- Task status: `planned` — noted; Step 2 (/review-task) will validate and advance autonomously.
- Working-tree note: sibling untracked `task.87/` dir + modified `task-registry.md`/`task.85` present at startup. Registry already carries task.86 + task.87 rows (Next Available → 88). Scope carefully at Step 4 (create-pr) per the sibling-untracked-PR-scope + registry-drift memories — sync-registry --check needs a committed doc for every registry row, so task.87's planning doc must ship in this PR alongside task.86 (or the registry row be scoped down).

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

### Step 3 — develop: implementation notes (2026-07-07)
- **Phase 1 (state capture)** — `GateReason` interface + pure `distilGateReason(gate, cosmetic)` added to `qa-gate-output.ts` (bounded ≤3 findings, ≤160 chars; cosmetic passed in, single-sourced). `terminalGateReason` additive nullable field added to `pipeline-state.ts` next to `lastQaGate`. `qa-loop-body-step.ts`: wrote `terminalGateReason` in the SAME setState object as every `lastQaGate` write — onHaltAt (guarded `g = gate as QaGate | undefined` → distil or null for pre-gate halts), story-unresolved (null), gate-exit success, task.83 format re-eval continue, Step 12 continue. `isNonActionableConcerns` was already imported (no new export needed).
- **Phase 2 (surface)** — `RUN_REPORT_SCHEMA_VERSION` 5→6; `gateReasonReportSchema` + `volatile.gateReason` + typed `gateReasonOrNull` helper (chose a typed safeParse helper matching the existing `stageEventsOrNull`/`tokenUsageDetailOrNull` precedent, rather than the plan's generic `objOrNull` — better fits the codebase and validates the shape). `live-trend.ts`: row `gateReason` field + `projectGateReason` (null pre-v6) + row-builder populate. `finding.ts`: optional `gateReason` on `findingSchema`; populated at BOTH construction sites in `run-report-diff.ts` (`strictRegressions` + `structuralRegressions`) — this is NOT a diff-logic change (volatile is still never compared; FIELD_SEVERITY untouched), it parallels the existing per-finding `frameworkSha`. `scripts/e2e/findings-to-task-stub.ts`: `gateReasonSection` renders the terminal reason on the stub. `live-report.ts`: `gateReason` on `LiveRunRow` (both mappers) + `concernsBreakdown {cosmetic, substantive}` on `AggregateCore` (computed in `aggregateCore`; pre-v6/no-reason counts substantive — conservative) → surfaced in `--json` at scenario + byModel levels.
- **Tests** — `distilGateReason` (6 cases: substantive, cosmetic pass-through, empty, ≤3 cap, 160-char truncation, severity roll-up); `projectGateReason` (null pre-v6, 1:1, row populate); run-report v6 shape + pre-v6 back-compat null; `concernsBreakdown` split; stub gate-reason render + omit.
- **Validation** — typecheck exit 0; `npm test` (unit specs) **1554 pass / 0 fail**; `npm run harness` (fullspine integration) **61 pass / 0 fail**; `npm run lint` exit 0. My 14 changed files are format-clean. `npm run format:check` reports **pre-existing** repo-wide drift in files NOT touched by task.86 (e.g. `develop-agent.ts`, `pipeline.ts` — unmodified in this diff); left untouched to keep PR scope tight (CI gates are typecheck+lint+test per project memory, not format:check).
- **Baselines** — regenerated via `npm run e2e:file -- --update-baselines` for the meta.schema 5→6 bump — all 17 baselines now `meta.schema: 6` (0 remaining at 5). End-to-end capture PROVEN in-fixture: the `happy` baseline carries `volatile.gateReason = {verdict: PASS, issueCount: 0, topFindings: [], severities: {}, cosmetic: false}` (the file-variant mocked agents produce a PASS gate → its reason is captured through state → report → baseline). `npm run e2e:file -- --check` re-run confirms baseline self-consistency.

### Step 3 — develop (2026-07-07)
- **Pre-develop surface map** (reused from Step 2 anchor-verification Explore agent — not re-dispatched):
  - `src/mastra/agents/shared/qa-gate-output.ts` — `QaGate` type@62, schema@29–61, `GATE_VERDICT`@14 (PASS/CONCERNS/FAIL/WAIVED), `topIssueSchema`@19–25 (`.severity` low/med/high@21, `.finding`@22). Pure @mastra/core-free sibling → `distilGateReason`+`GateReason` land here (strip-types-safe).
  - `src/mastra/pipeline/loops/qa-loop-check.ts` — `isNonActionableConcerns`@102 (exported, cosmetic predicate); sibling `isGeneratedArtifactFormatConcern`@158 (format axis — NOT to feed cosmetic).
  - `src/mastra/pipeline/state/pipeline-state.ts` — `lastQaGate`@186 (add `terminalGateReason` additively nearby, `.describe()` provenance).
  - `src/mastra/pipeline/loops/qa-loop-body-step.ts` — grep `lastQaGate` write sites; add `terminalGateReason` in same state-write objects.
  - `src/mastra/evals/run-report.ts` — `RUN_REPORT_SCHEMA_VERSION=5`@49 (→6), stamped@317; `runReportVolatileSchema`@171, `modelTiers`@206; builder volatile block@343–356 (`modelTiers`@355); helpers `boolOrNull`@267/`numOrNull`@273/`strOrNull`@279 (add `objOrNull`).
  - `src/mastra/evals/run-report-diff.ts` — no change (volatile never diffed@10–11).
  - `src/mastra/evals/live-trend.ts` — `projectModelTiers`@93–111 (null pre-v5); `liveTrendRowSchema`@32, `lastQaGate`@41; `buildLiveTrendRow`@116–142.
  - `src/mastra/evals/finding.ts` — `findingSchema`@35–51 (add `gateReason`).
  - `scripts/e2e/findings-to-task-stub.ts` — stub render@89–132 (render `gateReason`).
  - `src/mastra/evals/live-report.ts` — `--json`@895–897, emit@986–1016 (add `concernsBreakdown`).
  - Tests: `qa-gate-output.spec.ts`, `live-trend.spec.ts`, `run-report.spec.ts`. Baselines: `src/mastra/evals/e2e/*.baseline.json` (17 files, meta.schema:5) → `npm run e2e:file -- --update-baselines`.
- Plan file: `task.86.plan.qa-gate-reason-capture-and-determinism.md` — included as implementation context for /develop.
- Always-load: `docs/architecture/concepts/coding-standards.md` (read; pure-output-sibling convention confirms `qa-gate-output.ts` placement).
- Develop loop: MAX_ITER=5, ITER=1, LAST_COMPLETED=0, LAST_COMMIT_HASH=f9736b4.

### Step 2 — review-task (2026-07-07)
- Anchor-verification found 3 minor clarity inaccuracies in the task/plan (all fixed, non-blocking):
  1. `isNonActionableConcerns` conflated with `FORMAT_SIGNAL`/`FILENAME_TOKEN` (latter belong to sibling `isGeneratedArtifactFormatConcern`) — clarified `cosmetic = isNonActionableConcerns(gate)`.
  2. Findings-stub render lives in `scripts/e2e/findings-to-task-stub.ts`, not just `finding.ts` — added to Files Summary.
  3. Baseline regen command confirmed as `npm run e2e:file -- --update-baselines` (17 baselines @ meta.schema:5) — cited exactly.
- `RUN_REPORT_SCHEMA_VERSION` currently **5** (verified) → bump to 6 in Phase 2.

---

## QA Iteration History

### QA Cycle 1 — 2026-07-07
**Gate Result**: PASS (quality 100/100)
**Issues Found**: none (HIGH 0 / MEDIUM 0 / LOW 0)
**Code Review (Step 3b)**: 0 correctness bugs; 1 advisory cleanup (CR-1 — reuse `gateReasonReportSchema` in finding.ts/live-trend.ts; cleanup/medium → does not gate). Traceability mapper subagent failed → internal mapping (non-blocking).
**Action**: Proceeding to finalise (gate PASS exits the loop on cycle 1).

---

## Completion

**Finished**: 2026-07-07 21:30
**Final Status**: Completed
**Branch**: feature/task.86.qa-gate-reason-capture-and-determinism
**PR**: [#367](https://github.com/Gamaroff/syntact/pull/367) → develop
**QA Iterations**: 1 (PASS on cycle 1)
**DoD Summary**: docs/tasks/task.86.qa-gate-reason-capture-and-determinism/task.86.dod.1.qa-gate-reason-capture.md

## Completion Summary

Task.86 delivered additive terminal QA gate-reason capture (`state.terminalGateReason` → `RunReport.volatile.gateReason` → live-trend → findings → live-report `concernsBreakdown`), so a non-acceptance is diagnosable from committed artifacts without a re-run. RunReport schema bumped v5→v6 (volatile, never diffed); 17 baselines regenerated; end-to-end capture proven on the `story-concerns-unfixable` fixture. All validations green (typecheck, unit 1554/0, harness 61/0, lint, e2e --check); QA PASS 100/100 on cycle 1; 0 correctness bugs in adversarial review. Accepted; issue #364 closed + board Done. Follow-up determinism study is task.87.
