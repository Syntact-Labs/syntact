# Implementation Report: Extract `pipeline/workspace` + `pipeline/tools` (move-only)

**Story**: `story.14.2.extract-pipeline-workspace-tools.md`
**Run Number**: 1
**Started**: 2026-06-14 00:00
**Status**: In Progress

---

## Summary

Relocate the workspace lifecycle (provision/sandbox/re-materialize/resume/cleanup/workspace) and the six generic deterministic tool families into `src/mastra/pipeline/workspace/` and `src/mastra/pipeline/tools/`. Move-only, byte-equivalent; proof is 56 specs + 12 harnesses passing with assertions unedited and `tsc --noEmit` clean.

---

## Pipeline Configuration

| Setting             | Value                         |
| ------------------- | ----------------------------- |
| Epic branch         | feature/epic.14.pipeline-framework-extraction (exists) |
| Feature branch base | feature/epic.14.pipeline-framework-extraction |
| PR target           | feature/epic.14.pipeline-framework-extraction |
| qa-planning gate    | skipped (auto)                |
| Story risk level    | medium                        |
| Pipeline mode       | standard                      |
| Always-load files   | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status        | In Progress ✅                |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
| ---- | ------ | ------------------ | ----- | -------------------- |
| 1a. create-epic-branch      | ✅ N/A | Branch `feature/epic.14.*` exists in git | Epic branch already exists (local + remote) | — |
| 1b. create-story-branch     | ✅ Done | Branch `feature/story.14.2.*` exists in git | Branch `feature/story.14.2.extract-pipeline-workspace-tools` created from epic branch at `985f108`, pushed w/ tracking. Tracker #166 commented + board In Progress | — |
| 2. review-story             | ✅ Done (skipped) | `story.14.2.review.{N}.{name}.md` exists (or skip logged) | Skipped — status `Ready for Development` + review.1 present (9.5/10 READY). Skip notice posted to #166 | — |
| 3. develop                  | ✅ Done | Story status == `Ready for Review` | 1 iteration. 34 files `git mv`'d + ~32 re-pathed (import-only). tsc clean; 667/667 specs; 12/12 harnesses (tsx). Found+fixed extra `commit*`→auth seam. 25/25 tasks ✓ | — |
| 4. create-pr                | ✅ Done | PR URL targets epic branch; issue comment posted | PR #177 → epic branch. 2 commits (3f752e2 refactor, 97fa4c0 docs). Report excluded (no leak). #166 commented + board → In Review | — |
| 5–6. qa-story / qa-fix loop | ✅ Done | `story.14.2.qa.{N}.*.md`; `story.14.2.gate.{N}.*.yml`; PR comment posted | Cycle 1: gate **PASS** (100/100), 0 issues → no qa-fix needed. qa.1 + gate.1 written; PR + #166 commented | `.summaries/step-5-traceability-mapper.json` |
| 7. finalise                 | ✅ Done | `story.14.2.dod.{N}.*.md`; story `status: accepted` | dod.1 written; status accepted (frontmatter+body). DoD body → PR #177; issue #166 closed (CLOSED ✓); board → Done (verified); sprint-review-summary.md created | — |
| 8. commit-changes           | ✅ Done | All artifacts committed and pushed | Report + QA/gate/DoD/sprint-review/traceability committed and pushed; lock removed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-14

