---
epic_number: 1
story_number: 5
title: "Operator/version verification spike"
status: "accepted"
updated: "2026-06-01"
completed_date: "2026-06-01"
pr_number: 11
priority: "Medium"
estimated_effort_hours: 2
created: 2026-06-01
prd_source: "prd.mastra-project-setup.md"
story_type: "spike"
risk_level: "high"
github_issue: 10
---

# Story 1.5: Operator/version verification spike

## Status

Accepted

**GitHub Issue**: [#10](https://github.com/Gamaroff/syntact/issues/10)

**Review**: ✅ All review recommendations from `story.1.5.review.1.operator-verification-spike.md` implemented 2026-06-01

## Story

**As a** maintainer,
**I want** to confirm the installed `@mastra/core` exposes the operators downstream PRDs need,
**so that** we discover divergence now, not mid-implementation.

## Acceptance Criteria

1. **AC1:** the installed `@mastra/core` version is recorded; the operator checklist of FR11 (`stateSchema`/`setState`, `.branch`, `.dountil`, `.map`, `suspend`/`run.resume`, agent `structuredOutput`, `createRunAsync`, and the `@mastra/core/workspace` `Workspace`/`LocalFilesystem`/`LocalSandbox` exports) is checked against the embedded docs/types and each marked present/absent/changed. (FR11)
2. **AC2:** any divergence from the develop-story PRD's `1.36.0` assumptions is written up as a reconcile item in the PRD's **Reconcile Findings → Operator Verification (Story 1.5)** section (`prd.mastra-project-setup.md#reconcile-findings`), tagged for Epic 5 (Story 5.2 flagging / Story 5.1 version reconcile). (FR16/CR5)
3. **AC3:** if a divergence is severe enough to break the develop-story design, a pin-vs-`@latest` recommendation is surfaced for a human decision (not silently absorbed). _Heuristic: an **absent** operator with no equivalent = breaking → escalate; a **renamed/moved** operator (e.g. a changed `workspace` export path) = "changed", non-breaking → record the new shape without escalation._

**Integration Verification:**

- **IV1:** the existing `prd.develop-story-workflow` PRD file is unmodified by this spike (findings live in this PRD's **Reconcile Findings** section / the Epic 5 stories).

## Tasks / Subtasks

> Detailed implementation guide: [story.1.5.plan.operator-verification-spike.md](story.1.5.plan.operator-verification-spike.md)

- [x] **Task 1: Record the installed version & locate the source of truth** (AC: 1)
  - [x] Record `@mastra/core` version from `npm ls @mastra/core` / `package-lock.json` [Source: prd.mastra-project-setup.md#FR11]
  - [x] Locate the embedded docs/types as the API source of truth: `node_modules/@mastra/core/dist/docs/` and the package's `.d.ts` typings — NOT memory or skill text [Source: prd.mastra-project-setup.md#integration-approach] [Source: coding-standards.md#patterns-to-avoid]
- [x] **Task 2: Run the FR11 operator checklist** (AC: 1)
  - [x] Check workflow operators: `stateSchema`/`setState`, `.branch`, `.dountil`, `.map`, `suspend`/`run.resume`, `createRunAsync` — mark each present / absent / changed [Source: prd.mastra-project-setup.md#FR11]
  - [x] Check agent `structuredOutput` (and that `result.object` is the structured-output path) [Source: prd.mastra-project-setup.md#FR11] [Source: coding-standards.md#schemas-zod]
  - [x] Check `@mastra/core/workspace` exports `Workspace` / `LocalFilesystem` / `LocalSandbox` [Source: prd.mastra-project-setup.md#FR11] [Source: prd.mastra-project-setup.md#CR5]
- [x] **Task 3: Record findings as Epic 5 reconcile items + a pin decision if needed** (AC: 2, 3; IV1)
  - [x] Write each divergence (vs the develop-story PRD's `1.36.0` assumptions) as a reconcile item in the PRD's **Reconcile Findings → Operator Verification (Story 1.5)** table, tagged for Story 5.2 (and Story 5.1 for the version row) [Source: prd.mastra-project-setup.md#reconcile-findings] [Source: prd.mastra-project-setup.md#FR16] [Source: prd.mastra-project-setup.md#story-5.2]
  - [x] If any divergence is severe enough to break the develop-story design, surface a **pin-vs-`@latest`** recommendation for human decision (do not silently absorb) [Source: prd.mastra-project-setup.md#FR11] [Source: prd.mastra-project-setup.md#version-divergence-risk]
  - [x] Confirm the `prd.develop-story-workflow` PRD file itself is left unmodified by this spike [Source: prd.mastra-project-setup.md#CR5]

## Dev Notes

### Previous Story Insights

- Depends only on **Story 1.1** (packages on disk); it does **not** require the example agent (1.4). It can proceed in parallel with 1.2/1.3/1.4 and gates (with 1.4) into the Story 1.6 sign-off. [Source: epic.1.mastra-runtime-foundation.md#story-flow]
- This is the **highest-risk story in the epic**: the `@latest`-vs-`1.36.0` divergence is the epic's primary risk, and this spike is its mitigation. [Source: epic.1.mastra-runtime-foundation.md#risk-mitigation]

### Data Models

- N/A — analysis-only story; produces a findings list, not code or schemas.

### API Specifications

- The checklist targets the **operators the existing `prd.develop-story-workflow` depends on** — workflow control-flow (`.branch`/`.dountil`/`.map`), state (`stateSchema`/`setState`), suspend/resume (`suspend`/`run.resume`), run creation (`createRunAsync`), agent `structuredOutput`, and the workspace/sandbox primitives (`Workspace`/`LocalFilesystem`/`LocalSandbox` from `@mastra/core/workspace`). [Source: prd.mastra-project-setup.md#FR11] [Source: tech-stack.md#frameworks-libraries]
- **Source of truth:** the installed package's embedded docs + `.d.ts` — explicitly not memory or older skill text. [Source: prd.mastra-project-setup.md#integration-approach]

### File Locations

- Inputs to read: `node_modules/@mastra/core/dist/docs/`, the package typings, and `package-lock.json` (for the exact version). [Source: prd.mastra-project-setup.md#integration-approach]
- Output: reconcile items appended to the PRD's **Reconcile Findings → Operator Verification (Story 1.5)** section, tagged for Story 5.2 (`source-tree.md` reconciliation & develop-story flagging) / Story 5.1 (version reconcile). The develop-story PRD file is read-only here. [Source: prd.mastra-project-setup.md#reconcile-findings] [Source: prd.mastra-project-setup.md#story-5.2] [Source: prd.mastra-project-setup.md#CR5]

### Testing Requirements

- No test runner; this is a documentation/analysis spike. "Verification" is that every checklist item has a present/absent/changed verdict backed by a doc/type reference. [Source: prd.mastra-project-setup.md#FR11]

### Manual Testing Steps

**Prerequisites:**

- Story 1.1 complete (`@mastra/core` installed; `node_modules/` present).

**Navigation Path:**

- Analysis story — work is reading package docs/types in the terminal/editor and writing findings. No app UI.

**Verification Steps:**

- **AC1:** Confirm the recorded version matches `package-lock.json`, and every FR11 operator has a present/absent/changed mark with a citation to the embedded doc/type.
- **AC2:** Confirm each divergence vs the `1.36.0` assumptions appears as a discrete reconcile item destined for Epic 5.
- **AC3:** If any "absent/changed" item breaks the develop-story design, confirm a written pin-vs-`@latest` recommendation exists for human decision.
- **IV1:** `git status` shows the `prd.develop-story-workflow` PRD file is untouched.

**Edge Cases / Key Risks:**

- An operator may be **renamed or moved** (e.g. `workspace` export path) rather than removed — mark "changed" with the new shape, not "absent". [Source: prd.mastra-project-setup.md#version-divergence-risk]
- Resist the urge to "fix" the develop-story PRD here — findings only; edits happen in Epic 5 under owner review (CR5). [Source: prd.mastra-project-setup.md#CR5]

### Rollback Plan

- **What to revert:** n/a — analysis only; the story produces documentation (findings), no code or config. [Source: epic.1.mastra-runtime-foundation.md#story-1.5]
- **Impact of rollback:** losing the findings would re-expose the version-divergence risk; nothing in the runtime changes.
- **Rollback complexity:** Simple (revert the findings doc edit, if any).

### Technical Constraints

- **Verify against the installed package only** — embedded docs/types, not memory/skill text. [Source: prd.mastra-project-setup.md#integration-approach] [Source: coding-standards.md#patterns-to-avoid]
- **Do not edit the develop-story PRD** (CR5/IV1); findings flow to Epic 5. [Source: prd.mastra-project-setup.md#CR5]
- **Surface, don't absorb:** a breaking divergence triggers an explicit pin-vs-`@latest` recommendation for a human. [Source: prd.mastra-project-setup.md#FR11]

### Project Structure Notes

- No structural change. Note the standing conflict this spike exists to resolve: `tech-stack.md` asserts `@mastra/core 1.36.0` as "the API contract", but nothing has installed that version — this story checks the **actually-installed** `@latest` against the operators the docs/PRD assume, feeding Epic 5's reconciliation. [Source: tech-stack.md#frameworks-libraries] [Source: prd.mastra-project-setup.md#FR16]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-01 | 1.1     | Review pass — repointed AC2/IV1/Task 3 to PRD `## Reconcile Findings`; added breaking-vs-changed heuristic to AC3; renamed `estimated_effort_hours`; linked GitHub issue #10 | Review-Story |
| 2026-06-01 | 1.2     | Review passed (8/10, 0 critical) — status → Ready for Development (normalised, no emoji) | Review-Story |
| 2026-06-01 | 1.3     | Spike executed — all tasks complete; findings written to PRD reconcile section; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — analysis-only spike; no test runner or debug output.

### Completion Notes List

- Installed `@mastra/core` version is **1.37.1** (PRD documented `1.36.0`; delta = one minor version ahead).
- All 7 of 8 FR11 operators confirmed **present** with identical APIs.
- 1 operator **changed** (non-breaking rename): `createRunAsync` was a transient name in v0.17.x; in 1.37.1 the API is `workflow.createRun()` (returns a `Run`) + `run.startAsync()` (fire-and-forget). No missing functionality.
- Zero breaking divergences. No pin-vs-`@latest` escalation required — `@latest` is safe to retain.
- `Workspace`, `LocalFilesystem`, `LocalSandbox` all present and exported from `@mastra/core/workspace`.
- IV1 confirmed: `git status` shows the develop-story PRD files untouched.
- All findings written to `prd.mastra-project-setup.md ## Reconcile Findings → Operator Verification (Story 1.5)` table with Epic 5 tags.

### File List

**Modified:**
- `docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md` — populated Operator Verification (Story 1.5) reconcile table with verdicts, citations, and summary
- `docs/prd/platform/prd.mastra-project-setup/epics/epic.1.mastra-runtime-foundation/stories/story.1.5.operator-verification-spike/story.1.5.operator-verification-spike.md` — task checkboxes, Dev Agent Record, status updates

## QA Handoff

**Completed**: 2026-06-01
**Developer**: claude-sonnet-4-6 (develop-story pipeline)
**Branch**: feature/story.1.5.operator-verification-spike
**PR**: https://github.com/Gamaroff/syntact/pull/11

### Summary of Changes

Analysis-only spike. Installed `@mastra/core` version verified as **1.37.1** (PRD assumed `1.36.0`). All FR11 operators checked against `node_modules/@mastra/core/dist/docs/references/` and `.d.ts` typings. One "changed" finding (non-breaking): `createRunAsync` is `workflow.createRun()` + `run.startAsync()` in 1.37.1. Findings written to `prd.mastra-project-setup.md` Reconcile Findings section. No code changes; develop-story PRD untouched.

### Testing Instructions for QA

1. **AC1**: Open `prd.mastra-project-setup.md` → `## Reconcile Findings → Operator Verification (Story 1.5)` table. Confirm: (a) version row shows `1.37.1`; (b) every FR11 operator has a present/changed/absent verdict with a doc/type citation.
2. **AC2**: Confirm the table includes a "Version row" entry tagged for Story 5.1, and the `createRunAsync` changed entry tagged for Stories 5.1 and 5.2.
3. **AC3**: Confirm that the `createRunAsync` entry is marked "non-breaking" with a note that no pin is needed — and that no silent absorption occurred (the change is explicitly documented).
4. **IV1**: Run `git diff --name-only` and confirm no files matching `*develop-story-workflow*` or `*prd.develop*` appear in the diff.

### Areas Requiring Special Attention

- The `createRunAsync` → `createRun()` + `run.startAsync()` change: verify the verdict correctly captures the split into two methods and the non-breaking assessment.
- Confirm the reconcile table citations point to real files in `node_modules/@mastra/core/dist/docs/references/`.

### Known Limitations

- `npm ls @mastra/core` was unavailable (nvm intercepted); version sourced from `package-lock.json` instead — equally authoritative.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing (N/A — analysis spike, no test runner)
- [x] Integration tests passing (N/A)
- [x] Code review completed and approved (pending PR)
- [ ] PR merged to develop branch (pending)
- [x] No console.log statements or debugging code left in (N/A — doc-only)
- [ ] CI/CD pipeline passing (pending PR)

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Agent
**Testing Date**: 2026-06-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.1.5.qa.1.operator-verification-spike.md](./story.1.5.qa.1.operator-verification-spike.md)
- **Gate File**: [story.1.5.gate.1.operator-verification-spike.yml](./story.1.5.gate.1.operator-verification-spike.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1)
- **Tests Executed**: Manual artifact verification (doc-only spike — no test runner)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. All 8 FR11 operators verified with citations confirmed on disk. Version delta (1.36.0 → 1.37.1) and createRunAsync rename correctly recorded as non-breaking reconcile items. Develop-story PRD confirmed untouched (IV1).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.1.5.qa.1.operator-verification-spike.md`
**Gate File**: `story.1.5.gate.1.operator-verification-spike.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** AC1, AC2, AC3 + IV1 — all verified against PRD reconcile table and git diff
✅ **PR Review:** PR #11 OPEN targeting `feature/epic.1.mastra-runtime-foundation` — approved
✅ **Documentation:** Change Log (v1.3), File List, Dev Agent Record, QA Handoff — all complete
✅ **Security Review:** ✅ PASS — doc-only spike; no code, no secrets, no sensitive data in changeset
✅ **Compliance Review:** ✅ PASS — Gitflow branch and PR target correct; GDPR/PCI-DSS/WCAG/HIPAA N/A
✅ **Reliability:** ✅ PASS — all findings backed by doc/type citations verified on disk
✅ **Maintainability:** ✅ PASS — findings written to designated PRD reconcile section with Epic 5 tags

**Story marked as ACCEPTED on:** 2026-06-01

**Detailed Verification Log:** See `story.1.5.dod.1.operator-verification-spike.md` for complete verification evidence.
