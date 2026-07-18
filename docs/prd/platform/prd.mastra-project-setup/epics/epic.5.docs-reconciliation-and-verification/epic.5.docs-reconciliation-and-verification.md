---
epic_number: 5
title: "Docs Reconciliation & Verification"
domain: "platform"
status: "✅ Complete"
priority: "Medium"
estimated_stories: 3
created: 2026-06-01
target_completion: 2026-06-22
completed_date: 2026-06-04
prd_source: "prd.mastra-project-setup.md"
last_reviewed: 2026-06-04
github_issue: 28
---

# Epic 5: Docs Reconciliation & Verification - Brownfield Enhancement

**Review**: ✅ All review recommendations from `epic.5.review.1.docs-reconciliation-and-verification.md` implemented 2026-06-03

## Epic Goal

Make `syntact`'s documentation tell the truth — reconcile `tech-stack.md` and `source-tree.md` to the
versions and layout that actually landed on disk, flag any `prd.develop-story-workflow` assumption the
installed `@mastra/core` invalidates, and capture a repeatable verification procedure — closing the
doc/runtime drift this whole initiative set out to pay down (FR16, FR17, NFR8).

## Epic Description

**Existing System Context:**

- Current relevant functionality: after Epics 1–4, `syntact` is a fully runnable Mastra project — the
  `src/mastra/` composition root with a green example agent, the composite LibSQL+DuckDB store
  (Epic 2), observability exporters + `SensitiveDataFilter` + `PinoLogger` (Epic 3), and per-agent
  memory + evals scorers + editor (Epic 4) — all installed at `@latest` with a committed
  `package-lock.json`. The architecture concept docs (`docs/architecture/concepts/tech-stack.md`,
  `source-tree.md`), however, still carry the **aspirational** `@mastra/core 1.36.0` pin and a layout
  description written before the runtime existed. Story 1.5's operator-verification spike recorded which
  develop-story operator assumptions diverge from the actually-installed version.
- Technology stack: the installed stack from Epics 1–4 (`@mastra/core`, `mastra` CLI, `zod@^4`,
  `@mastra/libsql`, `@mastra/duckdb`, `@mastra/observability`, `@mastra/loggers`, `@mastra/memory`,
  `@mastra/evals`, `@mastra/editor` — all at `@latest`), Node ≥22.13.0, strict ESM/ES2022/bundler
  TypeScript. The authoritative source of version truth is the committed `package-lock.json`.
- Integration points: this epic edits **documentation only** — `docs/architecture/concepts/tech-stack.md`
  and `source-tree.md`, plus `README.md`/`AGENTS.md` for the verification procedure. The runtime
  (`src/mastra/`, `package.json`, the instance composition) is **not** touched. The existing
  `prd.develop-story-workflow` PRD is a separate, owner-reviewed artifact and is **not** silently edited
  here — divergences are flagged for follow-up, not patched in place (CR5). Epic 5 depends on Epics 1–4
  being installed (it needs the real versions and final layout to reconcile against).

**Enhancement Details:**

- What's being added/changed: every version row in `tech-stack.md` is reconciled to the committed
  `package-lock.json` — replacing the `@mastra/core 1.36.0` pin and any other drifted versions, and
  rewriting the "pinned 1.36.0" narrative to reflect the policy/version that actually landed (FR16/NFR8);
  `source-tree.md` is reconciled to the directory layout actually created (FR16); the develop-story
  divergences captured in Story 1.5 are flagged with recommended follow-ups (FR16/CR5); and the
  repeatable verification procedure is documented in `README.md`/`AGENTS.md` (FR17).
- How it integrates: doc-only, non-destructive — no runtime files change. The lockfile drives the version
  tables; the on-disk `src/mastra/` tree drives the layout description; Story 1.5's findings drive the
  divergence flags. The develop-story PRD stays a separately owned artifact (CR5).