- Epic branch: feature/epic.14.pipeline-framework-extraction — already exists (local + remote)
- Feature branch base: feature/epic.14.pipeline-framework-extraction — epic branch (Q1.2, user-confirmed)
- PR target branch: feature/epic.14.pipeline-framework-extraction — epic branch (Q2, user-confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard (risk_level=medium fails lite condition; 5 tasks; spans 2 modules)
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Phase 0a-parallel: dispatched tracker poller + lite-mode detector (no resolver — file path given directly); both succeeded
- Tracker: GitHub issue #166 OPEN, board column "Backlog", 1 existing comment

### Step 2 — Review (2026-06-14)

- review-story skipped — story status is `Ready for Development` and review report exists at `story.14.2.review.1.extract-pipeline-workspace-tools.md` (9.5/10, READY TO IMPLEMENT)
- Skip notice posted to GitHub issue #166

### Step 3 — Develop (2026-06-14)

- Pre-develop surface map: ~30 files identified across `src/mastra/workspace/develop-story/` (16 files to move), `src/mastra/tools/develop-story/` (14 generic-tool files to move; auth/tracker/story-flavoured stay), `src/mastra/pipeline/` (exists with state/ from 14.1), ~27 workspace-importers + ~20 tool-importers + 11 repo-root importers to re-path.
- Plan file found: `story.14.2.plan.extract-pipeline-workspace-tools.md` — included as implementation context for /develop (precise git-mv list + re-path table + transitional-seam table).
- ⚠️ Surface-map nuance flagged to /develop: `run-command-tool.ts` and `run-tests-tool.ts` import sandbox **with `.ts` extension** (`'../../workspace/develop-story/sandbox.ts'`) → after move becomes `'../workspace/sandbox.ts'` (keep `.ts`). `cleanup.ts` keeps `.ts` on implementation-report; `dev-record-tool.ts` keeps `.ts` on repo-root.
- Always-load files read & prepended: coding-standards.md (no file extensions on relative imports — except the deliberate strip-types `.ts` cases above).
- Develop loop: 1 iteration, EXIT on status `Ready for Review` (25/25 tasks complete). No internal gates triggered (status was already `Ready for Development`; risk medium; no alignment mismatch — greenfield move).
- **Deviation from plan (logged):** the moved `commit.ts`/`commit-push-tool.ts`/`commit.spec.ts` imported `./auth/git-auth` (auth stayed in `tools/develop-story/`). Not in the surface map or plan's seam table. `tsc --noEmit` caught it (3 TS2307); re-pathed to `../../tools/develop-story/auth/git-auth` (spec keeps `.ts`). This is a 4th transitional outbound seam, resolves in 14.3 with the others.
- **Harness runner clarification (logged in Issues):** `npm run harness` (node strip-types `--test`) cannot resolve the harnesses' extensionless ESM imports — true on `develop` baseline too (unmoved `resume-represent.harness.ts` imports `./state` extensionless). Harnesses are run via `tsx`; all 12 pass via tsx at their new paths. Not a regression.
- Verification gates: `tsc --noEmit` exit 0; `npm test` 667/667 pass / 0 fail; 12/12 harnesses pass via tsx (IV1/IV2/IV3); `git grep workspace/develop-story/` → 0 hits; `git grep tools/develop-story/<moved>` → 0 hits; `workspace/develop-story/` + empty `workspace/` parent deleted, no shim; no commit tool in any agent (ADR 0001 inv 2); `src/mastra/index.ts` unchanged (NFR5); byte-equivalent diff (renames + import/comment lines only).
- Development completion comment posted to GitHub issue #166.

### Step 4 — Create PR (2026-06-15)

- Commits: `3f752e2` refactor(pipeline) [35 renames + 32 re-pathed consumers]; `97fa4c0` docs(story.14.2) [story doc + review.1]. Implementation report excluded via `:(exclude)` pathspec — leak check OK.
- PR created: #177 → https://github.com/Gamaroff/syntact/pull/177 (base: feature/epic.14.pipeline-framework-extraction). State OPEN.
- Tracker: #166 PR-opened comment posted; board → In Review. Lock pr_url updated.

### Step 5–6 — QA (2026-06-15)

- Traceability mapper dispatched (standard mode, 3 ACs) → `.summaries/qa-traceability-matrix.md` (13 ACs/IVs).
- QA cycle 1: direct-tools review (667 documented passing tests; move-only). Gate **PASS** (100/100), 0 issues → no qa-fix needed; loop exited.
- Artifacts: `story.14.2.qa.1.*.md`, `story.14.2.gate.1.*.yml`. PR #177 + issue #166 commented.

### Step 7 — Finalise (2026-06-15)

- `/finalise` invoked (not inlined). DoD verification → **ACCEPTED**. `story.14.2.dod.1.*.md` written; `sprint-review-summary.md` created.
- Story status → accepted (frontmatter + body); DoD PASSED section added; pr_number 177, completed_date 2026-06-15.
- DoD body posted to PR #177. Document-link re-point: no change needed (body had no feature-branch blob link).
- GitHub issue #166: completion comment + closed (state CLOSED ✓). Project board → Done (verified).
- Story accepted.

---

## Issues Log

- **`npm run harness` cannot run the harnesses (non-blocking, pre-existing).** Node's strip-types `--test` runner cannot resolve the harnesses' extensionless ESM relative imports — confirmed true on the `develop` baseline (unmoved `resume-represent.harness.ts` imports `./state` extensionless). The harnesses are designed to run via `tsx` (per their self-run doc comments); all 12 pass via tsx at their new paths. Not a regression from this story.
- **Extra transitional seam not in the plan (resolved).** The moved `commit.ts`/`commit-push-tool.ts`/`commit.spec.ts` imported `./auth/git-auth` (auth stayed). `tsc --noEmit` caught it (3× TS2307); re-pathed to `../../tools/develop-story/auth/git-auth` (spec keeps `.ts`). Resolves in 14.3 with the other auth seams.

---

## QA Iteration History

### QA Cycle 1 — 2026-06-15
**Gate Result**: PASS (100/100)
**Issues Found**: none
**Action**: Proceeding to finalise — no qa-fix cycle needed.
**Artifacts**: `story.14.2.qa.1.extract-pipeline-workspace-tools.md`, `story.14.2.gate.1.extract-pipeline-workspace-tools.yml`, `.summaries/qa-traceability-matrix.md`
**Method**: direct tools (lite-equivalent — 667 documented passing tests; move-only). AC1–AC3 + IV1–IV3 verified; all 4 NFRs PASS. PR #177 + issue #166 commented.

---

## Completion

**Finished:** 2026-06-15
**Final Status:** Completed
**Branch:** feature/story.14.2.extract-pipeline-workspace-tools
**PR:** #177 — https://github.com/Gamaroff/syntact/pull/177 (targets epic branch)
**QA Iterations:** 1 (gate PASS on first cycle — no qa-fix needed)
**DoD Summary:** `story.14.2.dod.1.extract-pipeline-workspace-tools.md`

### Completion Summary

Relocated the workspace lifecycle (15 files → `src/mastra/pipeline/workspace/`) and the six generic
deterministic tool families (19 files → `src/mastra/pipeline/tools/`) via `git mv`, relocated
`bug-report.harness.ts` beside its subject in `tools/develop-story/`, deleted the now-empty
`workspace/develop-story/` (and empty `workspace/` parent) with no shim, and re-pathed ~32 consumers
(imports only). The move is **byte-equivalent** — the only non-doc diff lines are `git mv` renames and
import/comment-path strings. Notable decision: a transitional `commit*` → `auth/git-auth` seam not in the
original plan was caught by `tsc --noEmit` and path-fixed (resolves in 14.3 with the other auth seams).
One QA cycle: gate PASS (100/100), zero issues. Gates: `tsc --noEmit` clean, 667/667 specs pass
(assertions unedited), 12/12 harnesses pass via tsx, ADR 0001 invariants preserved, `index.ts` untouched.
Story accepted; issue #166 closed; board → Done.
