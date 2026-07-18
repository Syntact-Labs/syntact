---
id: story.11.1.plan
title: "Implementation Plan: Snapshot persistence on existing LibSQL store"
type: plan
story-ref: story.11.1.snapshot-persistence.md
---

# Implementation Plan: Snapshot persistence on existing LibSQL store

> Requirements and acceptance criteria: [story.11.1.snapshot-persistence.md](story.11.1.snapshot-persistence.md)

## Overview

This is a **verification-first, thin-wiring** story. Mastra persists workflow run snapshots
automatically to the `storage` instance configured on the `Mastra` class — and that store is
**already registered** (`MastraCompositeStore` with a LibSQL `default`). The work is therefore:
(1) prove the `workflows`/snapshot domain resolves to the existing LibSQL store; (2) prove a run
writes a snapshot row to `mastra.db`; (3) prove no existing table is altered (CR2/NFR6); and only
(4) add an explicit `options.shouldPersistSnapshot` **if** the installed `@mastra/core` default does
not already persist for the states Story 11.2's kill-and-resume needs. Expect **zero or one** small
code edit.

## Task-by-Task Implementation Guide

### Task 1: Confirm the snapshot domain routes to the existing LibSQL default

**Files to inspect (no change expected):**
- `src/mastra/index.ts:57-68` — the `MastraCompositeStore`.

**What to confirm:**
```ts
storage: new MastraCompositeStore({
  id: 'composite-storage',
  default: new LibSQLStore({ id: 'mastra-storage', url: 'file:./mastra.db' }), // ← snapshots land here
  domains: {
    observability: new DuckDBStore({ path: './observability.duckdb' }).observability, // ← ONLY observability is split out
  },
}),
```
Because only `observability` is mapped to DuckDB, the `workflows` domain (which carries snapshots)
falls through to the LibSQL `default`. **No edit needed** — record this as the AC2 evidence.

**Read the real table name** (do not assume) at the repo root:
```bash
# After at least one run has persisted a snapshot:
sqlite3 src/mastra/public/mastra.db "SELECT name FROM sqlite_master WHERE type='table';"
```
Capture the actual snapshot table identifier created by `@mastra/libsql ^1.11.1` into the Dev Agent Record.

### Task 2: Verify Mastra's auto-persist covers the durability case

**Files to inspect:**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts:75-81` — the `createWorkflow({ … options: { onFinish, onError } })` call.
- `src/mastra/workspace/develop-story/cleanup.ts:27-37` — `classifyCleanup` (HALT/suspend → preserve).

**Decision tree:**
- Drive a run to a `suspend()`/HALT point and confirm a snapshot row appears (Task 3). Mastra
  persists automatically on `suspend()`.
- **If** the snapshot is present for the states Story 11.2 needs (suspended + preserved-HALT) → **no code change**. Document "verification-only" in the Dev Agent Record. Stop.
- **If** the default does **not** persist where needed → add `shouldPersistSnapshot`, merged into the
  **existing** `options` bag (never a second `options` arg, never dropping `onFinish`/`onError`):

```ts
// develop-story-workflow.ts — ONLY if Task 3 shows the default doesn't persist where 11.2 needs it.
export const developStoryWorkflow = createWorkflow({
  id: 'develop-story-workflow',
  inputSchema: developStoryInputSchema,
  outputSchema: developStoryWorkflowOutputSchema,
  stateSchema: developStoryStateSchema,
  options: {
    onFinish,
    onError,
    // Additive: widen persistence so durability/HALT snapshots survive a cold process.
    // Verify the exact predicate signature against @mastra/core 1.38.0 before relying on it.
    shouldPersistSnapshot: ({ workflowStatus }) =>
      workflowStatus === 'suspended' || workflowStatus === 'running',
  },
})
```

> Verify the `shouldPersistSnapshot` callback param shape (`{ workflowStatus }`) against the installed
> `@mastra/core` typings before committing — the docs snippet is from `main`, the lockfile is `1.38.0`.
> If extracted as a named predicate for unit-testing, co-locate `should-persist-snapshot.ts` +
> `.spec.ts` (strip-types-safe — pure function, no `@mastra/core` import).

### Task 3: Harness-verify a snapshot row is written

**No files to modify — this is a runtime check.**

```bash
# 1. type-check + build first (cheap, catches wiring errors)
npx tsc --noEmit
npm run build

# 2. capture the baseline table set
sqlite3 src/mastra/public/mastra.db "SELECT name FROM sqlite_master WHERE type='table';" | sort > /tmp/tables-before.txt

# 3. boot and drive the workflow to a snapshot point (Studio Workflows tab, or `mastra api`)
npm run dev   # Studio → Workflows → develop-story-workflow → run to a suspend()/HALT

# 4. confirm the snapshot row + that existing tables are unchanged
sqlite3 src/mastra/public/mastra.db "SELECT name FROM sqlite_master WHERE type='table';" | sort > /tmp/tables-after.txt
diff /tmp/tables-before.txt /tmp/tables-after.txt   # expect: only an ADDED snapshot table, none removed/altered
sqlite3 src/mastra/public/mastra.db "SELECT workflow_name, run_id FROM <snapshot_table> LIMIT 5;"  # ← real name from Task 1
```

Alternatively assert programmatically via `storage.loadWorkflowSnapshot({ workflowName: 'develop-story-workflow', runId })`.

### Task 4: Regression + type-check gates

```bash
npx tsc --noEmit          # IV3 — exit 0
npm run build             # composition still loads
# IV1 — existing weatherAgent still answers (README headless curl):
curl -s -X POST http://localhost:4111/api/agents/weather-agent/generate \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"What is the weather in London?"}]}'
npm test                  # only if a new pure helper + .spec.ts was added
```

## Key Patterns and References

- **Additive `options` merge** — the workflow already destructures `const { onFinish, onError } = createCleanupHooks()` and passes `options: { onFinish, onError }`. Any new option joins that object; a workflow takes a single `options` bag (`develop-story-workflow.ts:47,80`).
- **Composite-store domain routing** — only `observability` → DuckDB; everything else (incl. workflow snapshots) → LibSQL `default` (`index.ts:57-68`).
- **Strip-types testing boundary** — workflow/step/index files import `@mastra/core` and are verified by `tsc`, not `node:test`; only pure helpers get `.spec.ts` (project memory `test-runner-strip-types-constraints`; `develop-story-workflow.spec.ts:1-8`).
- **Secrets never snapshotted** — `credentialsRef` only in state; resolved tokens on `requestContext` (`resolve-credentials-step.ts:19-57`). Do not alter this.
- **ADR 0001** — snapshot persistence is engine-owned durable state; do not reintroduce a `current_step` lock or self-advancing side file.

## Testing Approach

- **Primary:** harness verification (Tasks 3 & 4) — `tsc --noEmit` clean, `mastra build` loads, a real run writes a queryable snapshot row in `mastra.db`, existing `weatherAgent` unaffected.
- **Unit:** only if a `shouldPersistSnapshot` predicate is extracted — a strip-types-safe `should-persist-snapshot.spec.ts` asserting the boolean it returns per `workflowStatus`. The workflow file itself stays `tsc`-verified.
- **No migration test** — there is no migration; the assertion is "snapshot table is additive, pre-existing tables unchanged" via the `sqlite_master` before/after diff.