- Success criteria: no version statement in `tech-stack.md` contradicts `package-lock.json` (NFR8);
  `source-tree.md` matches the real directory layout (FR16); every develop-story operator assumption is
  verified-or-flagged (FR11/CR5); and a fresh clone following the documented procedure (`npm install` →
  `tsc --noEmit` → `mastra build` → `mastra dev` → invoke example agent) yields a runnable runtime
  (FR17/NFR5).

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** Organize by user value, not technical layers.
- **No Forward Dependencies:** Stories must NOT depend on future stories within the epic. Each must be independently completable.
- **Incremental Technical Setup:** Create infrastructure ONLY in the story that first needs them.

### Stories Overview

| Story | Status      | Priority | Description                                                                 |
| ----- | ----------- | -------- | --------------------------------------------------------------------------- |
| 5.1   | ✅ Complete | High     | Reconcile `tech-stack.md` version rows to the committed `package-lock.json` |
| 5.2   | ✅ Complete | Medium   | Reconcile `source-tree.md` & flag develop-story divergences from Story 1.5  |
| 5.3   | ✅ Complete | Medium   | Capture the repeatable verification procedure in `README.md`/`AGENTS.md`    |

### Story 5.1: Reconcile `tech-stack.md` to the real install

As a framework maintainer,
I want every version in `tech-stack.md` to match the committed `package-lock.json`,
So that the always-load architecture docs stop lying about the installed stack and downstream readers can trust them.

**Acceptance Criteria:**

- **AC1:** every version row in `tech-stack.md` matches the committed `package-lock.json`, replacing the
  aspirational `@mastra/core 1.36.0` pin and any other drifted versions. The **lockfile read at reconcile
  time is authoritative** — it supersedes any recorded version finding, including the PRD's
  `#reconcile-findings` Version row (which recorded `1.37.1` on 2026-06-01 but is now stale: the lockfile
  resolves `@mastra/core 1.38.0`, with `@mastra/memory`, `@mastra/observability`, `@mastra/editor`,
  `@mastra/evals`, and the `mastra` CLI all drifted as well). (FR16/NFR8)
- **AC2:** the "pinned 1.36.0" narrative is updated to reflect the actual policy/version that landed —
  including flipping the "pinned — no caret" policy text to the caret/`@latest`-with-committed-lockfile
  policy that `package.json` actually uses (`@mastra/core` is `^1.38.0`, not pinned).

**Integration Verification:**

- **IV1:** no version statement in `tech-stack.md` contradicts the lockfile. (NFR8)

**Rollback:** revert the doc edit.

### Story 5.2: Reconcile `source-tree.md` & flag develop-story divergences

As a framework maintainer,
I want `source-tree.md` to match the layout actually on disk and any invalidated develop-story assumption flagged,
So that the layout docs are accurate and downstream-PRD divergences are surfaced for an owner decision rather than left silently stale.

**Acceptance Criteria:**

- **AC1:** `source-tree.md` matches the directory layout actually created. (FR16)
- **AC2:** any develop-story PRD assumption invalidated by the installed version is flagged with a
  recommended follow-up — appended to the PRD's reconcile list and/or raised as an issue; the
  develop-story PRD is **not** silently edited here. (CR5) Specifically:
  - Story 1.5 verified the FR11 operator checklist against `@mastra/core 1.37.1`; the runtime now ships
    `1.38.0`, so **re-run the operator checklist against the installed `1.38.0`** before flagging, so the
    verified-or-flagged outcome reflects what actually shipped (not the stale 1.37.1 verification).
  - The one concrete divergence Story 1.5 surfaced — **`createRunAsync` → `createRun()` +
    `run.startAsync()`** (the develop-story PRD/skill text still references `createRunAsync`) — is flagged
    as a recommended follow-up on the develop-story PRD.

**Integration Verification:**

- **IV1:** the existing `prd.develop-story-workflow` PRD remains a separate, owner-reviewed artifact
  (unmodified by this story).

**Rollback:** revert the doc edit.

### Story 5.3: Verification procedure in README/AGENTS

