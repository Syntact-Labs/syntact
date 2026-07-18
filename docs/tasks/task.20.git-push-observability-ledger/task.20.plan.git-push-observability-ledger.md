---
id: task.20.plan
title: "Implementation Plan: Per-stage git/push observability ledger"
type: plan
task-ref: task.20.git-push-observability-ledger.md
---

# Implementation Plan: Per-stage git/push observability ledger

> Requirements and success criteria: [task.20.git-push-observability-ledger.md](task.20.git-push-observability-ledger.md)

## Overview

The data already exists at every push site (`commitAndPush`/`pushExisting` return `{ commitHash, pushed }`; `reportOutOfScopeUntracked` returns excluded paths) — it's just discarded. This task captures it and writes a durable `## Git Ledger` + `## Out-of-Scope` record into the implementation report, plus surfaces intermediate hashes in step outputs. No git behaviour changes; additive only; develop-story byte-equivalence preserved.

## Phase-by-Phase Implementation Guide

### Phase 1: Report ledger helpers

**File:** `src/mastra/tools/develop-story/implementation-report.ts`

Add two additive helpers. **Important:** the existing private `appendToSection` (`implementation-report.ts:203-215`) *no-ops when the heading is missing* (`if (!m) return content; // section missing → skip`), and `reportSkeleton` (`:54-81`) seeds Decisions/Issues/Approvals/QA Cycle History but **not** `## Git Ledger`/`## Out-of-Scope`. So these helpers need **new bootstrap-or-append logic** that creates the heading on first write, then appends — calling `appendToSection` alone writes nothing (silently-empty ledger). Do **not** add the headings to `reportSkeleton`: that makes them appear in every report and breaks byte-equivalence ("sections only appear when written"). Keep the module relative-import-free (`node:` builtins only) so it stays strip-types-safe.

```ts
/** Append one Git Ledger row (bootstraps `## Git Ledger` on first write). */
export function appendGitLedgerRow(args: {
  reportPath: string;
  stage: string;          // 'create-pr' | 'qa-fix' | 'commit'
  cycle?: number;         // qa-fix cycle, omitted elsewhere
  commitHash: string;
  pushed: boolean;
}): void {
  const short = args.commitHash.slice(0, 9);
  const label = args.cycle ? `${args.stage} (cycle ${args.cycle})` : args.stage;
  const row = `- ${label} — \`${short}\` — ${args.pushed ? 'pushed' : 'no-op (already pushed)'}`;
  // read → ensure `## Git Ledger` exists (append the heading at EOF if missing) → appendToSection → write.
  // NB: appendToSection no-ops on a missing heading, so the bootstrap step is mandatory, not optional.
}

