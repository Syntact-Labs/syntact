---
id: task.89
title: "Repo-wide format:check cleanup (47 tracked files failing Biome format:check)"
type: task
description: "Apply biome format --write to the 47 tracked files that currently fail the repo-wide format:check gate (one Biome format diagnostic each), restoring a clean format:check without touching semantics."
tags: [tooling, formatting, tech-debt, ci]
category: refactoring
status: accepted
priority: Low
created: 2026-07-08
updated: 2026-07-08
completed_date: 2026-07-08
assignee: TBD
estimated_effort_hours: 1
github_issue: 371
pr_number: 372
---

# Technical Task: Repo-wide format:check cleanup

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.89.review.1.format-scope-count-correction.md` implemented 2026-07-08; pipeline pre-implementation validation `task.89.review.2.pipeline-pre-implementation-validation.md` — clean pass (10/10, READY TO IMPLEMENT), 2026-07-08

**GitHub Issue**: [#371](https://github.com/Gamaroff/syntact/issues/371)

**Origin:** Surfaced during task.87 QA (2026-07-08). The whole-repo `npm run format:check` (`biome format .`)
reports **47 tracked files failing the format gate** (one Biome format diagnostic each — Biome emits a single
"Formatter would have printed" diagnostic per file, so "Found 47 errors" = 47 files), all pre-existing and
outside task.87's diff. task.87 left them untouched (out of scope); this task clears them so the format gate is
green repo-wide.

---

## 1. Overview

Run `biome format --write` across the repository to reformat the 47 outstanding files, then verify
`format:check`, lint, typecheck, and the full test suite stay green. Purely mechanical whitespace/wrapping
normalisation — **no semantic change**.

**Scope:** the 47 tracked files Biome currently reformats (listed in §6). One commit, formatting only.

---

## 2. Motivation

### Current Problems

1. **The repo-wide format gate is red.** `npm run format:check` exits non-zero with 47 files failing, so the CI
   format gate (per project convention, `biome format .`) fails on a clean checkout — masking any *new*
   format regressions a PR might introduce (they're lost in the pre-existing noise).
2. **Contributor friction.** Anyone running `format:check` locally sees 47 unrelated file failures and cannot
   tell their change is clean.
3. **Drift accumulates.** These diffs crept in over prior merges; left alone the count only grows.

### Benefits

1. **Green format gate** — new format regressions become visible (the gate goes from "always red" to
   "red only when you broke it").
2. **Zero-risk cleanup** — formatting-only; behaviour is provably unchanged (tests + typecheck confirm).
3. **Small, self-contained** — one mechanical commit, ~1h including verification.

---

## 3. Technical Background

- Format gate: `format:check` = `biome format .` (see project memory `biome-config-gotchas`; note it is
  **not** `biome ci .`). Config: `biome.jsonc`.
- `biome format --write .` applies every pending diff in place; the changes are whitespace, line-wrapping,
  quote, and trailing-comma normalisation only.
- The 47 files span pipeline gates/loops/steps/tools/workspace, both `pipeline/` and `pipelines/` trees, an
  agent, the develop-pipeline factory, dev-record tools, and many `.spec.ts`/`.harness.ts` files — i.e.
  unrelated subsystems, confirming this is accumulated drift rather than one feature's miss.
- **Diagnostic-truncation note:** `biome format .` caps displayed diagnostics (`Diagnostics not shown: N`), so
  eyeballing the console shows fewer than the true set. Use `biome format . --max-diagnostics=200` (or just rely
  on the repo-wide `--write`) to see/act on all 47.

---

## 4. Scope

### In Scope
- ✅ `biome format --write` on the 47 tracked files in §6 (or repo-wide, which resolves to the same set).
- ✅ Verify `format:check`, lint, typecheck, and `npm test` all pass afterward.

### Out of Scope
- ❌ Any logic/behaviour change, refactor, or lint-rule fix (formatting only — if `biome lint` also flags
  these files, address lint separately).
- ❌ Untracked/gitignored scratch files at the repo root (e.g. a stray `a.ts`) — not committed, not this task.
- ❌ Changing `biome.jsonc` rules or the `format:check` command definition.

---

## 5. Breaking Changes

None — formatting only. No API, behaviour, or on-disk contract change.

---

## 6. Implementation Plan

### Phase 1 — Apply formatting
**Risk:** Low
**Files (47 tracked, one Biome format diagnostic each — authoritative snapshot at 2026-07-08; re-verify the live set with `./node_modules/.bin/biome format . --max-diagnostics=200` at implementation time, as it may have shifted):**
- `scripts/clarification-prompt.spec.ts`
- `scripts/e2e/dogfood-cycle-core.spec.ts`
- `scripts/e2e/run-e2e-file.ts`
- `scripts/pipeline.ts`
- `src/mastra/agents/develop-story/develop-agent.ts`
- `src/mastra/agents/shared/analysis-outputs.spec.ts`
- `src/mastra/no-agents-runtime-dependency.spec.ts`
- `src/mastra/pipeline/agents/run-outcome.spec.ts`
- `src/mastra/pipeline/factory/create-develop-pipeline.ts`
- `src/mastra/pipeline/gates/approval-gate-step.harness.ts`
- `src/mastra/pipeline/gates/approval-transport.harness.ts`
- `src/mastra/pipeline/gates/clarification-surface.ts` + `clarification-surface.spec.ts`
- `src/mastra/pipeline/gates/clarification-transport.ts` + `clarification-transport.spec.ts`
- `src/mastra/pipeline/gates/lint-scope.spec.ts`
- `src/mastra/pipeline/gates/on-halt-gate-step.harness.ts`
- `src/mastra/pipeline/gates/resolve-approval-gates.ts` + `resolve-approval-gates.spec.ts`
- `src/mastra/pipeline/gates/static-gate.spec.ts`
- `src/mastra/pipeline/loops/qa-loop-diff.spec.ts`
- `src/mastra/pipeline/scrub.spec.ts`
- `src/mastra/pipeline/steps/finalise-deterministic.spec.ts`
- `src/mastra/pipeline/steps/resolve-work-item-common.spec.ts`
- `src/mastra/pipeline/tools/skill-ops.spec.ts`
- `src/mastra/pipeline/tools/skill-tools.ts` + `skill-tools.spec.ts` + `skill-tools.harness.ts`
- `src/mastra/pipeline/workspace/cleanup.spec.ts`
- `src/mastra/pipeline/workspace/phase-spine-input.harness.ts`
- `src/mastra/pipeline/workspace/steps/provision-step.ts`
- `src/mastra/pipeline/workspace/workspace.ts`
- `src/mastra/pipelines/develop-story/deny-teardown.harness.ts`
- `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts`
- `src/mastra/pipelines/develop-story/pre-finalise-gate.harness.ts`
- `src/mastra/pipelines/develop-story/qa-clarifications-gate.harness.ts`
- `src/mastra/pipelines/develop-story/resolve-story.spec.ts`
- `src/mastra/pipelines/develop-story/resume-represent.harness.ts`
- `src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts`
- `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`
- `src/mastra/pipelines/develop-task/state.ts`
- `src/mastra/pipelines/develop-task/task-agent-fragments.spec.ts`
- `src/mastra/tools/develop-story/bug-report.spec.ts`
- `src/mastra/tools/develop-story/dev-record-tool.ts`
- `src/mastra/tools/develop-story/dev-record.ts` + `dev-record.spec.ts`
- `src/mastra/tools/develop-story/qa-cycle.spec.ts`

**Changes:**
- [x] Run `./node_modules/.bin/biome format --write .` (or scope to the files above). → `Formatted 347 files, Fixed 47 files` (2026-07-08).
- [x] Review `git diff` — confirm **every** hunk is whitespace/wrapping/quotes/trailing-comma only (no token
  or identifier changes). Confirmed: 47 files changed, all hunks are line-wrapping, quote normalisation
  (`'`→`"`), trailing-comma, and semicolon normalisation. Sampled `dev-record.ts` (RegExp call wrapped +
  quote flip) and `create-develop-pipeline.ts` (ternary wrapped) — no semantic edits. `git diff
  --ignore-all-space` residual is quotes/commas only.

