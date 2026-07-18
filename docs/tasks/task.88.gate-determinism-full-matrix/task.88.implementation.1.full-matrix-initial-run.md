# Implementation Report: Gate-determinism study — full matrix + DeepSeek propagation arm

**Task**: `task.88.gate-determinism-full-matrix.md`
**Run Number**: 1
**Started**: 2026-07-08 12:16
**Status**: In Progress

---

## Summary

Extend the task.87 judge-replay determinism study to the full `{deepseek, google} × {task, story}` matrix (N≥5/cell) and add a DeepSeek borderline high(temp 1.5)-vs-after(temp 0) propagation arm; measurement + story-shaped fixtures + docs only (no judge/pin/harness code change).

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (absent) |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.88.*` exists in git | Pre-existing at develop's HEAD (5213e56); lock + tracker signalled | — |
| 2. review-task | ✅ Done | `task.88.review.2.gate-determinism-full-matrix.md` | READY TO IMPLEMENT 9/10; status Planned→In Progress; registry in sync | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 3 story fixtures + full 29-row matrix + study write-up; run directly by orchestrator (live-study/background orchestration) | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #370 (→ develop); impl report held aside (Step 8); board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.88.qa.1.*.md`; `task.88.gate.1.*.yml`; PR comment posted | 2 cycles: CONCERNS (2 doc-accuracy findings) → qa-fix → PASS 98/100 | `.summaries/step-5-traceability-mapper.json` |
| 7. finalise | ✅ Done | `task.88.dod.1.*.md`; task `status: accepted` | DoD ACCEPTED; canonical PR comment; issue #369 closed; board → Done; registry → Completed | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + sprint-review committed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-08
- Feature branch base: develop — project convention (feature/* task branches created from develop); branch already exists at develop's HEAD.
- PR target branch: develop — project convention.
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard — lite-mode CLI returned `pipeline_mode:standard` (risk absent but phase_count=3, not single-module); boolean recompute agrees.
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).
- Tracker: GitHub issue #369 (OPEN).
- Prior-run check: branch exists but no lock/PR/impl report/commits ahead of develop → treated as fresh start on a pre-created branch (nothing to resume).

### Step 2 — review-task — 2026-07-08
- review-task output: Comprehensive report (auto — pipeline audit trail).
- Step 0a branch setup: auto-skipped (already on `feature/task.88.*`).
- Confirming re-review — substantive review is `.review.1.` (READY TO IMPLEMENT 9/10, all recs implemented). Independently re-verified all technical claims against the repo: no hallucinations, no new blocking issues.
- Step 8.5 auto-answered: apply all critical + important fixes — none outstanding (review.1's fixes already applied). No new edits needed.
- Step 9 auto-answered: Yes, fixes complete → promoted status. **Used `In Progress` NOT "Ready for Development"**: syntact `registry-sync.ts normaliseTaskStatus` throws on "Ready for Development" (breaks `sync-registry --check`); `in progress` is the syntact-correct promotion that also satisfies the pipeline's proceed table.
- Updated frontmatter + body (×2) status + task-registry row (📋 Planned → 🔄 In Progress); `sync-registry --check` confirmed in sync.
- Review outcome comment posted to GitHub issue #369.

### Step 3 — develop — 2026-07-08
- **Execution model (documented deviation):** Step 3 run **directly by the orchestrator**, not via `/develop`. Rationale: the task's core (Phase 2) is a live multi-model study — ~85 slow judge calls across background streams needing per-model env, append-race avoidance, and incremental merge/commit that a turn-based `/develop` invocation cannot orchestrate across turns. Phases are otherwise standard (author fixtures → run harness → write docs). Logged per autonomous-deviation policy.
- **Gateway pre-check:** OpenModel ON; review tier = `deepseek/deepseek-v4-pro`, `google/gemini-2.5-flash` available. Verified shell `MODEL_TIER_REVIEW` overrides `.env`/`--env-file` (shell wins) — required for per-model runs.
- **Phase 1:** authored 3 story fixtures in the dogfood-story-1 todo-app domain (`story-cosmetic`=`remainingCount`, `story-substantive`=`toggleTask` in-place-mutation defect, `story-borderline`=`addTask` empty-title edge). Smoke-tested each on gemini; **redesigned story-cosmetic** (first draft drew a substantive CONCERNS — a store-accessor returning shared references; swapped to a trivial pure `remainingCount`) → now PASS×3. Updated fixture README (+ the previously-missing `task-borderline` row, the review's Optional item).
- **Phase 2:** ran gemini + deepseek streams in parallel (separate scratch out-files → no append race), merged 17 rows into the trend; then a bounded temp-2.0 fallback (1 row). 0 skips. 29 trend rows total.
  - **SC1 key result:** no `PASS↔CONCERNS` flip elicitable on DeepSeek at default/1.5/2.0 on either borderline fixture → DeepSeek documented empirically high-temp-stable (SC1 fallback). Single residual temp-0 flip on `task-borderline` = reasoning-model non-determinism (honest superseding caveat). Gemini reconfirmed propagation on the story column (`story-borderline` flip 0.40 → 0.00 at temp-0).
  - **Non-suppression:** all substantive cells (both shapes, both models, both arms) `allNonAccepting=true`.
- **Phase 3:** rewrote study §header/§2c/§3/§4(b,c,d,e)/§5/§6 with the real matrix + honest DeepSeek characterisation; registry row already In Progress (no change).
- **SC4 gates:** typecheck clean; lint no-errors (46 warnings pre-existing); core spec 13/13; `format:check` repo-wide failures are **pre-existing** (all flagged files are TS I never touched; my changes are all in biome-ignored `.md`/`.jsonl` paths) → scoped to task.89, not a task.88 regression.
- Status set `Ready for Review` (frontmatter `ready for review` → registry 🔄 In Progress; sync-registry --check in sync).

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-08
**Gate Result**: CONCERNS (90/100)
**Issues Found**: 2 doc-accuracy defects surfaced by the Step 3b diff code review (code_review_blocking=true):
- DOC-1 (medium): study §4d claims gemini stabilises story-cosmetic to "CONCERNS×5 (all cosmetic)" but the committed row records `substantiveConcerns:5` — the concerns are SUBSTANTIVE. Data-vs-claims contradiction.
- DOC-2 (low): frontmatter `description` says DeepSeek propagation "is proven"; §4b/§5 show it was NOT (empirically stable, SC1 fallback). Overclaim.
Two advisory items (allNonAccepting semantics note; registry-status non-issue — verified sync-green).
**Action**: Running qa-fix (cycle 1 of 5) — doc-accuracy corrections only.
**Fixes Applied**: DOC-1 (§4d cosmetic→substantive, matched to committed row), DOC-2 (softened DeepSeek propagation overclaims in description/Benefits/§8), allNonAccepting semantics note. **Commit**: `b01342e`.

### QA Cycle 2 (re-review) — 2026-07-08
**Gate Result**: PASS (98/100)
**Issues Found**: none — both cycle-1 findings verified fixed (§4d matches `substantiveConcerns:5`; no residual "proven"/"all cosmetic" overclaims; JSONL 29 rows valid).
**Action**: Exit QA loop → proceed to finalise. **Commit**: `f9d9d07`.

---

## Completion

**Finished:** 2026-07-08 13:46
**Final Status:** Accepted
**Branch:** feature/task.88.gate-determinism-full-matrix
**PR:** [#370](https://github.com/Gamaroff/syntact/pull/370) → develop
**QA Iterations:** 2 (CONCERNS → qa-fix → PASS)
**DoD Summary:** docs/tasks/task.88.gate-determinism-full-matrix/task.88.dod.1.gate-determinism-full-matrix.md (ACCEPTED)

### Completion Summary

Implemented the full `{deepseek, google} × {task, story}` judge-determinism matrix (task.88, measurement +
fixtures + docs only — no judge/pin/harness change). Authored 3 story-shaped fixtures grounded in the real
dogfood-story-1 todo-app work item (redesigning `story-cosmetic` to a trivial pure `remainingCount` after a
smoke test showed the original store-accessor drew a substantive CONCERNS), ran gemini + deepseek streams in
parallel (17 cells + a temp-2.0 fallback = 85 judge calls, 0 API skips) into 29 committed trend rows, and
rewrote the study §2c/§3/§4/§5/§6. **Headline outcome:** no `PASS↔CONCERNS` flip was elicitable on DeepSeek
at temp 1.5 or 2.0 → SC1 satisfied via its documented "empirically stable" fallback (honestly superseding
task.87's "consistent with but not proven" caveat, and recording the temp-0 residual as reasoning-model
non-determinism); gemini reconfirmed propagation on the story shape (`story-borderline` flip 0.40 → 0.00);
non-suppression held on every substantive cell. QA (2 cycles) caught two real data-vs-claims honesty defects
in the write-up via the diff code review — a §4d "all cosmetic" claim contradicted by the committed
`substantiveConcerns:5` row, and a frontmatter "propagation proven" overclaim — both fixed in qa-fix cycle 1,
re-review PASS (98/100). Notable decision: Step 3 was run directly by the orchestrator (not `/develop`) given
the long-running background live-study orchestration; and status promotion used `in progress`/`ready for
review` rather than the generic "Ready for Development" because syntact's `registry-sync` throws on the
latter.
