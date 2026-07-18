# Implementation Report: Harden qa-fix commit staging against stale-path git-add crashes

**Task**: `task.84.qa-fix-staging-pathspec-crash.md`
**Run Number**: 1
**Started**: 2026-07-07 (initial run)
**Status**: In Progress

---

## Summary

Make `stageChanges()` (`src/mastra/pipeline/tools/commit.ts`) missing-path-tolerant so a stale
agent-reported `lastFilesModified` entry (created-then-renamed/deleted file) can no longer crash the
qa-fix commit with `fatal: pathspec … did not match any files` and halt the whole develop-task pipeline
before finalise.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | `task/task.84.qa-fix-staging-pathspec-crash` (current — holds task docs not yet on develop) |
| PR target | `develop` |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (frontmatter); Risk Assessment §10 rates the change MEDIUM |
| Pipeline mode | standard (risk absent, phase_count=3, multi-module per CLI) |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.84.*` exists in git | Created from `task/task.84.*` at `b40f8e8`; pushed; issue #361 → In Progress | — |
| 2. review-task | ✅ Done | `task.84.review.{N}.{name}.md` exists (or skip logged) | Re-validated review.1 (fresh, READY TO IMPLEMENT 9.5/10, recommendations actioned); no review.2 produced (would duplicate); status promoted Planned → In Progress; issue comment posted | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Fix + 3 new specs + 4 updated specs; tsc clean, commit.spec 51/51, full npm test 1538/1538, biome clean. Status kept `in progress` (valid registry vocab; finalise → accepted) | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #363 → develop; commit `afc6f23`; no leak; report excluded; issue #361 commented; board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.84.qa.{N}.*.md`; `task.84.gate.{N}.*.yml`; PR comment posted | Cycle 1 CONCERNS (CR-1, CR-2) → qa-fix (CR-1 fixed `fdc20fb`, CR-2 descoped) → cycle 2 re-review PASS 95/100. 2 QA cycles. | `.summaries/step-5-traceability-mapper.json` |
| 7. finalise | ✅ Done | `task.84.dod.{N}.*.md`; task `status: accepted` | DoD ACCEPTED (SC 9/9, Security PASS, Compliance N/A, Docs PASS); status→accepted; registry→✅ Completed; sprint-review-summary; canonical + DoD PR comments; issue #361 closed; board → Done | 4 parallel DoD Explore agents |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + sprint-review committed and pushed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-07
- Feature branch base: `task/task.84.qa-fix-staging-pathspec-crash` (current) — task/plan/review docs live only on this branch, not on develop; basing here carries them into the feature branch.
- PR target branch: `develop` — standard task target.
- qa-planning gate: skipped (auto — no prompt).
- Phase 0 agents dispatched: tracker-state-poller (issue #361 OPEN, Backlog), lite-mode detector (standard). Resolver not dispatched (file path supplied directly).
- PIPELINE_MODE recompute: risk_ok=true (absent∈{low,absent}) AND phase_count<3=false (3) AND single_module=false → **standard**; agrees with CLI.
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).