### Phase 2 — Verify green
**Risk:** Low
- [x] `npm run format:check` → 0 errors. (verified — `biome format .` exits 0, 0 diffs)
- [x] `npm run typecheck` → clean. (exit 0)
- [x] `npm run lint` → no **new** errors (pre-existing lint findings are a separate concern; do not fix here).
  (exit 0 — 46 pre-existing `noExplicitAny` warnings + 10 infos, zero errors; no new findings)
- [x] `npm test` → all pass (proves formatting changed nothing behaviourally). (**1567/1567 pass, 0 fail**, 135 suites)
- [x] Update `docs/tasks/task-registry.md` task.89 row. (status 📋 Planned → 🔄 In Progress; `sync-registry --check` green)

---

## 7. Files Summary

1. ✅ The 47 tracked files in §6 — Biome formatting applied.
2. ✅ `docs/tasks/task-registry.md` — task.89 row.

---

## 8. Testing Strategy

**Regression via existing suite.** Formatting must not change behaviour: `npm test` (full suite) + `typecheck`
are the proof. The task is complete when `format:check` is green and the suite is unchanged-green.

---

## 9. Success Criteria

- [x] `npm run format:check` exits 0 (0 diffs).
- [x] `npm run typecheck` clean; `npm test` all pass (no behavioural change). (typecheck exit 0; 1567/1567 tests pass)
- [x] `git diff` review confirms formatting-only hunks (no semantic edits).
- [x] No `biome.jsonc` or `format:check` command changes. (neither touched — verified in diff)
- [x] task.89 registry row updated.