/** Record out-of-scope untracked files left uncommitted by the allowlist (bootstraps the section). */
export function appendExcludedUntracked(args: {
  reportPath: string;
  stage: string;
  paths: string[];
}): void {
  if (!args.paths.length) return;
  // ensure `## Out-of-Scope (not committed)` exists (bootstrap if missing) →
  // appendToSection(content, 'Out-of-Scope (not committed)', paths.map(p => `- [${stage}] \`${p}\``))
}
```

Reuse the existing private `appendToSection` for the **append** step and the injectable `read`/`write` seams (do not re-implement file I/O), but add a small **heading-bootstrap** step in front of it — there is no existing bootstrap helper, and `appendStageTransition`'s sections work only because `reportSkeleton` pre-seeds them. Canonical heading strings: `Git Ledger` and `Out-of-Scope (not committed)` — keep them identical across helper, tests, and prose.

### Phase 2: Wire the three push sites

**`src/mastra/pipeline/steps/create-pr-step.ts` (line 101):**
```ts
// before: await commitAndPush({ workingDir, message, branch: headBranch, credential });
const { commitHash, pushed } = await commitAndPush({ workingDir, message, branch: headBranch, credential });
if (reportPath) appendGitLedgerRow({ reportPath, stage: 'create-pr', commitHash, pushed });
// capture exclusions (scope branch already computed at :98-100):
if (scope.length > 0) {
  const excluded = await reportOutOfScopeUntracked({ workingDir, scope });
  if (reportPath) appendExcludedUntracked({ reportPath, stage: 'create-pr', paths: excluded });
}
```
- `reportPath` is resolved later (`:123-132`) — hoist or reuse `state.reportPath`/`ensureReportForStory` so the ledger write has a path. Add `commitHash` to the success output: `return { ok: true, prUrl: prRef.url, commitHash }` (extend `createPrOutputSchema`).

**`src/mastra/pipeline/loops/qa-loop-body-step.ts` (push at `:750`, exclusions at `:749` — grep `commitAndPush`; line refs drift as siblings land):**
```ts
const { commitHash, pushed } = await commitAndPush({ workingDir, message, branch: state.storyBranch ?? '', credential, dryRun: false });
appendGitLedgerRow({ reportPath, stage: 'qa-fix', cycle: cycleNum, commitHash, pushed });
if (scope.length > 0) {
  const excluded = await reportOutOfScopeUntracked({ workingDir, scope });
  appendExcludedUntracked({ reportPath, stage: 'qa-fix', paths: excluded });
}
```
- Note: the existing `reportOutOfScopeUntracked` call is at `:749` (return discarded) — capture it. Add `lastFixCommitHash` to `qaLoopBodyOutputSchema` (`:239`) and the cycle/continue return objects.

**`src/mastra/pipeline/steps/commit-step.ts` (exclusions only — NO ledger row, review Q3):**
```ts
// Do NOT add a commit-stage ledger row or a hash progressNote. The commit's own hash is resolved at
// :143 — AFTER finaliseReport (:105), assertReportFinalised (:110), and stageReport+commitAndPush
// (:136-137). A row written after :143 is neither in the pushed report nor gate-checked, and dirties
// the report post-final-commit; moving appendStageTransition after the commit trips assertReportFinalised
// (commit row still ⏳ Pending at :110). Leave appendStageTransition({stage:'commit'}) at :104 note-less;
// the final hash is already returned via the step output (`return { ok: true, commitHash }`, :158).
//
// DO capture exclusions — written at :134, BEFORE stageReport (:136), so they land in the pushed report:
const scope = [state.storyDir, ...(state.lastFilesModified ?? [])].filter(Boolean) as string[]; // :132
if (scope.length > 0) {
  const excluded = await reportOutOfScopeUntracked({ workingDir, scope });
  if (reportPath) appendExcludedUntracked({ reportPath, stage: 'commit', paths: excluded });
}
```
- The existing `appendStageTransition({ reportPath, stage: 'commit' })` at `:104` stays exactly as-is (note-less).

### Phase 3: State (optional) + tests

**Pipeline state module (optional):** add `excludedUntracked: z.array(z.string()).optional()` and/or `gitLedger: z.array(...).optional()`. **Add them wherever the sibling `lastFilesModified` field is declared — that is `src/mastra/pipeline/state/pipeline-state.ts:132`, not `work-item-extension.ts`** — so they compose the same way. Keep the **report** the primary durable channel; state fields are a convenience for resume/telemetry and must be additive (default-absent) to preserve CR1/CR2. If they add cost/risk, skip — the report ledger is sufficient for the success criteria.

**Tests:**
- `implementation-report.git-ledger.spec.ts`: `appendGitLedgerRow` **creates `## Git Ledger` on first write into a freshly-bootstrapped report** (guards the silently-empty-ledger failure — assert the row is actually present), appends subsequent rows, is idempotent on re-append (resume); `appendExcludedUntracked` no-ops on empty, lists on non-empty, bootstraps its heading.
- Step/harness: stub `commitAndPush` → known `{ commitHash, pushed }`; assert ledger row + Pipeline-Progress note per intermediate site (create-pr, qa-fix). Commit stage: assert **no** ledger row and exclusions captured.
- Byte-equivalence: a develop-story run that pushes once and excludes nothing produces a report with a Git Ledger but no Out-of-Scope section; assert `assertReportFinalised` still passes.

## Key Patterns and References

- **Section-append idiom:** `appendStageTransition` + private `appendToSection` (`implementation-report.ts:223-259`) — the template for the **append** step (the new helpers must add their own heading-bootstrap in front; `appendToSection` no-ops on a missing heading). Do not hand-roll read/write — reuse the injectable `read`/`write` seams.
- **Push return shape:** `commitAndPush`/`pushExisting → { commitHash, pushed }` (`commit.ts:179, 212, 255, 271`).
- **Exclusions:** `reportOutOfScopeUntracked → string[]` (`commit.ts:132-152`) — currently `console.warn`-only.
- **Completion gate (don't break it):** `assertReportFinalised` keys on `## Pipeline Progress` pending rows + Final Status + Finished (`implementation-report.ts:353-379`) — new sections must be invisible to it (verified: it only reads those three anchors).
- **Shared-step factory:** the three steps back both pipelines via `createDevelopPipeline` — byte-equivalence (CR1/CR2) constraint.

## Testing Approach

- `npm test` for co-located report specs; `node --import tsx --test <harness>` for full-step paths (memory `harness-runner-needs-tsx`).
- `tsc --noEmit` + `biome lint` (changed files) clean before PR.
- Gate on the existing develop-story report/harness staying green.
