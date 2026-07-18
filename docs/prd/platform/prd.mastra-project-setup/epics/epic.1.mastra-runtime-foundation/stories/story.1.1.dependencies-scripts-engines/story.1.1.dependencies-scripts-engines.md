---
epic_number: 1
story_number: 1
title: "Dependencies, scripts & engines"
status: "accepted"
priority: "High"
estimated_effort: 2
created: 2026-06-01
prd_source: "prd.mastra-project-setup.md"
story_type: "infrastructure"
risk_level: "medium"
github_issue: 2
---

# Story 1.1: Dependencies, scripts & engines

**GitHub Issue**: [#2](https://github.com/Gamaroff/syntact/issues/2)

## Status

✅ Accepted

**Review**: ✅ Critical/Important recommendations from `story.1.1.review.1.dependencies-scripts-engines.md` implemented 2026-06-01 (readiness 9.3/10 — READY TO IMPLEMENT)

## Story

**As a** framework maintainer,
**I want** the Mastra runtime and TS toolchain installed with lifecycle scripts,
**so that** the repo has a real, lockfile-pinned dependency graph.

## Acceptance Criteria

1. **AC1:** `mastra` (dev), `@mastra/core`, `zod@^4`, `typescript` (dev), `@types/node` (dev) are installed at `@latest` and recorded in `package.json` + a committed `package-lock.json`. (FR1)
2. **AC2:** `package.json` exposes `dev`/`build`/`start` scripts (FR2) and an `engines` field `node: ">=22.13.0"` (FR3); `"type": "module"` is preserved.
3. **AC3:** `npm install` on a clean checkout completes with no errors. (NFR5)

**Integration Verification:**

- **IV1:** `skills-config.yaml`, `skills-lock.json`, and the `.claude/`/`.agents/` trees are byte-for-byte unchanged. (NFR3/CR1)
- **IV2:** the pre-existing stub `test` script and all `package.json` metadata fields are preserved (only additive edits). (NFR3)
- **IV3:** `package-lock.json` resolves and the install is reproducible. (NFR5)

## Tasks / Subtasks

> Detailed implementation guide: [story.1.1.plan.dependencies-scripts-engines.md](story.1.1.plan.dependencies-scripts-engines.md)

- [x] **Task 1: Install the runtime + TS toolchain at `@latest`** (AC: 1)
  - [x] Install runtime deps: `npm install @mastra/core@latest zod@^4` [Source: prd.mastra-project-setup.md#FR1]
  - [x] Install dev deps: `npm install -D mastra@latest typescript@latest @types/node@latest` [Source: prd.mastra-project-setup.md#FR1]
  - [x] Confirm `@mastra/*` resolved to a real `@latest` version (NOT the aspirational `1.36.0` pin — see Project Structure Notes) [Source: prd.mastra-project-setup.md#FR1]
  - [x] Confirm `package-lock.json` is generated and staged for commit [Source: prd.mastra-project-setup.md#NFR5]
- [x] **Task 2: Add lifecycle scripts and `engines`, additively** (AC: 2)
  - [x] Add `dev` → `mastra dev`, `build` → `mastra build`, `start` → `mastra start` to `scripts` [Source: prd.mastra-project-setup.md#FR2]
  - [x] Add `engines: { "node": ">=22.13.0" }` [Source: prd.mastra-project-setup.md#FR3]
  - [x] Verify `"type": "module"` is preserved and the stub `test` script is left intact [Source: prd.mastra-project-setup.md#IV2]
  - [x] Verify all existing metadata fields (`name`, `version`, `description`, `homepage`, `bugs`, `repository`, `license`, `author`, `main`) are untouched [Source: prd.mastra-project-setup.md#NFR3]
- [x] **Task 3: Verify clean, reproducible install and toolchain isolation** (AC: 3; IV1, IV2, IV3)
  - [x] Run `rm -rf node_modules && npm install` and confirm zero errors [Source: prd.mastra-project-setup.md#NFR5]
  - [x] Run `git status` and confirm `skills-config.yaml`, `skills-lock.json`, `.claude/`, `.agents/` show no modifications [Source: prd.mastra-project-setup.md#NFR3]
  - [x] Confirm `package-lock.json` resolves deterministically (re-run install yields no diff) [Source: prd.mastra-project-setup.md#NFR5]

## Dev Notes

### Previous Story Insights

- This is the **first story** of Epic 1; no previous story context exists. This story is the hard prerequisite for the whole epic — the type-check config (1.2) and the verification spike (1.5) both depend on packages being on disk. [Source: epic.1.mastra-runtime-foundation.md#story-flow]

### Data Models

- No specific guidance found in architecture docs (this story adds no schemas or data models).

### API Specifications

- No specific guidance found in architecture docs (this story adds no API surface).

### File Locations

- Edit the existing repo-root `package.json` (additive only). [Source: source-tree.md#top-level-layout]
- `package-lock.json` is committed at repo root; npm is the package manager. [Source: tech-stack.md#tooling-ops]
- No `src/` tree is created in this story (that is Story 1.4). [Source: source-tree.md#top-level-layout]

### Testing Requirements

- **No automated test runner is introduced** — standing up Vitest/Jest is explicitly Out of Scope; `npm test` remains a stub. [Source: prd.mastra-project-setup.md#out-of-scope-non-goals]
- Verification for this story is mechanical: a clean `npm install` completing with no errors, plus the IV checks below. [Source: prd.mastra-project-setup.md#FR17]

### Manual Testing Steps

**Prerequisites:**

- Node ≥22.13.0 installed (`node --version`); local dev machine confirmed on v24.13.1. [Source: prd.mastra-project-setup.md#existing-technology-stack]
- A clean working tree (`git status` clean before starting).

**Navigation Path:**

- This is a CLI/config story — there is no app UI to navigate. Verification is performed in a terminal at the repo root.

**Verification Steps:**

- **AC1:** Run `npm ls @mastra/core mastra zod typescript @types/node` → expect all five present; inspect `package.json` `dependencies`/`devDependencies` and confirm a `package-lock.json` exists.
- **AC2:** Open `package.json` → expect `scripts.dev`/`scripts.build`/`scripts.start` present, `engines.node` = `">=22.13.0"`, `"type": "module"` still present.
- **AC3:** Run `rm -rf node_modules && npm install` → expect exit 0 with no errors.
- **IV1:** Run `git status --short` → expect no changes to `skills-config.yaml`, `skills-lock.json`, `.claude/`, `.agents/`.
- **IV2:** Diff `package.json` → expect only additive changes (deps, scripts, engines); stub `test` script and metadata untouched.

**Edge Cases / Key Risks:**

- Installing `@mastra/*` at `@latest` may pull a `@mastra/core` whose API diverges from the `1.36.0` the docs assume — this is **expected and intentional**; the divergence is verified in Story 1.5, not resolved here. [Source: prd.mastra-project-setup.md#version-divergence-risk]
- Do **not** run `npm create mastra@latest` — the interactive CLI scaffolder could clobber the existing `docs/`/skills tree. Install by hand. [Source: prd.mastra-project-setup.md#integration-approach]

### Rollback Plan

- **What to revert:** the `package.json` deps/scripts/engines edits and the new `package-lock.json`.
- **Revert steps:** `git checkout -- package.json package-lock.json` (or revert the commit), then `rm -rf node_modules`. [Source: epic.1.mastra-runtime-foundation.md#story-1.1]
- **Impact of rollback:** repo returns to its docs/skills-only state; no runtime present (the state before this epic).
- **Rollback complexity:** Simple (revert PR + delete `node_modules`).

### Technical Constraints

- **Version policy:** install `@mastra/*` at `@latest`, **not** the `1.36.0` pin in `tech-stack.md` (which is aspirational and reconciled in Epic 5). [Source: prd.mastra-project-setup.md#FR1] [Source: prd.mastra-project-setup.md#change-log]
- **`zod`** must be `^4`. [Source: prd.mastra-project-setup.md#FR1] [Source: tech-stack.md#languages]
- **Node `engines`** ≥22.13.0; `"type": "module"` preserved (ESM-only, no CommonJS). [Source: prd.mastra-project-setup.md#FR3] [Source: tech-stack.md#runtime]
- **Additive-only:** must not modify/remove any `docs/`, `.claude/`, `.agents/`, `skills-config.yaml`, `skills-lock.json` content. [Source: prd.mastra-project-setup.md#NFR3] [Source: prd.mastra-project-setup.md#CR1]
- **Gitflow + Conventional Commits** per `git-strategy.md`. [Source: prd.mastra-project-setup.md#NFR9] [Source: prd.mastra-project-setup.md#CR4]

### Project Structure Notes

- **Documented-version conflict (expected):** `tech-stack.md` lists `@mastra/core 1.36.0` (pinned, no caret), `typescript ^6.0.3`, `@types/node ^25.9.1`. The PRD's locked decision **overrides** these for the install: packages go in at `@latest` and the docs are reconciled to whatever actually installs in Epic 5 (Story 5.1, FR16/NFR8). Follow the PRD policy, not the doc pins. [Source: prd.mastra-project-setup.md#FR1] [Source: prd.mastra-project-setup.md#FR16] [Source: tech-stack.md#frameworks-libraries]
- No other structural deviations: `package.json`/`package-lock.json` already live at repo root per `source-tree.md`.

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-01 | 1.1     | Review passed (9.3/10); status aligned to 📋 Planned, GitHub issue #2 linked | Review-Story |
| 2026-06-01 | 1.2     | Implementation complete: @mastra/core@1.37.1 + toolchain installed; scripts + engines added; clean install verified | Dev Agent |
| 2026-06-01 | 1.3     | QA PASS (100/100); Definition of Done verified; status → Accepted | QA/Finalise Agent |

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — no test runner; verification was mechanical (clean install + npm ls + git status).

### Completion Notes List

- Installed `@mastra/core@1.37.1` (latest, not the aspirational 1.36.0 pin from tech-stack.md — expected per PRD FR1 version policy)
- Installed `mastra@1.10.2` (CLI), `zod@4.4.3`, `typescript@6.0.3`, `@types/node@25.9.1`
- Peer dependency warnings for zod@4 vs @ai-sdk/ui-utils-v5 needing zod@^3.23.8 — expected and documented in story as version-divergence-risk; reconciled in Story 1.5
- `package.json` edited additively — all existing metadata fields preserved; stub `test` script intact; `"type": "module"` preserved
- Clean install (rm -rf node_modules + npm install) completed exit 0
- Second install run confirmed no diff in package-lock.json (reproducible)
- IV1 confirmed: skills-config.yaml, skills-lock.json, .claude/, .agents/ unchanged

### File List

**Modified:**
- `package.json` — added scripts (dev/build/start) + engines field; npm wrote deps/devDeps

**Created:**
- `package-lock.json` — deterministic lockfile generated by npm install

## QA Handoff

**Completed**: 2026-06-01
**Developer**: claude-sonnet-4-6 (automated pipeline)
**Branch**: feature/story.1.1.dependencies-scripts-engines
**PR**: [to be added after PR creation]

### Summary of Changes

Installed Mastra runtime + TS toolchain at `@latest` and made additive edits to `package.json`:
- **Resolved versions**: `@mastra/core@1.37.1`, `mastra@1.10.2`, `zod@4.4.3`, `typescript@6.0.3`, `@types/node@25.9.1`
- Added `scripts.dev/build/start` pointing to `mastra dev/build/start`
- Added `engines.node >=22.13.0`
- Generated `package-lock.json` (committed; reproducible across two installs)
- Note: peer dep warnings for zod@4 vs @ai-sdk/ui-utils-v5 are expected (Story 1.5 reconciles)

### Testing Instructions for QA

1. **AC1** — `npm ls @mastra/core mastra zod typescript @types/node` → all five present
2. **AC2** — inspect `package.json`: `scripts.dev/build/start` present, `engines.node = ">=22.13.0"`, `"type": "module"` present
3. **AC3** — `rm -rf node_modules && npm install` → exit 0, no errors
4. **IV1** — `git status --short` → no changes to `skills-config.yaml`, `skills-lock.json`, `.claude/`, `.agents/`
5. **IV2** — `git diff HEAD package.json` → only additive changes; stub `test` script and all metadata fields intact
6. **IV3** — run `npm install` a second time → `git diff package-lock.json` is empty

### Areas Requiring Special Attention

- zod peer dep warnings: expected (zod@4 vs @ai-sdk/ui-utils-v5 needing zod@^3.23.8) — non-blocking, reconciled in Story 1.5
- `node_modules/` is untracked (not in .gitignore yet — Story 1.3 adds it); should remain untracked

### Known Limitations

- No automated test runner (out of scope for this story); `npm test` remains a stub
- `node_modules/` is not gitignored yet — Story 1.3 addresses this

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

- **Full Report**: [story.1.1.qa.1.dependencies-scripts-engines.md](./story.1.1.qa.1.dependencies-scripts-engines.md)
- **Gate File**: [story.1.1.gate.1.dependencies-scripts-engines.yml](./story.1.1.gate.1.dependencies-scripts-engines.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3
- **Integration Verifications**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Two LOW-severity notes documented (zod peer dep warning and missing .gitignore) — both expected and resolved by later stories (1.5 and 1.3 respectively).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Definition of Done — PASSED ✅

**Status:** ACCEPTED
**Accepted Date:** 2026-06-01

### QA Report Summary

**QA Report**: `story.1.1.qa.1.dependencies-scripts-engines.md`
**Gate File**: `story.1.1.gate.1.dependencies-scripts-engines.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 3/3 complete; 3/3 integration verifications complete
✅ **Security:** No hardcoded secrets; public registry deps; no auth surface
✅ **Compliance:** NOT_APPLICABLE (infrastructure story)
✅ **Documentation:** Change Log updated (v1.3); Dev Agent Record complete; File List present; QA artifacts co-located
✅ **PR:** #3 — chore(mastra): install runtime + TS toolchain, add scripts and engines

### Notes

- 2 LOW-severity notes (expected): zod peer dep warning (resolved in Story 1.5); node_modules/ untracked (resolved in Story 1.3)

**Detailed Verification Log:** See `story.1.1.dod.1.dependencies-scripts-engines.md`
