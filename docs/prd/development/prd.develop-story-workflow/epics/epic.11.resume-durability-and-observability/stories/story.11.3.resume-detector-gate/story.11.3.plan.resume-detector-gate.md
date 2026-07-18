---
id: story.11.3.plan
title: "Implementation Plan: Resume-detector + artifact re-verification gate"
type: plan
story-ref: story.11.3.resume-detector-gate.md
---

# Implementation Plan: Resume-detector + artifact re-verification gate

> Requirements and acceptance criteria: [story.11.3.resume-detector-gate.md](story.11.3.resume-detector-gate.md)

## Overview

Build the deterministic **calling gate** around the already-existing pure-reasoning `resumeDetectorAgent`
(Story 9.7). The gate runs on resume after the Epic 6 re-materialize gate (FR12a) and after Phase 0
resolve, assembles a completed-stage artifact summary (`verifyArtifacts` + `readStoryStatus` in the clone),
runs the agent, then **deterministically enforces** its HALT contract (FR13), re-verifies the Resume
Artifact Contract before any skip (R3-16), surfaces `deltasSincePause[]` (R3-15), restores completed
analysis outputs from the snapshot (`getStepResult`, R3-26), recognizes a preserved-halt snapshot (D2/FR26),
and makes the commit stage idempotent on re-entry (ADR 0001 §4). All decisions live in step code; the agent
stays pure (ADR 0001 §§1–2).

## Task-by-Task Implementation Guide

### Task 1: Settle placement + HALT mechanics (load-bearing — do first)

**Files to inspect (no edits yet):**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts:82-128` — the linear spine. The gate
  belongs **after** `detectLiteModeStep` (line 89, end of Phase 0 — `resolvedStoryFile`/`epicId`/`storyId`
  are set) and **before** `createBranchStep` (line 90, Stage 1).
- `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:34-37` — the precedent blocking
  variant `{ ok: false, blockingIssues }` "for the assembled workflow to convert into a HALT (R3-14)" — the
  current spine does **not** yet convert it. This story owns the terminal-HALT wiring.
- `src/mastra/workspace/develop-story/cleanup.ts:27-37` — `classifyCleanup`: `terminalReason` `halt`/absent →
  **preserve**. The HALT path MUST set `terminalReason='halt'` to keep the snapshot resumable (D2).

**Decision to record (Dev Agent Record):** HALT mechanism **(A)** deterministic `terminalReason='halt'` +
a `.branch` to a terminal halt step (expected) vs **(B)** native `suspend(payload)` on the preserved
snapshot. Verify the snapshot step-result read API (`getStepResult` or equivalent) against the lockfile
typings under `node_modules/@mastra/core/dist/workflows/*.d.ts` before Task 5.

### Task 2: Resume-detector calling gate

**Files to create:**
- `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts`

**Pattern to follow — agent call (from `qa-loop-body-step.ts:227-234`):**
```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryStateSchema } from '../state';
import { repoRoot } from '../../../tools/develop-story/repo-root';
import { verifyArtifacts } from '../../../tools/develop-story/artifacts';
import { readStoryStatus } from '../../../tools/develop-story/story-status';
import {
  resumeDetectorAgent,
  resumeDetectorOutputSchema,
} from '../../../agents/develop-story/resume-detector-agent';

// outputSchema: discriminated union mirroring the gate's other steps (ok:true continue / ok:false HALT)
const resumeDetectorGateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), recommendedStage: z.number().int() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

export const resumeDetectorGateStep = createStep({
  id: 'resume-detector-gate',
  description: 'Recommend resume stage, re-verify Resume Artifact Contract, HALT on blockers (FR13).',
  inputSchema: z.object({}).passthrough(),
  outputSchema: resumeDetectorGateOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ state, setState, requestContext }) => {
    const workingDir = repoRoot(requestContext);               // FR21 seam — re-materialized clone
    const storyFileAbs = state.resolvedStoryFile;              // absolute, clone-rooted (set in Phase 0)
    // 1. assemble the summary the (tool-less) agent needs
    const status = storyFileAbs ? readStoryStatus({ storyFileAbs }).canonicalStatus : null;
    const storyDirAbs = storyFileAbs ? path.dirname(storyFileAbs) : workingDir;
    const artifacts = verifyArtifacts({ storyDirAbs, epic: state.epicId ?? '', story: state.storyId ?? '' });
    const summary = JSON.stringify({ status, artifacts }, null, 2);
    // 2. run the agent (pure reasoning node — summary injected as message content)
    const result = await resumeDetectorAgent.generate(
      `Completed-stage artifact summary:\n${summary}\n\nFrontmatter status: ${status ?? 'none'}`,
      { requestContext, structuredOutput: { schema: resumeDetectorOutputSchema, jsonPromptInjection: true } },
    );
    const out = result.object; // { recommendedStage, blockingIssues, deltasSincePause }
    // 3. surface deltas (R3-15) + persist recommendedStage/deltas
    // 4. enforce HALT (FR13) + R3-16 (see Task 3 verdict) → Task-1 mechanism
    // ...
  },
});
```

**Key points:**
- `resumeDetectorAgent` is unchanged (`tools: {}`); the summary is injected as message content — the agent
  reads no files (`resume-detector-agent.ts:43-47`).
- `jsonPromptInjection: true` is mandatory (Gemini compatibility — agent NOTE 2).
- Append `out.deltasSincePause` to `state.reportPath` before any skip (R3-15) — reuse an
  `appendFileSync(reportPath, ...)` helper like `qa-loop-body-step.ts:83-86`.

### Task 3: Resume Artifact Contract re-verification (pure helper)

**Files to create:**
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts`
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts`

**Shape (pure, `@mastra/core`-free → loads under strip-types):**
```ts
import type { ArtifactReport } from '../../../tools/develop-story/artifacts';

export type StageVerdict = { stage: number; verified: boolean };

// Map artifact/status signals → per-stage verified flags against the Resume Artifact Contract.
export function verifyStages(input: {
  canonicalStatus: string | null;          // story status (stages 2/3/7 proofs)
  artifacts: ArtifactReport;               // review/qa/gate/dod existence + latestNum
  branchExists: boolean;                   // stage 1
  prOpenOrMerged: boolean;                 // stage 4
  committedAndPushed: boolean;             // stage 8
}): StageVerdict[] { /* ... */ }

