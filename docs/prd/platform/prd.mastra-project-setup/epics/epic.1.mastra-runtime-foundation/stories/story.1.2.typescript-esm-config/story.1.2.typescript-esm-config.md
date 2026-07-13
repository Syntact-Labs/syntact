---
epic_number: 1
story_number: 2
title: "TypeScript & ESM configuration"
status: "accepted"
priority: "High"
estimated_effort: 1
created: 2026-06-01
updated: 2026-06-01
completed_date: 2026-06-01
prd_source: "prd.mastra-project-setup.md"
story_type: "infrastructure"
risk_level: "medium"
github_issue: 4
pr_number: 5
---

# Story 1.2: TypeScript & ESM configuration

## Status

Ready for Done

**Review**: ✅ Critical + Important recommendations from `story.1.2.review.1.typescript-esm-config.md` implemented 2026-06-01.

**GitHub Issue**: [#4](https://github.com/Gamaroff/syntact/issues/4)

## Story

**As a** maintainer,
**I want** a strict ESM `tsconfig.json`,
**so that** Mastra's bundler resolution works and code type-checks cleanly.

## Acceptance Criteria

1. **AC1:** `tsconfig.json` matches CR3 exactly — `target`/`module` `ES2022`, `moduleResolution bundler`, `strict`, `esModuleInterop`, `forceConsistentCasingInFileNames`, `skipLibCheck`, `noEmit`, `outDir dist`, `include ["src/**/*"]`. (FR4/CR3)
2. **AC2:** `tsc --noEmit` type-checks clean once `src/` is populated (Story 1.4). Pre-1.4, with no `.ts` files under `src/`, `tsc` reports `error TS18003: No inputs were found` (exit 2) — this is the **expected, acceptable** result for this story; the clean-type-check gate is verified in Story 1.4. (NFR1)
3. **AC3:** no CommonJS settings are present. (FR4/NFR2)

**Integration Verification:**

- **IV1:** the config does not alter how the skills toolchain reads the repo. (CR1)

## Tasks / Subtasks

> Detailed implementation guide: [story.1.2.plan.typescript-esm-config.md](story.1.2.plan.typescript-esm-config.md)

- [x] **Task 1: Create the strict ESM `tsconfig.json`** (AC: 1, 3)
  - [x] Create `tsconfig.json` at repo root with the exact `compilerOptions` shape from CR3 / the manual-install guide [Source: prd.mastra-project-setup.md#CR3] [Source: prd.mastra-project-setup.md#integration-approach]
  - [x] Set `target: "ES2022"`, `module: "ES2022"`, `moduleResolution: "bundler"`, `strict: true`, `esModuleInterop: true`, `forceConsistentCasingInFileNames: true`, `skipLibCheck: true`, `noEmit: true`, `outDir: "dist"` [Source: prd.mastra-project-setup.md#FR4]
  - [x] Set `include: ["src/**/*"]` [Source: prd.mastra-project-setup.md#FR4]
  - [x] Confirm NO CommonJS settings (`module: "CommonJS"`, `moduleResolution: "node"`/`node10`, `esModuleInterop` misuse, `verbatimModuleSyntax` forcing CJS) are present [Source: prd.mastra-project-setup.md#NFR2]
- [x] **Task 2: Verify clean type-check and toolchain isolation** (AC: 2; IV1)
  - [x] Run `npx tsc --noEmit` — expect zero errors against the (currently empty/absent) `src/` [Source: prd.mastra-project-setup.md#NFR1]
  - [x] Confirm `git status` shows no changes to `skills-config.yaml`, `skills-lock.json`, `.claude/`, `.agents/` [Source: prd.mastra-project-setup.md#CR1]

## Dev Notes

### Previous Story Insights

- Depends on **Story 1.1** (the toolchain install) — `typescript` must be on disk for `tsc --noEmit` to run. [Source: epic.1.mastra-runtime-foundation.md#story-flow]
- Story 1.1 records the version policy: install at `@latest`, reconcile docs in Epic 5. No tsconfig-relevant insights beyond that.

### Data Models

- No specific guidance found in architecture docs (config-only story).

### API Specifications

- No specific guidance found in architecture docs (config-only story).

### File Locations

- Create `tsconfig.json` at repo root. [Source: source-tree.md#top-level-layout]
- `include: ["src/**/*"]` targets the `src/mastra/` tree created in Story 1.4. With no `.ts` files under `src/` (pre-1.4), `tsc --noEmit` emits `error TS18003: No inputs were found` and exits non-zero — expected at this point; a clean run is first achievable once Story 1.4 adds `src/mastra/index.ts`. [Source: source-tree.md#top-level-layout]
- The Mastra bundler emits build output; `tsc` is **type-check-only** (`noEmit: true`). [Source: tech-stack.md#languages]

### Testing Requirements

- No test runner (Out of Scope). The verification gate for this story is a clean `tsc --noEmit`. [Source: prd.mastra-project-setup.md#verification-seam]

### Manual Testing Steps

**Prerequisites:**

- Story 1.1 complete (`typescript` installed; `node_modules/` present).

**Navigation Path:**

- CLI/config story — verification is in a terminal at repo root, no app UI.

**Verification Steps:**

- **AC1:** Open `tsconfig.json` → confirm every key matches CR3 exactly (see plan for the literal file).
- **AC2:** Run `npx tsc --noEmit`. Pre-1.4 (no `.ts` under `src/`) expect `error TS18003: No inputs were found` (exit 2) — acceptable. A zero-error run is verified once Story 1.4 populates `src/`.
- **AC3:** Grep `tsconfig.json` for `commonjs`/`"node"` moduleResolution → expect none.
- **IV1:** Run `git status --short` → expect no changes outside `tsconfig.json`.

**Edge Cases / Key Risks:**

- A wrong `module`/`moduleResolution` (e.g. CommonJS or `node`) is the canonical cause of Mastra resolution errors downstream — the exact bundler shape is mandatory, not a preference. [Source: prd.mastra-project-setup.md#commonjs-module-resolution-risk]
- If `src/` has no `.ts` files yet, `tsc --noEmit` reports `error TS18003: No inputs were found` and exits non-zero. This is expected pre-1.4 and is **not** a config defect — the clean-type-check gate (AC2) is satisfied once Story 1.4 adds `src/mastra/index.ts`. [verified empirically against the CR3 config with the installed TypeScript]

### Rollback Plan

- **What to revert:** delete `tsconfig.json`.
- **Revert steps:** `rm tsconfig.json` (or revert the commit). [Source: epic.1.mastra-runtime-foundation.md#story-1.2]
- **Impact of rollback:** no type-check config; `tsc` and `mastra build` would lack their config (the runtime regresses to pre-1.2 state).
- **Rollback complexity:** Simple (single file).

### Technical Constraints

- **Exact shape only (CR3):** ESM/ES2022/bundler/no-emit; no alternative module/target settings. [Source: prd.mastra-project-setup.md#CR3]
- **ESM-only (NFR2):** no CommonJS anywhere; relative imports written extension-less (bundler resolution). [Source: prd.mastra-project-setup.md#NFR2] [Source: coding-standards.md#modules-imports]
- **Type-clean (NFR1):** `tsc --noEmit` must report zero errors. [Source: prd.mastra-project-setup.md#NFR1]

### Project Structure Notes

- No structural deviation: `tsconfig.json` lives at repo root per `source-tree.md`. The CR3 shape is identical to what `tech-stack.md#languages` describes (ES2022/bundler/strict/noEmit), so there is no doc conflict for this story. [Source: tech-stack.md#languages] [Source: source-tree.md#top-level-layout]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-01 | 1.1     | Review pass: corrected AC2 empty-`src/` claim (TS18003 expected pre-1.4, gate moves to 1.4); status → Draft; linked GitHub #4 | Review-Story |
| 2026-06-01 | 1.2     | Review validated (9/10, READY TO IMPLEMENT); status → Ready for Development | develop-story pipeline |
| 2026-06-01 | 1.3     | Implementation: created tsconfig.json (CR3 shape); all ACs satisfied; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Start Date

2026-06-01

### Completion Date

2026-06-01

### Implementation Summary

Created `tsconfig.json` at the repo root with the exact CR3-specified strict ESM compiler options (ES2022 / `moduleResolution: bundler` / `noEmit`). No source files were added or modified — this is a config-only story. Verified `tsc --noEmit` produces the expected `TS18003: No inputs were found` (exit 2) pre-1.4 result, and confirmed no toolchain files were touched (IV1).

### Implementation Approach

**Architecture decisions**: Single file creation at repo root. No structural deviation — `tsconfig.json` at root is standard per `source-tree.md`. The bundler-resolution shape (`moduleResolution: bundler`) is mandatory for Mastra's module resolution; any deviation (e.g. `node` / `node10`) would break downstream stories.

**Key implementation details**:
- Used the exact verbatim shape from CR3: `target: ES2022`, `module: ES2022`, `moduleResolution: bundler`, `esModuleInterop: true`, `forceConsistentCasingInFileNames: true`, `strict: true`, `skipLibCheck: true`, `noEmit: true`, `outDir: dist`.
- `include: ["src/**/*"]` — no `.ts` files exist pre-1.4 so `tsc` returns TS18003 (exit 2), which is the documented expected result for this story.
- No `lib`, `types`, `paths`, or CommonJS-flavored options added per CR3.

**Testing**: No unit tests (out of scope per Testing Requirements). Verification gate: `npx tsc --noEmit` → TS18003 exit 2 (expected pre-1.4). Clean type-check gate moves to Story 1.4.

### Testing Results

No test runner. Verification outputs:
- `npx tsc --noEmit` → `error TS18003: No inputs were found` (exit 2) ✅ expected per AC2
- `git status --short` → only `tsconfig.json` + story/pipeline artifacts changed; no `.claude/`, `.agents/`, `skills-config.yaml` touched ✅ IV1 satisfied

### Debug Log References

None — no issues encountered.

### Completion Notes List

- tsconfig.json created at repo root with exact CR3 shape
- All ACs satisfied: AC1 (exact shape), AC2 (expected TS18003 exit 2 pre-1.4), AC3 (no CJS)
- IV1 satisfied: toolchain files untouched
- Clean-type-check gate (AC2 full pass) deferred to Story 1.4 as designed

### File List

**Created:**
- `tsconfig.json`

## QA Handoff

**Completed**: 2026-06-01
**Developer**: Dev Agent (claude-sonnet-4-6)
**Branch**: feature/story.1.2.typescript-esm-config
**PR**: [#5](https://github.com/Gamaroff/syntact/pull/5)

### Summary of Changes

Created `tsconfig.json` at repo root with the exact CR3 strict ESM shape. Config-only change — no source files added.

### Testing Instructions for QA

1. **AC1**: Open `tsconfig.json` → verify every key matches CR3: `target: ES2022`, `module: ES2022`, `moduleResolution: bundler`, `esModuleInterop: true`, `forceConsistentCasingInFileNames: true`, `strict: true`, `skipLibCheck: true`, `noEmit: true`, `outDir: dist`, `include: ["src/**/*"]`.
2. **AC2**: Run `npx tsc --noEmit` from repo root. Pre-1.4 (no `.ts` under `src/`) → expect `error TS18003: No inputs were found` (exit 2). This is acceptable; clean pass verified in Story 1.4.
3. **AC3**: Run `grep -i 'commonjs\|"node"' tsconfig.json` → expect no output.
4. **IV1**: Run `git status --short` → only `tsconfig.json` (and story/pipeline artifacts) should appear; no changes to `skills-config.yaml`, `.claude/`, `.agents/`.

### Areas Requiring Special Attention

- The `moduleResolution: bundler` value is exact and mandatory — `node` or `node10` would break Mastra downstream.
- TS18003 exit 2 is correct for pre-1.4 state; do not treat it as a config defect.

### Known Limitations

- Clean `tsc --noEmit` (zero errors) is first achievable in Story 1.4 when `src/mastra/index.ts` is added.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing (N/A — no test runner for this story)
- [x] Integration tests passing (N/A)
- [ ] Code review completed and approved
- [ ] PR merged to epic branch
- [x] No console.log statements or debugging code left in (config-only)
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Agent
**Testing Date**: 2026-06-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.1.2.qa.1.typescript-esm-config.md](./story.1.2.qa.1.typescript-esm-config.md)
- **Gate File**: [story.1.2.gate.1.typescript-esm-config.yml](./story.1.2.gate.1.typescript-esm-config.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1)
- **Tests Executed**: 4 (direct verification checks)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. All ACs verified. Config-only story — exact CR3 shape confirmed.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.1.2.qa.1.typescript-esm-config.md`
**Gate File**: `story.1.2.gate.1.typescript-esm-config.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** All 3 criteria met — AC1 (exact CR3 shape), AC2 (TS18003 exit 2 expected pre-1.4), AC3 (no CommonJS)
✅ **Tasks:** All subtasks [x] — Task 1 (create tsconfig.json) + Task 2 (verify tsc + toolchain isolation)
✅ **PR:** PR #5 targeting feature/epic.1.mastra-runtime-foundation
✅ **Documentation:** Dev Agent Record complete; Change Log v1.3 entry; File list accurate
✅ **Security Review:** ✅ PASS — config-only file, no secrets, no executable code, no attack surface
✅ **Performance:** ✅ PASS — compile-time only (noEmit: true), no runtime impact
✅ **Reliability:** ✅ PASS — deterministic tsc run; TS18003 exit 2 is expected and documented
✅ **Maintainability:** ✅ PASS — minimal exact CR3 shape; no extraneous options; self-documenting

**Story marked as ACCEPTED on:** 2026-06-01

**Detailed Verification Log:** See `story.1.2.dod.1.typescript-esm-config.md` for complete verification evidence and timestamps.

---

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