---

## 10. Risk Assessment

**LOW**
1. **A formatting change masks a semantic edit.** Probability: Low · Impact: Minor. Mitigation: review the
   diff hunk-by-hunk; the full test suite + typecheck must stay green.
2. **Merge conflicts with in-flight PRs touching these files.** Probability: Low · Impact: Minor. Mitigation:
   land quickly; it is a mechanical re-format that rebases trivially.

---

## 11. Rollback Plan

Trivial — `git revert` the single formatting commit. No runtime effect either way.

---

## Progress Tracking

- [x] Phase 1 — Apply formatting (`biome format --write`) + hunk-by-hunk diff review
- [x] Phase 2 — Verify green (format:check / typecheck / test) + registry row

---

## Implementation Record

**Implemented:** 2026-07-08 (develop-task pipeline, Step 3/8)

**Summary:** Ran `./node_modules/.bin/biome format --write .` — Biome reformatted 47 tracked files (exactly
the §6 set, verified live before the run: `biome format .` → "Found 47 errors"). Purely mechanical
normalisation: line-wrapping of long call/ternary expressions, single→double quote normalisation,
trailing-comma and semicolon insertion. No token, identifier, or logic changes.

**Verification (all green):**
- `format:check` (`biome format .`) → exit 0, 0 diffs
- `typecheck` → exit 0 (clean)
- `lint` (`biome lint`) → exit 0 (46 pre-existing `noExplicitAny` warnings + 10 infos, **zero errors, zero new findings**)
- `npm test` → **1567 pass / 0 fail** across 135 suites (behaviour-neutrality proof)

**Files changed:** the 47 source files in §6 (formatting only) + `docs/tasks/task-registry.md` (status row).
No `biome.jsonc` or `format:check` command changes. No untracked root scratch files touched.

**Status:** Ready for Review (normalises to `🔄 In Progress` in the registry per `normaliseTaskStatus`; hand-off to Step 4 create-pr / Step 5 QA).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.89.qa.1.format-check-cleanup.md`
**Gate File**: `task.89.gate.1.format-check-cleanup.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 5/5 met — `format:check` 0 diffs, `typecheck` clean, `npm test` 1567/1567 pass, diff formatting-only, no `biome.jsonc`/command change, registry updated
✅ **Tests / PR:** PR #372 → develop; full suite green (behaviour-neutral)
✅ **Documentation:** task doc updated; CHANGELOG.md N/A (internal formatting refactor, no observable external change)
⚠️ **Security Review:** N/A — no code semantics, auth, crypto, or secret surface touched (verified by adversarial diff review)
⚠️ **Compliance Review:** N/A — no user-facing/data/regulatory surface

**Detailed Verification Log:** See `task.89.dod.1.format-check-cleanup.md` for complete evidence.

**Task marked as ACCEPTED on:** 2026-07-08

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.89.qa.1.format-check-cleanup.md](./task.89.qa.1.format-check-cleanup.md)
- **Gate File**: [task.89.gate.1.format-check-cleanup.yml](./task.89.gate.1.format-check-cleanup.yml)

### Test Coverage Summary
- **Tests Executed**: 1567 (1567 pass / 0 fail)
- **Phases Verified**: 2/2
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. Adversarial diff review of all 47 files confirmed formatting-only (no semantic change); full test suite green.

---

## References

- **Surfaced by:** task.87 QA (`docs/tasks/task.87.qa-gate-determinism-study-and-reduction/`)
- **Format gate:** project memory `biome-config-gotchas` (`format:check` = `biome format .`, config `biome.jsonc`)

---

## Notes

### Important Reminders
- Formatting **only**. Do not opportunistically fix logic, lint, or types in these files — that would make the
  diff un-reviewable and defeat the "provably behaviour-neutral" guarantee.
- Re-run `biome format .` at implementation time to get the current failing set — the exact list may drift as
  other PRs land.

---

**Status:** Accepted

**Next Steps**: Merge PR #372 to `develop`.