// R3-16: a FAILED proof for a stage EARLIER than recommendedStage is a blocking HALT, not a re-run.
export function earlierStageBlockers(verdicts: StageVerdict[], recommendedStage: number): number[] {
  return verdicts.filter((v) => v.stage < recommendedStage && !v.verified).map((v) => v.stage);
}

// QA cycle reconstructed from artifact {num}, never stored (CR6 / ADR 0001 §3).
export function resumedQaCycle(artifacts: ArtifactReport): number {
  return Math.max(artifacts.qa.latestNum ?? 0, artifacts.gate.latestNum ?? 0);
}
```

**Spec scenarios (`node:test`):**
- present proof for a completed stage → `verified: true` (skip).
- missing proof for a stage ≥ recommendedStage → `verified: false` (re-run that idempotent stage).
- `earlierStageBlockers` returns a non-empty list when a stage earlier than `recommendedStage` failed its
  proof → the gate HALTs (R3-16).
- `resumedQaCycle` returns the highest `latestNum` across `.qa`/`.gate`.

The gate step (Task 2) consumes these: a non-empty `earlierStageBlockers(...)` is merged into the HALT
path; `verifyStages` drives which stages are skipped vs re-run.

### Task 4: Preserved-halt recognition → resume-from-halt-step vs start-fresh

**In `resume-detector-gate-step.ts`:** at the top of `execute`, detect
`state.terminalReason === 'halt'` with the `on-halt` gate unset → set/read a `resumeChoice` discriminator
(default offer = `from-halt`; `start-fresh` resets the resumed stage). Keep the surface minimal — a
`resumeData` discriminator on `run.resume(...)` or a state field; the full supervised `on-halt` UX is Epic
13.

**Source anchors:** `cleanup.ts:23-37` (halt → preserve), `state.ts:32-39` (`terminalReason`), epic.11
§Story Flow (Epic 13's `on-halt` gate suspends on the same snapshot).

### Task 5: Restore completed analysis outputs from the snapshot (R3-26)

Using the Task-1-verified `getStepResult` API, read completed-stage analysis-agent outputs from the
persisted snapshot rather than re-invoking the agents. The seven analysis schemas live in
`analysis-outputs.ts`; the snapshot is the replacement for the legacy `.summaries` replay. Assert (trace
check) that no analysis agent for a verified-complete stage is re-dispatched.

### Task 6: Commit-stage re-entry idempotency (ADR 0001 §4)

**Files to modify:**
- `src/mastra/tools/develop-story/commit.ts` — add injectable, relative-import-free git-read helpers.
- `src/mastra/workflows/develop-story/steps/commit-step.ts:49-65` — branch on the re-entry state.

**New helpers in `commit.ts` (mirror the `GitRunner` injection at lines 19-26):**
```ts
/** True when the working tree has staged or unstaged changes (uncommitted work to commit). */
export async function hasUncommittedChanges(args: { workingDir: string; runGit?: GitRunner }): Promise<boolean> {
  const { workingDir, runGit = defaultGitRunner } = args;
  const { stdout } = await runGit(['status', '--porcelain'], workingDir);
  return stdout.trim().length > 0;
}

/** True when local HEAD is ahead of its upstream (a commit exists that has not been pushed). */
export async function hasUnpushedCommits(args: { workingDir: string; branch: string; remote?: string; runGit?: GitRunner }): Promise<boolean> {
  const { workingDir, branch, remote = 'origin', runGit = defaultGitRunner } = args;
  // rev-list count of commits on HEAD not on the remote-tracking branch
  const { stdout } = await runGit(['rev-list', '--count', `${remote}/${branch}..HEAD`], workingDir);
  return Number(stdout.trim()) > 0;
}

