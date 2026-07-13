---
epic_number: 1
story_number: 3
title: "Environment & gitignore"
status: "accepted"
priority: "High"
estimated_effort: 1
created: 2026-06-01
updated: 2026-06-01
completed_date: 2026-06-01
prd_source: "prd.mastra-project-setup.md"
story_type: "infrastructure"
risk_level: "low"
github_issue: 6
---

# Story 1.3: Environment & gitignore

**GitHub Issue**: [#6](https://github.com/Gamaroff/syntact/issues/6)

## Status

✅ Accepted

**Review**: ✅ Critical/Important review recommendations from `story.1.3.review.1.environment-and-gitignore.md` implemented 2026-06-01.

## Story

**As a** maintainer,
**I want** documented env vars and a gitignore,
**so that** secrets and runtime artifacts never get committed.

## Acceptance Criteria

1. **AC1:** `.env.example` enumerates provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`) with comments on the model-router string format. (FR7/FR8)
2. **AC2:** `.gitignore` excludes `node_modules/`, `.env`, `.mastra/`, `dist/`, and `src/mastra/public/{*.db,*.duckdb,*-memory.db}`. (FR9)
3. **AC3:** no real `.env` is committed. (NFR6)

**Integration Verification:**

- **IV1:** no existing tracked file becomes ignored by the new `.gitignore` (verify `git status` / `git check-ignore` against the current tree).

## Tasks / Subtasks

> Detailed implementation guide: [story.1.3.plan.environment-and-gitignore.md](story.1.3.plan.environment-and-gitignore.md)

- [x] **Task 1: Author `.env.example`** (AC: 1, 3)
  - [x] Create `.env.example` at repo root enumerating `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` [Source: prd.mastra-project-setup.md#FR7] [Source: prd.mastra-project-setup.md#FR8]
  - [x] Add a comment documenting the model-router `"provider/model-name"` string format (e.g. `google/gemini-3.5-flash`) [Source: prd.mastra-project-setup.md#FR7] [Source: tech-stack.md#tooling-ops]
  - [x] Use placeholder values only — no real keys; confirm no real `.env` is staged [Source: prd.mastra-project-setup.md#NFR6]
- [x] **Task 2: Add the missing DB-artifact patterns to the existing `.gitignore`** (AC: 2)
  - [x] Append to the **existing** `.gitignore` (do NOT recreate — see Previous Story Insights) [Source: source-tree.md#top-level-layout]
  - [x] `node_modules/`, `.env`, `.mastra/`, `dist/` are **already present** (commit `a89e0e9`) — verify they exist, do NOT re-add (re-adding duplicates them) [Source: prd.mastra-project-setup.md#FR9] [Source: git history — commit a89e0e9]
  - [x] Add the generated-DB patterns under `src/mastra/public/` (the only AC2 gap): `*.db`, `*.duckdb`, `*-memory.db` [Source: prd.mastra-project-setup.md#FR9] [Source: source-tree.md#top-level-layout]
- [x] **Task 3: Verify nothing tracked becomes ignored** (AC: 3; IV1)
  - [x] Run `git status` after editing `.gitignore` — confirm no previously-tracked file disappears from tracking [Source: epic.1.mastra-runtime-foundation.md#story-1.3]
  - [x] Spot-check with `git check-ignore -v <path>` for any borderline path; confirm only intended artifacts match [Source: epic.1.mastra-runtime-foundation.md#story-1.3]
  - [x] Confirm `.env.example` IS tracked and `.env` is NOT [Source: prd.mastra-project-setup.md#NFR6]

## Dev Notes

### Previous Story Insights

- **A `.gitignore` already exists at repo root and already covers most of AC2's base ignores.** Commit `6cc27e9` first created it (`.agents/state/`); commit `a89e0e9` (`chore: expand .gitignore with standard Node.js and project ignores`) then added `node_modules/`, `dist/`, `build/`, `.mastra/`, `.env`, `.env.local`, `.env.*.local`, logs, OS, editor, and `.claude/`. **The only AC2 patterns still missing are the three generated-DB patterns under `src/mastra/public/` (`*.db`, `*.duckdb`, `*-memory.db`).** This story must **append only those** — do NOT re-add the base ignores (they already exist; re-adding creates duplicates) and do NOT overwrite the file. [Source: git history — commits 6cc27e9, a89e0e9]
- Story 1.3 is **independent** of 1.1/1.2 and can land in parallel; it only needs to precede Story 1.4 (the agent code) and 1.6 (the Studio run that materializes the ignored DBs). [Source: epic.1.mastra-runtime-foundation.md#story-flow]

### Data Models

- No specific guidance found in architecture docs (config-only story).

### API Specifications

- The three provider keys map to the model-router providers Mastra supports; the concrete default model string is chosen in Story 1.4 (provider-agnostic). [Source: prd.mastra-project-setup.md#FR7]

### File Locations

- `.env.example` and `.gitignore` live at repo root. [Source: source-tree.md#top-level-layout]
- The ignored DB artifacts materialize under `src/mastra/public/` at runtime (created by Story 1.6's Studio run). [Source: source-tree.md#top-level-layout]
- The real `.env` is never committed; it is read by the runtime at dev time. [Source: tech-stack.md#tooling-ops]

### Testing Requirements

- No test runner (Out of Scope). Verification is `git status` + `git check-ignore` inspection. [Source: prd.mastra-project-setup.md#out-of-scope-non-goals]

### Manual Testing Steps

**Prerequisites:**

- Repo at root; existing `.gitignore` present (from commit `6cc27e9`).

**Navigation Path:**

- CLI/config story — verification is in a terminal at repo root.

**Verification Steps:**

- **AC1:** Open `.env.example` → confirm the three provider keys and a model-router format comment are present, with placeholder values only.
- **AC2:** Open `.gitignore` → confirm `node_modules/`, `.env`, `.mastra/`, `dist/`, and the `src/mastra/public/*.db|*.duckdb|*-memory.db` patterns are present (in addition to the pre-existing `.agents/state/`).
- **AC3 / IV1:** Run `git status --short` and `git check-ignore -v .env src/mastra/public/mastra.db` → confirm `.env` and the DB patterns are ignored, `.env.example` is tracked, and no previously-tracked file is now ignored.

**Edge Cases / Key Risks:**

- Overwriting the existing `.gitignore` would drop the `.agents/state/` entry — append, don't replace. [Source: git history — commit 6cc27e9]
- An over-broad pattern (e.g. bare `public/` or `*.db` at root) could ignore something unintended — scope DB patterns to `src/mastra/public/`. [Source: prd.mastra-project-setup.md#FR9]

### Rollback Plan

- **What to revert:** the `.env.example` file and the runtime entries appended to `.gitignore`.
- **Revert steps:** `rm .env.example`; restore `.gitignore` to its prior content (keeping the `.agents/state/` line) or revert the commit. [Source: epic.1.mastra-runtime-foundation.md#story-1.3]
- **Impact of rollback:** runtime artifacts/secrets are no longer guarded by gitignore; provider keys undocumented.
- **Rollback complexity:** Simple (two files; `.gitignore` partial revert).

### Technical Constraints

- **Secret hygiene (NFR6):** no secret in any committed file; `.env` git-ignored; `.env.example` carries placeholders only. [Source: prd.mastra-project-setup.md#NFR6]
- **Provider-agnostic (FR7):** `.env.example` lists multiple provider keys; no single provider hard-wired. [Source: prd.mastra-project-setup.md#FR7]
- **Exact ignore set (FR9):** at minimum `node_modules/`, `.env`, `.mastra/`, `dist/`, and the `src/mastra/public/` DB patterns. [Source: prd.mastra-project-setup.md#FR9]

### Project Structure Notes

- **Pre-existing `.gitignore` (append, don't replace):** the repo already has a `.gitignore` with `.agents/state/`. `source-tree.md` lists `.env`/`.env.example` and `.mastra/` at root and the generated DBs under `src/mastra/public/`, consistent with FR9. No structural conflict — just additive editing of an existing file. [Source: source-tree.md#top-level-layout] [Source: git history — commit 6cc27e9]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-01 | 1.1     | Review pass — scoped Task 2 to remaining DB patterns (gitignore base ignores already added by `a89e0e9`); linked GitHub issue #6; status → 📋 Planned | Review-Story |
| 2026-06-01 | 1.2     | Review validated (9/10, READY TO IMPLEMENT); status → Ready for Development | Review-Story |
| 2026-06-01 | 1.3     | Implementation complete — `.env.example` created, DB patterns appended to `.gitignore`; status → Ready for Review | Dev Agent |
| 2026-06-01 | 1.4     | QA review complete — gate PASS (100/100); all ACs verified; status → Ready for Done | QA Agent |
| 2026-06-01 | 1.5     | DoD verification complete — all criteria met; story accepted | Finalise Agent |

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — no test runner for this config-only story; verification via `git status` and `git check-ignore`.

### Completion Notes List

- Created `.env.example` at repo root with all three provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`) and a model-router format comment. Placeholder values only — no real credentials.
- Appended three DB-artifact patterns (`src/mastra/public/*.db`, `*.duckdb`, `*-memory.db`) to the existing `.gitignore`. Base patterns (`node_modules/`, `.env`, `.mastra/`, `dist/`) confirmed already present — not re-added.
- IV1 verified: `git status --short` showed all previously-tracked files still as modified (`M`) — none disappeared. `git check-ignore -v .env src/mastra/public/mastra.db` confirmed correct ignore rules fire; `.env.example` is untracked (not ignored).

### File List

**Created:**
- `.env.example`

**Modified:**
- `.gitignore` (appended `src/mastra/public/*.db`, `*.duckdb`, `*-memory.db`)

## QA Handoff

**Completed**: 2026-06-01
**Developer**: claude-sonnet-4-6 (automated pipeline)
**Branch**: feature/story.1.3.environment-and-gitignore
**PR**: [to be linked after PR creation]

### Summary of Changes

Two files changed:
1. **`.env.example` (new)** — documents the three Mastra provider API keys with placeholder values and a model-router format comment. No real credentials.
2. **`.gitignore` (appended)** — added `src/mastra/public/*.db`, `src/mastra/public/*.duckdb`, `src/mastra/public/*-memory.db` patterns scoped precisely to the Mastra public directory where Studio writes runtime DB artifacts.

### Testing Instructions for QA

1. Open `.env.example` at repo root — confirm `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` are present with placeholder values and a model-router format comment.
2. Open `.gitignore` — confirm `node_modules/`, `.env`, `.mastra/`, `dist/` are present (pre-existing) **and** the three new `src/mastra/public/` DB patterns appear at the bottom.
3. Run `git status --short` — confirm no previously-tracked file is absent (IV1).
4. Run `git check-ignore -v .env src/mastra/public/mastra.db` — confirm `.env` fires `.gitignore:10` and `mastra.db` fires the new pattern.
5. Confirm `.env.example` is listed as untracked (`??`) by git, not ignored.

### Areas Requiring Special Attention

- Ensure the three DB patterns are scoped to `src/mastra/public/` and not broader (e.g. a bare `*.db` at root would over-ignore).
- Verify `.env.example` is NOT in `.gitignore` (it must be committed as documentation).

### Known Limitations

- No test runner — verification is purely via `git status` / `git check-ignore` as specified in the story.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Agent (automated pipeline)
**Testing Date**: 2026-06-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.1.3.qa.1.environment-and-gitignore.md](./story.1.3.qa.1.environment-and-gitignore.md)
- **Gate File**: [story.1.3.gate.1.environment-and-gitignore.yml](./story.1.3.gate.1.environment-and-gitignore.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1)
- **Tests Executed**: N/A (config-only story; verification via git commands)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. All acceptance criteria and IV1 fully verified via `git check-ignore`, `git ls-files`, and `git status`.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Definition of Done - PASSED ✅

**Status:** ACCEPTED
**Accepted on:** 2026-06-01

### QA Report Summary

**QA Report**: `story.1.3.qa.1.environment-and-gitignore.md`
**Gate File**: `story.1.3.gate.1.environment-and-gitignore.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** All 3 criteria met + IV1 verified via `git check-ignore`, `git ls-files`, `git status`
✅ **Verification Tests:** Config-only story — no test runner; verification via git commands (as specified in story)
✅ **PR:** #7 OPEN — https://github.com/Gamaroff/syntact/pull/7
✅ **Documentation:** Changelog (4 entries), Dev Agent Record, inline comments in .env.example and .gitignore
✅ **Security:** No real credentials committed; .env ignored; placeholders only in .env.example (NFR6 satisfied)
✅ **Compliance:** Coding standards met; gitignore patterns scoped precisely; secret hygiene correct
✅ **Performance:** N/A (config-only)
✅ **Reliability:** Patterns scoped to correct directory; no duplicate entries; verified with git

**Detailed Verification Log:** See `story.1.3.dod.1.environment-and-gitignore.md` for complete verification evidence and timestamps.