### Step 2 — review-task — 2026-07-07
- review-task output: Comprehensive report (auto — pipeline audit trail).
- Decision table: status `planned` + review.1 present → RUN (status not yet promoted). Ran as a validation pass against the fresh, positive review.1 (readiness 9.5/10, READY TO IMPLEMENT, all critical+important recommendations already actioned per task line 19 + review Implementation Status note).
- Anti-hallucination confirmed live-source anchors still match: crash site `commit.ts:287`, `stageChanges` @251, tracked-mods add @274–285, `assertStagedWithinScope` call @291 / def @343, caller `qa-loop-body-step.ts:1539`.
- No redundant review.2 generated — review.1 is the audit artifact and is fresh (same day) with recommendations applied. Logged per "review-task did not produce a NEW review report file" guidance (non-blocking).
- Step 8.5 auto-answer: "Yes, apply all critical + important fixes" — 0 outstanding (all already applied). Nothing to edit.
- Step 9 auto-answer: "Yes, fixes complete" — promoted status Planned → **In Progress** (NOT "Ready for Development": this repo's registry-sync only accepts {planned, in progress, accepted, cancelled, deferred}; "In Progress" is a valid proceed state). Updated task frontmatter, body `**Status:**`, and registry row 84 (📋 → 🔄).
- Review outcome comment posted to GitHub issue #361.

### Step 4 — create-pr — 2026-07-07
- SCOPE_PATHS: `docs/tasks/task.84.qa-fix-staging-pathspec-crash` (work-item), `src/mastra/pipeline/tools` (code), `docs/tasks/task-registry.md` (registry file — precise, NOT the broad `docs/tasks` dir, to avoid sweeping sibling untracked task dirs per prior memory).
- Pre-flight: 0 out-of-scope untracked files (both untracked files are inside the work-item dir). Nothing held.
- Impl report auto-excluded by the `*.implementation.*.md` pathspec → committed separately in Step 8.
- create-pr: `--base develop --issue 361 --scope …` (3 scope flags). Committed `afc6f23`; pushed; leak check OK (impl report excluded). PR created: #363 (https://github.com/Gamaroff/syntact/pull/363). Issue #361 commented (PR opened); lock pr_url updated; board → In Review.

### Step 3 — develop — 2026-07-07
- Plan file found: task.84.plan.qa-fix-staging-pathspec-crash.md — included as implementation context for /develop.
- Pre-develop surface map: 2 files — src/mastra/pipeline/tools/commit.ts (fix site `stageChanges` @287; `import path from 'node:path'` present, no `node:fs`, no `@mastra/core` — strip-types safe); src/mastra/pipeline/tools/commit.spec.ts (flat `test()` blocks, `fakeRunner(replies)` factory keyed `"<arg0> <arg1>"`, positional `calls[N]` argv assertions, `logged[]` capture; run via `npm test` strip-types).
- Fix strategy: PRIMARY = `git ls-files -o --exclude-standard -- ...effectiveScope :(exclude)<report>` → `git add -- <newFiles>` (git-native, injectable via fakeRunner — decisive advantage over `existsSync` which escapes the injectable-git boundary and can't be mocked in `/x` unit tests). Drop log via `existsSync(path.join(workingDir, p))` + advisory `log(...)`. New import: `import { existsSync } from 'node:fs'`; reuse `path.join`.
- KNOWN test churn: the new `ls-files` call shifts existing scope-mode `calls[N]` positional assertions (tests ~433/568/602/636/835) — they must mock `'ls-files -o'` and reflect the new sequence. Assert staged-set equivalence per task §8 assertion note, NOT literal old-argv identity.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-07
**Gate Result**: CONCERNS (quality 85/100)
**Issues Found**: 2 (from Step 3b adversarial code review; core fix + all 9 success criteria verified, full suite 1538/1538):
- CR-1 (medium): `existsSync` drop-log false-reports a staged tracked-deletion as "dropped … absent from the worktree" (contradicts inline comment; dilutes §10 mitigation signal).
- CR-2 (low): `git ls-files -o` C-quotes non-ASCII names → re-fed to `git add` could fatal (reintroduces the crash class for special-char filenames) → use `-z`.
**Action**: Running qa-fix (cycle 1 of 5) — both findings aligned with the task's no-crash mission.
**Fixes Applied (qa-fix cycle 1, commit `fdc20fb`)**:
- CR-1 FIXED: drop-log now derives its "no staging effect" set from git staged state (`git diff --cached --name-only`) before the existsSync check → a staged tracked-deletion is not false-flagged. Regression assertion added to the deletion test.
- CR-2 DESCOPED: attempted `-z` NUL enumeration, but proved insufficient — the task.42 guard's own `git diff --cached --name-only` C-quotes non-ASCII names and false-leak-throws independent of this change (empirically: the file staged, then the guard threw a false leak). CR-2 is a pre-existing, repo-wide limitation; a correct fix NUL-delimits the whole staging path incl. the §4-protected guard → reverted `-z`, documented inline + gate `recommendations.future` as a separate task. This keeps task.84 surgical (§5) and the guard semantics unchanged (§4).

### QA Cycle 2 (re-review) — 2026-07-07
**Gate Result**: PASS (quality 95/100; deployment APPROVED) — gate.1 updated in place.
**Verification**: tsc clean; commit.spec 51/51; full npm test 1538/1538; biome clean. CR-1 closed, CR-2 descoped (documented).
**Action**: Exit QA loop (clean PASS) → proceed to finalise.

---

## Completion

**Finished:** 2026-07-07
**Final Status:** Completed
**Branch**: feature/task.84.qa-fix-staging-pathspec-crash
**PR**: #363 — https://github.com/Gamaroff/syntact/pull/363 (base: develop)
**QA Iterations**: 2 (cycle 1 CONCERNS → qa-fix → cycle 2 PASS)

### Completion Summary

Implemented a surgical hardening of `stageChanges()` (`src/mastra/pipeline/tools/commit.ts`): the new-files
staging now enumerates untracked in-scope files with `git ls-files -o --exclude-standard` (which never
fatals on an unmatched pathspec) instead of handing the raw agent-reported `effectiveScope` to `git add` —
removing the pre-finalise pipeline crash on a stale/phantom `lastFilesModified` entry (task.83 Gemini batch,
2/4). An advisory drop-log (derived from git staged state + `existsSync`) surfaces genuinely-absent reported
paths without false-flagging staged deletions; the task.42 leak guard is unchanged. Covered by 3 new + 4
updated `commit.spec.ts` cases. **2 QA cycles**: cycle 1 CONCERNS surfaced two adversarial code-review
findings — CR-1 (drop-log false-positive on staged deletions) was **fixed**; CR-2 (non-ASCII C-quoting
re-fatal) was **descoped** as a pre-existing, repo-wide limitation of the task.42-guarded staging path
(documented as a future NUL-safety task) — cycle 2 re-review **PASS (95/100)**. Verified: `tsc` clean,
`commit.spec` 51/51, full `npm test` 1538/1538, `biome` clean. Notable decision: chose the git-native
`ls-files -o` enumeration over an `existsSync` staging filter because it stays within the injectable-`runGit`
boundary the spec suite mocks (fully unit-testable), and kept the fix tightly scoped rather than expanding
into a repo-wide NUL-safety refactor.
**DoD Summary**: docs/tasks/task.84.qa-fix-staging-pathspec-crash/task.84.dod.1.qa-fix-staging-pathspec-crash.md

### Step 7 — finalise — 2026-07-07
- DoD: 4 parallel Explore checks → Success Criteria 9/9 PASS · Security PASS · Compliance NOT_APPLICABLE · Docs PASS → **ACCEPTED**.
- Task status → `accepted` (frontmatter + body); registry row 84 → `✅ Completed` (normalises to accepted; matches 79-row cohort).
- DoD summary: task.84.dod.1.*.md; sprint-review-summary.md generated.
- Canonical PR summary (marker) + full DoD body posted to PR #363.
- Issue #361: completion comment + closed (verified CLOSED); board → Done (verified). Document-link re-point: no feature-branch blob link in body (informational, non-blocking).
- Task completed.