/** Push the existing HEAD (no new commit) — closes the crash-between-commit-and-push window. */
export async function pushExisting(args: { workingDir: string; branch: string; credential?: GitCredential; remote?: string; runGit?: GitRunner }): Promise<{ commitHash: string; pushed: boolean }> {
  // resolve HEAD hash, push HEAD:branch with the credentialed URL — reuse the push block from commitAndPush
}
```

**commit-step.ts re-entry branch (replaces the unconditional `stageChanges`+`commitAndPush` at 57-58):**
```ts
if (await hasUncommittedChanges({ workingDir })) {
  await stageChanges({ workingDir });
  const pushed = await commitAndPush({ workingDir, message, branch: storyBranch, credential });
  commitHash = pushed.commitHash;
} else if (await hasUnpushedCommits({ workingDir, branch: storyBranch })) {
  const pushed = await pushExisting({ workingDir, branch: storyBranch, credential }); // committed-but-unpushed → push
  commitHash = pushed.commitHash;
} else {
  // committed-and-pushed → no-op: resolve and return the existing HEAD hash
  commitHash = (await defaultGitRunner(['rev-parse', 'HEAD'], workingDir)).stdout.trim();
}
```

**Spec (`commit.spec.ts` additions):** inject a fake `GitRunner` to drive each branch — uncommitted →
commit+push; clean+ahead → `pushExisting` only (no `git commit`); clean+up-to-date → no-op (no `commit`, no
`push`). Mirror the existing `commit.spec.ts` injection style.

### Task 7: Wire the gate + extend state

**`state.ts` — additive fields (after the Story 10.5 block, ~line 168):**
```ts
recommendedStage: z.number().int().optional()
  .describe('0-based stage ordinal the resume-detector recommends re-entering from (Story 11.3).'),
deltasSincePause: z.array(z.string()).optional()
  .describe('Artifact paths edited since their owning stage completed; surfaced to the report (R3-15).'),
resumeChoice: z.enum(['from-halt', 'fresh']).optional()
  .describe('Preserved-halt offer (D2/FR26): re-enter at the halted stage vs start fresh.'),
```

**`develop-story-workflow.ts` — insert after `detectLiteModeStep` (line 89), before `createBranchStep`:**
```ts
  .then(detectLiteModeStep)        // Phase 0 — lite-mode classification
  .then(asLinkedStep(resumeDetectorGateStep))  // Resume-detector + re-verification gate (FR13, Story 11.3)
  .then(createBranchStep)          // Stage 1
```
If Task 1 picks HALT mechanism (A), wire a `.branch` on the gate's `{ ok }` discriminator: the
`ok:false` arm routes to a terminal halt step (sets `terminalReason='halt'`, surfaces `blockingIssues[]`);
the `ok:true` arm continues to Stage 1. Use `asLinkedStep` for state-driven steps (see the spine's existing
`.branch`/`.dountil` escape-hatch comments at lines 91-116).

### Task 8: Gates

- `npx tsc --noEmit` → exit 0.
- `npm run build` → "Build successful…".
- `npm test` → new `resume-gate-decision.spec.ts` + `commit.spec.ts` additions pass.
- `weatherAgent` still answers (Studio or README `curl`).

## Key Patterns and References

- **Agent calling pattern:** `qa-loop-body-step.ts:227-234` (`.generate(prompt, { requestContext, structuredOutput })` → `result.object`).
- **FR21 clone seam:** `repoRoot(requestContext)` — every file/git path roots here, never `process.cwd()` (`artifact-verification-tool.ts:32-36`).
- **Read-only reconstruction tools:** `verifyArtifacts` (`artifacts.ts:55-84`), `readStoryStatus`/`normalizeStatus` (`story-status.ts:57-91`).
- **State-driven step + `.then` input-link relaxation:** `asLinkedStep` (`develop-story-workflow.ts:55-73`).
- **Commit/push helpers + `GitRunner` injection:** `commit.ts:19-26,81-123`; throw-on-empty at `100-102`.
- **Cleanup preserve-on-halt:** `cleanup.ts:27-37`.
- **ADR 0001 invariants** (engine owns lifecycle; agents pure; reconstruct from ground truth; idempotent re-entry): `adr.0001.pipeline-lifecycle-and-side-effect-ownership.md:52-83`.

## Testing Approach

- **Pure unit (`node --experimental-strip-types --test`):** `resume-gate-decision.spec.ts` (per-stage
  verdict, R3-16 earlier-stage blocker, QA-cycle reconstruction) and `commit.spec.ts` additions (the three
  re-entry branches with an injected `GitRunner`).
- **`tsc --noEmit`** verifies the `@mastra/core`-importing gate step, the workflow wiring, and `commit-step.ts`.
- **Harness-level** (real run / driver script): IV1–IV4 (artifact-delete re-run, HALT-reinvoke offer,
  external-edit delta, commit/push kill-and-resume), IV5 (`weatherAgent`), IV6 (`tsc`).
- Do **not** attempt to `node:test` the gate step / workflow — they import `@mastra/core`, which does not
  load under strip-types (project memory — test-runner-strip-types-constraints).
