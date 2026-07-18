---
epic_number: 5
story_number: 2
title: "Reconcile source-tree.md & flag develop-story divergences"
status: "accepted"
priority: "Medium"
estimated_effort_hours: 4
created: 2026-06-03
updated: 2026-06-03
completed_date: 2026-06-03
prd_source: "prd.mastra-project-setup.md"
story_type: "documentation"
risk_level: "low"
dependencies: [1, 2, 3, 4]
github_issue: 29
pr_number: 34
---

# Story 5.2: Reconcile source-tree.md & flag develop-story divergences

## Status

Accepted

**Review**: ✅ All review.2 recommendations from `story.5.2.review.2.reconcile-source-tree.md` implemented 2026-06-03 — corrected the stale Git History Insights section (commit `54ad077` already partly reconciled the doc) and marked the `*-memory.db` drop as already-committed in Task 2 + the reconciliation table. Review.1 critical fixes confirmed landed. See review.2 report for details.

**GitHub Issue**: [#29](https://github.com/Gamaroff/syntact/issues/29)

## Story

**As a** framework maintainer,
**I want** `source-tree.md` to match the layout actually on disk and any invalidated develop-story assumption flagged,
**so that** the layout docs are accurate and downstream-PRD divergences are surfaced for an owner decision rather than left silently stale.

## Acceptance Criteria

1. **AC1:** `source-tree.md` matches the directory layout actually created. (FR16)
2. **AC2:** any develop-story PRD assumption invalidated by the installed version is flagged with a recommended follow-up — appended to the PRD's reconcile list and/or raised as an issue; the develop-story PRD is **not** silently edited here. (CR5) Specifically:
   - Story 1.5 verified the FR11 operator checklist against `@mastra/core 1.37.1`; the committed lockfile now resolves **`1.38.0`** (Story 5.1 landed the `^1.38.0` bump), so **re-confirm the operator checklist against `1.38.0`** before flagging, so the verified-or-flagged outcome reflects what actually shipped (see the Critical Reconcile Truth note in Dev Notes — the committed `package-lock.json` resolves `@mastra/core 1.38.0`, matching the epic AC2; the earlier `1.37.1` verification is the stale number).
   - The one concrete divergence Story 1.5 surfaced — **`createRunAsync` → `createRun()` + `run.startAsync()`** (the develop-story PRD text still references `createRunAsync`) — is flagged as a recommended follow-up on the develop-story PRD.

### Integration Verification

- **IV1:** the existing `prd.develop-story-workflow` PRD remains a separate, owner-reviewed artifact (unmodified by this story). (CR5)

### Rollback

Revert the doc edit (doc-only change). See **Rollback Plan** in Dev Notes.

## Tasks / Subtasks

> Detailed implementation guide: [story.5.2.plan.reconcile-source-tree.md](story.5.2.plan.reconcile-source-tree.md)

- [x] **Task 1: Capture the actual on-disk layout (the reconcile truth)** (AC: 1)
  - [x] List the real tree under `src/mastra/` and the repo root from the working tree — `find src -maxdepth 3` and `ls -a` at root. Do **NOT** describe the layout from memory or from the old aspirational `source-tree.md` (see Critical Reconcile Truth in Dev Notes). The working tree is the authoritative layout source for this story.
  - [x] Note which directories named in `source-tree.md` **do not exist on disk** (`src/mastra/workflows/` only — `src/mastra/scorers/` **does** exist post-Epic-4 merge, holding `weather-scorer.ts`) and that no separate `src/mastra/public/*-memory.db` file has materialised (`Memory()` inherits the LibSQL default, so memory threads live in `mastra.db`).
  - [x] Note which top-level files named in `source-tree.md` **do not exist yet** (`README.md`, `AGENTS.md`) and which on-disk entries are **missing from the doc** (`project.yml`).
- [x] **Task 2: Reconcile the "Top-level layout" tree block** (AC: 1)
  - [x] Edit the `src/mastra/` subtree so it reflects what actually exists: `index.ts`, `agents/`, `tools/`, `scorers/` (holds `weather-scorer.ts` post-Epic-4 merge), `public/`. Represent **only `workflows/`** as a **convention placeholder for future code** (clearly marked not-yet-created), not as an existing directory — non-destructive, preserves scaffold intent (see the placeholders decision in Dev Notes). [Source: docs/architecture/concepts/source-tree.md#top-level-layout]
  - [x] Reconcile the `public/` comment: on disk it currently holds `mastra.db` + `observability.duckdb` (+ WAL/SHM sidecars). `@mastra/memory` **is** installed (Epic 4 merged), but `Memory()` inherits the LibSQL default so memory threads persist in `mastra.db` — **no separate `*-memory.db` file is created**. **Already satisfied: commit `54ad077` dropped the `*-memory.db` pattern** — the committed comment already reads `mastra.db incl. memory threads, *.duckdb`. Verify this live; keep the memory-thread note intact and do **not** re-introduce `*-memory.db`. (gitignore line 35 still covers the pattern defensively.) [Source: .gitignore lines 33–41; src/mastra/index.ts; commit 54ad077]
  - [x] Reconcile the repo-root entries: confirm `skills-lock.json`, `.env`/`.env.example`, `tsconfig.json`, `skills-config.yaml`, `.mastra/` are accurate; add the missing `project.yml` (GitHub tracker-sync config); decide on `README.md`/`AGENTS.md` per the not-yet-created decision in Dev Notes (they are Story 5.3's deliverable — represent as planned, do not assert they exist).
- [x] **Task 3: Reconcile the "Where things go" / "Registration" conventions** (AC: 1)
  - [x] Keep the workflow/scorer/tool/agent placement conventions (they describe where code goes) but ensure no sentence asserts that **`workflows/`** already contains code (`scorers/` does — it holds `weather-scorer.ts`). [Source: docs/architecture/concepts/source-tree.md#where-things-go]
  - [x] Confirm the **Registration** section matches `src/mastra/index.ts` — the instance registers `agents`, `scorers`, `storage`, `logger`, `observability`, `editor`. **`workflows` is the one constructor key in the doc's example `new Mastra({ ... })` that is NOT yet registered** (no workflows exist). Reconcile the example argument list so it does not overstate `workflows` as registered. [Source: src/mastra/index.ts]
- [x] **Task 4: Re-confirm the operator checklist against the committed lockfile (`1.38.0`), then flag the develop-story divergence** (AC: 2 — IV1)
  - [x] Read the committed lockfile's resolved `@mastra/core` version (`git show HEAD:package-lock.json`). It resolves **`1.38.0`** (Story 5.1 landed the `^1.38.0` bump). Re-confirm the operator checklist against `1.38.0`; the lockfile is authoritative over any recorded number (see Critical Reconcile Truth). Do **NOT** read `node_modules/` versions.
  - [x] Re-confirm the FR11 operator verdicts recorded in `prd.mastra-project-setup.md` → **Reconcile Findings → Operator Verification (Story 1.5)** still hold for `1.38.0` (Story 1.5 verified 7/8 present, `createRunAsync` changed, zero breaking against `1.37.1`; confirm no regression at `1.38.0`). Note: the PRD's Reconcile Findings version row still reads `1.37.1` because **Story 5.1 owns that version-row correction** and is not yet developed — cite `1.38.0` in your flag and cross-reference 5.1. [Source: prd.mastra-project-setup.md#reconcile-findings]
  - [x] Flag the `createRunAsync` → `createRun()` + `run.startAsync()` divergence as a **recommended follow-up on the develop-story PRD**: append a "Develop-story flagging (Story 5.2)" entry to the PRD's Reconcile Findings section (citing `1.38.0`) naming the affected `prd.develop-story-workflow.md` lines, **and** raise it as a GitHub issue for the develop-story PRD owner. Do **NOT** edit `prd.develop-story-workflow.md`. [Source: prd.mastra-project-setup.md#reconcile-findings] [Source: epic.5 — Story 5.2 AC2/IV1]
- [x] **Task 5: Verify accuracy and that the develop-story PRD is untouched** (AC: 1, 2 — IV1)
  - [x] Re-read `source-tree.md` top-to-bottom and confirm every directory/file it names either exists on disk or is clearly marked planned/convention.
  - [x] Run the verification commands in **Manual Testing Steps** and confirm `git diff --name-only` shows **no** change to any `*develop-story-workflow*` / `*prd.develop*` file (IV1).

## Dev Notes

### ⚠️ Critical Reconcile Truth (read first — anti-drift)

This story exists to stop the layout docs lying. The two ways to re-introduce drift are (a) describing the tree from the old aspirational `source-tree.md` instead of the **actual working tree**, and (b) flagging the operator checklist against a **stale version number** instead of the committed lockfile. As reconciled to the current baseline (2026-06-03, post Epic-4 merge + rebase):

1. **The committed `package-lock.json` resolves `@mastra/core` → `1.38.0`.** Story 1.5 originally verified against `1.37.1`, but Story 5.1 has since landed the `^1.38.0` bump (committed). The epic's AC2 is therefore correct: re-confirm against **`1.38.0`** — the `1.37.1` verification is the stale number. The lockfile supersedes any recorded/parenthetical number; verify with `git show HEAD:package-lock.json`, not `node_modules/`. [Source: story.5.1 — `^1.38.0` bump; package-lock.json]
2. **Read the on-disk layout, not the doc.** AC1 is satisfied only when `source-tree.md` matches what `find src` / `ls -a` actually show — not what the current doc claims. The current doc is the thing being corrected. Note `src/mastra/scorers/` **exists** (Epic 4 merged); only `workflows/` is a not-yet-created placeholder.
3. **This story is doc-only.** It must NOT run `npm install`/`npm ci`, must NOT touch `package.json`/`package-lock.json` or anything under `src/mastra/`, and must NOT edit `prd.develop-story-workflow.md` (CR5/IV1). Reading the working tree and the committed lockfile is the extent of its inputs.

**Recommended read commands:** `find src -maxdepth 3 | sort` and `ls -a` (layout truth); `git show HEAD:package-lock.json` (version truth, immune to node_modules drift).

### Actual on-disk layout (current — verify live before applying)

Captured from the working tree at story creation (2026-06-03). [Source: `find src`; `ls -a` at repo root]

```
src/mastra/
├── index.ts            # exists — composition root
├── agents/
│   └── weather-agent.ts
├── tools/
│   └── weather-tool.ts
├── scorers/            # exists (Epic 4 merged)
│   └── weather-scorer.ts
└── public/
    ├── mastra.db (+ .db-wal, .db-shm)        # LibSQL default store (also holds memory threads)
    └── observability.duckdb (+ .duckdb.wal)  # DuckDB observability domain
```

> Note: `workflows/` is **not** on disk (no workflows authored yet) — it is the only `src/mastra/`
> subtree entry that must be represented as a planned/convention placeholder. `scorers/` is real.

**Repo root** (relevant entries): `src/`, `docs/`, `.mastra/` (`bundler-config.mjs`, `mastra-packages.json`, `output/`), `skills-config.yaml`, `skills-lock.json`, `package.json`, `package-lock.json`, `tsconfig.json`, `.env`, `.env.example`, `project.yml`, `.agents/`, `.claude/`.

### source-tree.md reconciliation table (current expected — verify live before applying)

| Item in `source-tree.md` today | On disk? | Action |
| --- | --- | --- |
| `src/mastra/index.ts` | ✅ exists | Keep |
| `src/mastra/agents/` | ✅ exists (`weather-agent.ts`) | Keep |
| `src/mastra/tools/` | ✅ exists (`weather-tool.ts`) | Keep |
| `src/mastra/public/` | ✅ exists (`mastra.db`, `observability.duckdb`) | Keep; reconcile contents comment |
| `src/mastra/workflows/` | ❌ **not created** | Mark as convention placeholder (future code), not an existing dir |
| `src/mastra/scorers/` | ✅ **exists** (`weather-scorer.ts`) — ⚠️ was "not created" pre-epic.4 merge | Keep — now a real directory (Epic 4 merged) |
| `public/*-memory.db` | ❌ no separate file — `Memory()` inherits the LibSQL default, so threads persist in `mastra.db` | ✅ **already dropped in commit `54ad077`** (comment now reads `mastra.db incl. memory threads, *.duckdb`) — verify live, do not re-introduce |
| `README.md` | ❌ **not created** (Story 5.3 deliverable) | Represent as planned; do not assert it exists |
| `AGENTS.md` | ❌ **not created** (Story 5.3 deliverable) | Represent as planned; do not assert it exists |
| `skills-lock.json` | ✅ exists | Keep |
| `.mastra/` | ✅ exists | Keep |
| `.env` / `.env.example` | ✅ exist | Keep |
| `tsconfig.json` / `package.json` / `package-lock.json` / `skills-config.yaml` | ✅ exist | Keep |
| `project.yml` | ✅ exists, **missing from doc** | **Add** — GitHub tracker-sync config (consumed by sync sub-skills) |
| `.agents/` / `.claude/` | ✅ exist, not in doc | Optional — agent tooling dirs; mention or intentionally omit (recommend a one-line note) |

> **Placeholders decision (mirrors Story 5.1's "mark-as-planned, not delete"):** **`workflows/`** is part of the project's intended scaffold and the "Where things go" conventions reference it, but it does **not** exist on disk. The non-destructive reconcile is to **keep it as a clearly-labelled convention placeholder** (where future workflow code will live) rather than deleting the convention — but the **"Top-level layout" tree must not present `workflows/` as an existing directory**. `scorers/` is **real** (holds `weather-scorer.ts`, Epic 4 merged) and stays in the layout block as existing. The honest split: the *layout block* shows what's on disk (incl. `scorers/`); the *conventions section* additionally describes where future `workflows/` code goes.

### Develop-story divergence to flag (AC2)

Story 1.5's spike (against `1.37.1`) found exactly **one** divergence vs the develop-story PRD's `1.36.0` assumptions; re-confirm it still holds at the committed-lockfile version `1.38.0`:

- **`createRunAsync` → `createRun()` + `run.startAsync()`** — non-breaking rename/split. `createRunAsync` was a transient name in v0.17.x; as of `1.38.0` it is `workflow.createRun()` (returns a `Run`) + `run.startAsync()` (fire-and-forget, returns `{ runId }`). No missing functionality; the split API is richer, not absent. No pin needed. [Source: prd.mastra-project-setup.md#reconcile-findings — Operator Verification (Story 1.5)]

The develop-story PRD still references the old `createRunAsync()` at these lines (read-only — for the flag, **do not edit**): [Source: `grep -n createRunAsync docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md`]

- `prd.develop-story-workflow.md:286` — "Runs are created via `workflow.createRunAsync()` then started with …"
- `prd.develop-story-workflow.md:323` — "Runs are created via `workflow.createRunAsync()`. `.branch` …"
- `prd.develop-story-workflow.md:361` — "A run is created via `workflow.createRunAsync()`; native `suspend()` …"
- `prd.develop-story-workflow.md:483` — integration-risk note referencing `createRunAsync`
- `prd.develop-story-workflow.md:616` — AC verification note referencing `createRunAsync`
- `prd.develop-story-workflow.md:770` — operator summary referencing `createRunAsync`

**How to flag (two channels, neither edits the develop-story PRD):**
1. Append a **"Develop-story flagging (Story 5.2)"** entry to `prd.mastra-project-setup.md` → `## Reconcile Findings`, with the recommended follow-up: "update the six `createRunAsync()` references in `prd.develop-story-workflow.md` to `createRun()` + `run.startAsync()` — owner-reviewed edit, out of Epic 5 scope per CR5."
2. Raise a **GitHub issue** against the develop-story PRD owner capturing the same recommendation (the create-story tracker step can create this, or run `/create-issue`).

### Epic-4-not-installed gap (related flag) — ✅ RESOLVED 2026-06-03

> **⚠️ SUPERSEDED (baseline shift).** This flag was written when the branch was based on `develop`
> *before* Epic 4. `epic.4.memory-evals-editor` (stories 4.1/4.2/4.3, all accepted) has since been merged
> into `develop` and this branch rebased onto it. So `@mastra/memory`/`@mastra/evals`/`@mastra/editor`
> are now installed and imported, `src/mastra/scorers/weather-scorer.ts` exists, and `index.ts` registers
> `scorers` and `editor`. Epic 5's "Epics 1–4 installed" dependency is now **met**. When this story is
> developed, reconcile `source-tree.md` against this new baseline:
> - `src/mastra/scorers/` is a **real directory** (not a placeholder).
> - The **Registration** section must show the instance registering `agents`, `scorers`, `storage`,
>   `logger`, `observability`, `editor` (Task "confirm Registration matches index.ts" below was written
>   against the pre-epic.4 instance and is now inverted — `scorers`/`editor` *are* registered).
> - Drop the `public/*-memory.db` pattern: `Memory()` inherits the LibSQL default, so threads live in
>   `mastra.db` (no separate memory DB file).
> - `workflows/` remains a genuine convention placeholder (still not created).
>
> The original (now-historical) flag text follows.

`@mastra/memory`, `@mastra/evals`, `@mastra/editor` are **not** in `package.json`, **not** in the committed lockfile, and **not** imported under `src/mastra/`; `epic.4.memory-evals-editor` has no stories drafted. This is why `scorers/` and `public/*-memory.db` are not on disk. Epic 5's stated dependency on "Epics 1–4 installed" is therefore currently **unmet**. Story 5.1 already noted this; Story 5.2 owns develop-story/PRD divergence flagging, so record it here too as a flag for the epic owner (it does not block this story, which reconciles the *actual* layout). [Source: story.5.1 Dev Notes — Epic-4 follow-up flag]

### File Locations

- **Files edited by this story:**
  - `docs/architecture/concepts/source-tree.md` — the layout reconcile (AC1).
  - `docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md` — append the "Develop-story flagging (Story 5.2)" entry to `## Reconcile Findings` (AC2).
  - (Optional, AC2) a new GitHub issue for the develop-story follow-up.
- **Files read but NOT edited:** `src/mastra/index.ts`, `package-lock.json`, `.gitignore`, `prd.develop-story-workflow.md` (read-only — IV1/CR5).
- Do **not** edit `tech-stack.md` (Story 5.1), `README.md`/`AGENTS.md` (Story 5.3), `package.json`, `package-lock.json`, or anything under `src/mastra/`.

### Project Structure Notes

- This is a content reconcile within an existing always-load doc (`source-tree.md`) plus an append to the PRD reconcile section — not a structural/layout change to the repo.
- Documentation edits must follow `docs/development/documentation-standards.md` conventions (markdown formatting, tables). [Source: epic.5 — Compatibility Requirements]
- No conflict with `unified-project-structure` — the whole point is to make `source-tree.md` match reality.

### Testing

- **No automated test suite applies.** `tech-stack.md` records "No test runner is configured yet (`npm test` is a stub)." [Source: docs/architecture/concepts/tech-stack.md#tooling--ops] This story is verified by **content cross-check against the working tree and committed lockfile**, not unit/integration tests.
- Verification standard: **AC1 — every directory/file named in `source-tree.md` exists on disk or is clearly marked planned/convention; IV1 — the develop-story PRD is byte-for-byte unchanged.** The Manual Testing Steps below are the verification procedure of record.

### Manual Testing Steps

**Prerequisites:**
- Repo checked out; working tree clean (so the on-disk layout and committed lockfile equal the committed state).
- No need to run the app — this is a doc-only reconcile.

**Verification Steps:**
- **AC1 (layout match):** Compare the edited `source-tree.md` against the real tree:
  ```bash
  find src -maxdepth 3 | sort        # actual src/mastra layout
  ls -a | grep -vE '^\.git$|node_modules'   # actual repo-root entries
  ```
  Expect: every directory/file the doc presents as *existing* is in this output (including `scorers/weather-scorer.ts`); `workflows/`, `*-memory.db`, `README.md`, `AGENTS.md` appear only as clearly-labelled planned/convention entries; `project.yml` is now present in the doc.
- **AC1 (no phantom dirs):** confirm the "Top-level layout" block does not list `workflows/` as an existing directory (it must be a planned placeholder). `scorers/` **may** be listed as existing — it is real on disk.
- **AC2 (flag recorded):** `grep -n "Develop-story flagging (Story 5.2)" docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md` → expect a match; the entry names the affected `prd.develop-story-workflow.md` lines and the `createRunAsync` → `createRun()` + `run.startAsync()` recommendation.
- **AC2 (version truth):** `git show HEAD:package-lock.json | grep -A2 '"node_modules/@mastra/core"'` → confirm the flag was reasoned against the committed-lockfile version (`1.38.0`), not the stale `1.37.1`.
- **IV1 (develop-story PRD untouched):**
  ```bash
  git diff --name-only | grep -i 'develop-story\|prd.develop' && echo "VIOLATION" || echo "OK — PRD untouched"
  ```
  Expect: `OK — PRD untouched`.

**Edge Cases / Key Risks:**
- **Layout-from-memory trap:** describing `workflows/` as present because the old doc or the scaffold convention implies it. Always reconcile against `find src` — `workflows/` is absent, `scorers/` is present.
- **Version-staleness trap:** citing the old `1.37.1` verification. The committed lockfile resolves `1.38.0` — read `git show HEAD:package-lock.json` and cite `1.38.0`.
- **CR5 trap:** the temptation to just fix the six `createRunAsync()` lines in `prd.develop-story-workflow.md`. That PRD is owner-reviewed — flag only, never edit (IV1).

### Rollback Plan

- **What to revert:** `docs/architecture/concepts/source-tree.md` and the appended `## Reconcile Findings` entry in `prd.mastra-project-setup.md` (and close the GitHub issue if one was raised).
- **Revert steps:** `git revert` the story's commit, or `git checkout --` the two edited docs before commit. No migrations, no build, no runtime artifacts involved.
- **Impact of rollback:** `source-tree.md` returns to its prior aspirational state; the develop-story flag is lost (re-exposing the un-surfaced `createRunAsync` divergence). Zero runtime impact — no runtime files were touched.
- **Rollback complexity:** **Simple** (revert two doc edits). No database migration; nothing reversible-or-not to consider.

### Git History Insights

- `source-tree.md` was first authored in `02577ff docs(prd): import develop-story-workflow PRD and supporting docs` — **before** the Epic 1–3 runtime existed — and was **partially reconciled** in `54ad077 docs(epic.5): reconcile docs to epic.4-installed baseline after rebase`, which already dropped the `public/*-memory.db` pattern (the comment now reads `mastra.db incl. memory threads, *.duckdb`) and lists `scorers/` correctly. The doc is therefore **no longer fully aspirational**: the genuine remaining drift is that `workflows/`, `README.md`, and `AGENTS.md` are still shown as existing (should be planned/convention) and `project.yml` is missing. [Source: `git log --oneline -- docs/architecture/concepts/source-tree.md`]
- Epics 1–4 landed `index.ts`, `agents/`, `tools/`, `scorers/`, the composite store DBs, observability, logging, memory, evals, and the editor — but **no** `workflows/`. The instance registers `agents`, `scorers`, `storage`, `logger`, `observability`, `editor`; `workflows` is the one constructor key not yet registered. [Source: `git log --oneline`; src/mastra/index.ts]
- Story 1.5 wrote its operator findings to `prd.mastra-project-setup.md ## Reconcile Findings` (not the develop-story PRD) — the established, CR5-safe destination this story appends to as well. [Source: story.1.5 File List]

## QA Handoff

**Completed**: 2026-06-03
**Developer**: Dev Agent (develop-story pipeline, run 1)
**Branch**: feature/story.5.2.reconcile-source-tree
**PR**: [to be added at Step 4]

### Summary of Changes

Doc-only reconcile in three moves (no code/runtime files touched):

1. **`docs/architecture/concepts/source-tree.md` (AC1):**
   - **Top-level layout block:** demoted `workflows/` to a clearly-labelled *planned convention placeholder* (it is not on disk); kept `scorers/` as a **real** existing dir with `weather-scorer.ts` (Epic 4 merged); annotated `agents/`/`tools/`/`scorers/` with their example files; reconciled the `public/` comment to list the actual DBs present (`mastra.db` incl. memory threads, `observability.duckdb`); **added the missing `project.yml`**; marked `README.md`/`AGENTS.md` as *(planned, Story 5.3)*; added a note that `.agents/`/`.claude/` live at root but are omitted from the application-layout view.
   - **"Where things go":** the workflow bullet now reads as *where workflow code will live* (none authored yet).
   - **"Registration":** corrected the example to `new Mastra({ agents, scorers, storage, logger, observability, editor })` — verified against `src/mastra/index.ts` — and noted `workflows` is **not yet registered** (joins additively when the first workflow ships). Previously the doc overstated `workflows` as registered.
2. **`docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md` → `## Reconcile Findings` (AC2):** appended a **"Develop-story flagging (Story 5.2)"** entry, re-confirmed against the **committed lockfile** (`@mastra/core` resolves **1.38.0** — verified via `git show HEAD:package-lock.json`; cross-referenced Story 5.1 for the version-row correction). The entry flags the `createRunAsync` → `createRun()` + `run.startAsync()` divergence (non-breaking) and names the affected `prd.develop-story-workflow.md` lines.
3. **GitHub issue #33 (AC2 second channel):** raised for the develop-story PRD owner capturing the same recommendation — [#33](https://github.com/Gamaroff/syntact/issues/33). `prd.develop-story-workflow.md` was **not** edited (CR5/IV1).

### Testing Instructions for QA

Run the **Manual Testing Steps** below (the verification of record — no automated suite applies). In brief:
- **AC1:** `find src -maxdepth 3 | sort` and `ls -a` — confirm every dir/file `source-tree.md` presents as *existing* is in the output (incl. `scorers/weather-scorer.ts`, `project.yml`); `workflows/`, `README.md`, `AGENTS.md` appear only as planned/convention.
- **AC2 (flag):** `grep -n "Develop-story flagging (Story 5.2)" docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md` → expect a match.
- **AC2 (version truth):** `git show HEAD:package-lock.json | grep -A1 '"node_modules/@mastra/core"'` → `1.38.0`.
- **IV1:** `git diff --name-only | grep -i 'develop-story\|prd.develop'` → expect **no** match (PRD untouched).

### Areas Requiring Special Attention

- **Version-truth premise:** the pre-develop surface-map subagent misreported the committed `@mastra/core` as `1.37.1`; this was caught and **verified directly** as `1.38.0` (`git show HEAD:package-lock.json`). The flag and all version citations use the verified `1.38.0`.
- **IV1 boundary:** `prd.develop-story-workflow.md` is read-only throughout — the flag lives only in `prd.mastra-project-setup.md` + issue #33.

### Known Limitations

- The PRD's Reconcile-Findings **Version row** still reads `1.37.1` by design — that correction is owned by **Story 5.1** (not yet developed); the new flag entry notes this explicitly and cites `1.38.0`.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [ ] Unit tests written and passing — N/A (doc-only; no test runner configured, `npm test` is a stub)
- [ ] Integration tests passing (if applicable) — N/A (doc-only)
- [ ] Code review completed and approved — pending QA (Step 5)
- [ ] PR merged to develop branch — pending (story PR targets the epic branch)
- [x] No console.log statements or debugging code left in — N/A (doc-only)
- [ ] CI/CD pipeline passing — N/A (no CI configured)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

- **QA Report**: `story.5.2.qa.1.reconcile-source-tree.md`
- **Gate File**: `story.5.2.gate.1.reconcile-source-tree.yml`
- **Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** AC1 (source-tree.md matches disk), AC2 (develop-story flag in PRD + issue #33, version `1.38.0` confirmed), IV1 (develop-story PRD untouched)
- ✅ **PR:** #34 → epic branch (open, pending merge)
- ⚠️ **Tests:** N/A — no test runner configured (`npm test` is a stub); verified by content cross-check per the story's Manual Testing Steps
- ✅ **Documentation:** `source-tree.md` reconciled; Change Log updated
- ⚠️ **Security / Compliance:** N/A — doc-only change; CR5 boundary (develop-story PRD untouched) respected

**Story marked as ACCEPTED on:** 2026-06-03

**Detailed Verification Log:** See [story.5.2.dod.1.reconcile-source-tree.md](./story.5.2.dod.1.reconcile-source-tree.md).

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-03
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.5.2.qa.1.reconcile-source-tree.md](./story.5.2.qa.1.reconcile-source-tree.md)
- **Gate File**: [story.5.2.gate.1.reconcile-source-tree.yml](./story.5.2.gate.1.reconcile-source-tree.yml)

### Test Coverage Summary

- **Acceptance Criteria Verified**: 2/2 (AC1, AC2) + IV1
- **Tests Executed**: N/A — doc-only; verified by content cross-check (no test runner configured)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues. `source-tree.md` matches the on-disk layout (AC1); the develop-story `createRunAsync` divergence is flagged in the PRD Reconcile Findings (re-confirmed against committed lockfile `1.38.0`) and via GitHub issue #33 (AC2); the develop-story PRD is byte-for-byte unchanged (IV1).

## QA Report

- [story.5.2.qa.1.reconcile-source-tree.md](./story.5.2.qa.1.reconcile-source-tree.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date       | Version | Description                           | Author   |
| ---------- | ------- | ------------------------------------- | -------- |
| 2026-06-03 | 1.0     | Initial draft created by Scrum Master | SM Agent |
| 2026-06-03 | 1.1     | Created GitHub issue #29; linked as sub-issue of epic #28 (board: P2, 4h) | SM Agent |
| 2026-06-03 | 1.2     | Baseline shift: epic.4 merged to develop + branch rebased onto it. `scorers/` now exists, memory/evals/editor installed; Epic-4-not-installed gap resolved; change-inventory rows + Registration expectations updated for re-development; `dependencies` → [1,2,3,4] | dev |
| 2026-06-03 | 1.3     | Review (review.1) fixes: completed the half-applied baseline shift across AC2, Critical Reconcile Truth, on-disk layout block, Tasks 1–4, Manual Testing Steps & Edge Cases — inverted version premise to committed-lockfile `1.38.0`, corrected `scorers/` (real) vs `workflows/` (placeholder), fixed Registration facts, removed the resolved Epic-4-not-installed flag; re-synced the plan file in full | Review-Story |
| 2026-06-03 | 1.4     | Synced review.1 body changes to GitHub issue #29 (updated Overview + AC1/AC2 to the 1.38.0 / scorers-real baseline); board Estimate 4h + Priority P2 re-mirrored | sync-github-story |
| 2026-06-03 | 1.5     | Review (review.2) fixes: corrected the stale Git History Insights section (commit `54ad077` already partly reconciled source-tree.md — dropped `*-memory.db`, fixed `scorers/`); marked the `*-memory.db` drop as already-committed in Task 2 + reconciliation table (was instructing a no-op). Review.1 critical fixes confirmed landed. Outcome: READY | Review-Story |
| 2026-06-03 | 1.6     | review.2 PASS (8/10, zero critical) — status promoted Draft → Ready for Development | Review-Story |
| 2026-06-03 | 1.7     | Develop: reconciled `source-tree.md` (workflows/ → planned placeholder, scorers/ kept real, project.yml added, README/AGENTS marked planned, public/ DBs + Registration corrected against index.ts) (AC1); appended "Develop-story flagging (Story 5.2)" to PRD Reconcile Findings citing committed lockfile `1.38.0` (AC2); raised GitHub issue #33 for develop-story PRD owner (AC2); verified IV1 (develop-story PRD untouched). All 5 tasks complete; status → Ready for Review | Dev Agent |
| 2026-06-03 | 1.8     | QA review (qa.1) PASS 100/100, zero issues — status → Ready for Done | QA Engineer |
| 2026-06-03 | 1.9     | Finalise: DoD verified (dod.1) — all ACs + IV1 met, QA gate PASS. Status → accepted; PR #34; issue #29 closed; board → Done | Finalise |