As a framework maintainer,
I want the repeatable verification procedure documented,
So that a fresh clone can reproduce a working runtime with no tribal knowledge.

**Acceptance Criteria:**

- **AC1:** the repeatable verification procedure (`npm install` → `tsc --noEmit` → `mastra build` →
  `mastra dev` → invoke example agent) is documented in `README.md` and/or `AGENTS.md`. (FR17)
- **AC2:** a fresh clone following the procedure yields a runnable runtime. (NFR5)

**Integration Verification:**

- **IV1:** doc-only change; the runtime is untouched.

**Rollback:** revert the doc edit.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Compatibility Requirements

- [x] Existing APIs remain unchanged — doc-only epic; no runtime or instance registration is touched
- [x] `tech-stack.md` version tables become backward-truthful — reconciled to the committed
      `package-lock.json`; the lockfile is authoritative and the docs follow it (NFR8)
- [x] Doc edits follow `documentation-standards.md` conventions; the `prd.develop-story-workflow` PRD is
      left as a separately owned artifact, only flagged (CR5)
- [x] `source-tree.md` matches the on-disk `src/mastra/` layout actually created (FR16)
- [x] Performance impact minimal — documentation changes only; no runtime footprint
- [x] Branches/commits/PR conform to `git-strategy.md` (Gitflow v3.0) + Conventional Commits (CR4/NFR9)

## Risk Mitigation

- **Primary Risk:** the reconciliation is performed from memory or the old aspirational pins rather than
  the actual lockfile/disk — leaving `tech-stack.md` or `source-tree.md` still drifted (re-introducing
  the exact debt this epic exists to pay down), or a develop-story divergence from Story 1.5 is silently
  patched into that PRD instead of being surfaced for its owner (CR5 violation).
- **Mitigation:** Story 5.1 reconciles strictly against the committed `package-lock.json` (IV1 gates on
  "no statement contradicts the lockfile", NFR8); Story 5.2 reconciles `source-tree.md` against the
  on-disk tree and flags — never edits — develop-story divergences, keeping that PRD owner-reviewed (CR5);
  Story 5.3's procedure is validated by a fresh-clone run-through (NFR5). All three are doc-only, so any
  error is contained to documentation and trivially reverted.
- **Rollback Plan:** each story is a self-contained documentation edit — revert the corresponding doc
  change. Reverting any single story returns that doc to its prior (aspirational) state; reverting all
  three returns the docs to their pre-reconciliation form with zero runtime impact (no runtime files were
  ever touched).

## Definition of Done

- [x] All three stories completed with acceptance criteria met
- [x] Every version row in `tech-stack.md` matches the committed `package-lock.json`; the 1.36.0 pin and
      narrative are replaced (FR16/NFR8)
- [x] `source-tree.md` matches the directory layout actually created (FR16)
- [x] Every develop-story operator assumption from Story 1.5 is verified-or-flagged with a recommended
      follow-up; the develop-story PRD is not silently edited (FR11/CR5)
- [x] The repeatable verification procedure is documented in `README.md`/`AGENTS.md` (FR17)
- [x] A fresh clone following the procedure yields a runnable runtime (NFR5)
- [x] No version statement in `tech-stack.md` contradicts the lockfile (NFR8)
- [x] The runtime (`src/mastra/`, `package.json`, instance composition) is unchanged by this epic
- [x] Branches/commits/PR conform to Gitflow + Conventional Commits (CR4/NFR9)

## Completion Tracking

**Epic Progress**: [100%] (3 of 3 stories complete)

**Timeline**:

- **Started**: 2026-06-03
- **Target**: 2026-06-22
- **Completed**: 2026-06-04

**Story Completion**:

- Story 5.1: ✅ Complete (PR #32, merged 2026-06-03)
- Story 5.2: ✅ Complete (PR #34, merged 2026-06-03)
- Story 5.3: ✅ Complete (PR #38, merged 2026-06-04)

**Update Progress**: Calculate as (completed stories / total stories) × 100
