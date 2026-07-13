---
id: task.32.plan
title: "Implementation Plan: Interactive CLI runner for clarification gates"
type: plan
task-ref: task.32.clarification-cli-runner.md
---

# Implementation Plan: Interactive CLI Pipeline Runner

> Requirements and success criteria: [task.32.clarification-cli-runner.md](task.32.clarification-cli-runner.md)

## Overview

A thin terminal driver over the existing start/resume mechanics. The only unit-testable logic is the answer parser; the rest is an I/O shell that calls `run.start` and `resumeDevelopStoryRun` in a loop, rendering clarification batches between.

## Pre-implementation Verification

- Read `src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts` for the canonical `createRun()` → `run.start({ inputData, initialState, outputOptions: { includeState: true } })` → inspect `status === 'suspended'` → `resumeDevelopStoryRun(...)` round-trip. The runner reproduces this against real inputs.
- Read `resume-run.ts` `validateResumeSnapshot` to know which `snapshotState` fields must survive (workingDir, branch, credentialsRef, repo coords).
- Confirm the pipeline input schema fields (`src/mastra/pipelines/develop-story/input-schema.ts` and the task variant) so `--file`/repo args map to a valid `inputData`. Note `approvalGates` is a field of this input schema (not `initialState`), and the spine provisions all workspace state from the input — so the runner passes `inputData` only.
- Confirm task.30 shipped `mapClarificationsToResume` + `renderClarificationsComment`.
- Confirm the node/tsx invocation convention (project memory: bare `node` trips an nvm wrapper) — scripts use `node --import tsx`.

## Phase-by-Phase Implementation Guide

### Phase 1: Pure answer parser

**Files:** `scripts/clarification-prompt.ts`, `scripts/clarification-prompt.spec.ts`

```ts
import type { Clarification } from '../src/mastra/agents/develop-story/clarification.ts';
import type { ClarificationSelection } from '../src/mastra/pipeline/gates/clarification-surface.ts';

// One raw line per batch (the runner reads each question separately, so a free-text answer may contain
// commas). Each line is an option number ("2"), an option label ("write"), or the free-text "Other"
// path ("Other: use the legacy scope"). Returns one ClarificationSelection per batch:
//   { label } for a numbered/label pick, { text } for the free-text path (mapClarificationsToResume
//   treats { text } as the AskUserQuestion "Other" answer).
const OTHER = /^other\s*:\s*(.*)$/i;

export function parseClarificationAnswers(rawLines: string[], batches: Clarification[]): ClarificationSelection[] {
  if (rawLines.length !== batches.length) {
    throw new Error(`expected ${batches.length} answers, got ${rawLines.length}`);
  }
  return batches.map((b, i) => {
    const tok = rawLines[i].trim();
    const other = OTHER.exec(tok);
    if (other) {
      const text = other[1].trim();
      if (!text) throw new Error(`empty free-text answer for "${b.header}"`);
      return { text };
    }
    // Integer pick — guard '' (Number('') === 0) and non-integers explicitly.
    if (/^\d+$/.test(tok)) {
      const opt = b.options[Number(tok) - 1];
      if (!opt) throw new Error(`option ${tok} out of range for "${b.header}"`);
      return { label: opt.label };
    }
    const byLabel = b.options.find((o) => o.label.toLowerCase() === tok.toLowerCase());
    if (!byLabel) throw new Error(`no option "${tok}" for "${b.header}"`);
    return { label: byLabel.label };
  });
}

export function printBatches(batches: Clarification[]): string { /* numbered render for the terminal */ }
```

**Spec cases:** numeric picks → `{ label }`; label picks (case-insensitive) → `{ label }`; `Other: <text>` → `{ text }`; empty `Other:` → throws; count mismatch → throws; out-of-range number → throws; unknown label → throws.

### Phase 2: Runner shell

**File:** `scripts/pipeline.ts`

```ts
import { mastra } from '../src/mastra/index.ts';
import { resumeDevelopStoryRun } from '../src/mastra/pipeline/workspace/resume-run.ts';
import { reviewClarificationsResumeSchema } from '../src/mastra/pipeline/gates/payloads/review-clarifications-payload.ts';
import { qaClarificationsResumeSchema } from '../src/mastra/pipeline/gates/payloads/qa-clarifications-payload.ts';
import { mapClarificationsToResume } from '../src/mastra/pipeline/gates/clarification-surface.ts';
import { parseClarificationAnswers, printBatches } from './clarification-prompt.ts';

const schemaForGate = (gate: string) =>
  gate.startsWith('qa') ? qaClarificationsResumeSchema : reviewClarificationsResumeSchema;

async function main() {
  const args = parseArgs(process.argv);            // --kind, --file, --gates
  const workflow = args.kind === 'task' ? mastra.getWorkflow('developTaskWorkflow')
                                        : mastra.getWorkflow('developStoryWorkflow');

  // Single session: start, then resume in-process. `approvalGates` (and repo/cred/ref/baseBranch) are
  // fields of the RUN INPUT (developStoryInputSchema / developTaskInputSchema) — the spine's provision/
  // parse/resolve steps build all workspace state from it, so NO `initialState` is passed.
  const run = await workflow.createRun();
  const runId = run.runId;
  const res = await run.start({
    inputData: buildInput(args),                   // { repoUrl, storyRef|taskRef, credentialsRef, baseBranch, approvalGates, … }
    outputOptions: { includeState: true },
  });
  let { state, status } = res as { state: any; status: string };

  while (status === 'suspended') {
    const payload = state.pendingApproval?.payload;
    if (!payload?.batches) { console.error('Non-clarification gate suspended:', payload?.gate); process.exit(2); }
    console.log(printBatches(payload.batches));
    // One line per question (so free-text answers may contain commas). Prompt hints: number, label, or "Other: …".
    const rawLines: string[] = [];
    for (const b of payload.batches) rawLines.push(await readLine(`${b.header} > `));
    const selections = parseClarificationAnswers(rawLines, payload.batches);
    const resumeData = mapClarificationsToResume(payload.batches, selections, schemaForGate(payload.gate));
    // Pass the IN-MEMORY state straight back as snapshotState (warm re-attach; no storage load).
    const next = await resumeDevelopStoryRun({
      workflow, runId, snapshotState: state, resumeData, outputOptions: { includeState: true },
    });
    ({ state, status } = next as any);
  }
  console.log('Pipeline finished:', status);
}
```
- `readLine` via `node:readline/promises`. Keep all parsing in `clarification-prompt.ts`.
- `buildInput` maps CLI args + `.env` to the run input schema (`developStoryInputSchema` / `developTaskInputSchema`); `--gates a,b` → `approvalGates: ['a','b']`. There is NO `buildInitialState` — the harness sets `initialState` only because it is a throwaway passthrough-input workflow that skips provisioning; the real pipeline provisions from the input.
- **Single-session only** (cross-process `--runId` resume is out of scope — see the task's Out of Scope): `resumeDevelopStoryRun` needs the suspended `snapshotState`, which lives only in this process's memory.

### Phase 3: Scripts + docs

**`package.json`:**
```json
"pipeline": "node --import tsx scripts/pipeline.ts"
```
Usage: `npm run pipeline -- --kind story --file docs/.../story.md --gates review-clarifications,qa-clarifications`.

**`docs/development/pipeline-runner.md`:** flags table, the example above, a note that gates are opt-in and the default (no `--gates`) is fully autonomous (no prompts), and that the runner answers questions in the same session that started the run (cross-process resume-by-runId is a deferred follow-up).

## Key Patterns and References

- Round-trip pattern: `src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts` (`createRun` → `start` → suspended → `resumeDevelopStoryRun`).
- Resume contract + snapshot validation: `src/mastra/pipeline/workspace/resume-run.ts`.
- Keep logic out of the shell: only `parseClarificationAnswers` (+ `printBatches`) is unit-tested; the shell is glue.
- Node invocation: `node --import tsx` (project memory: shell wraps node CLI invocations / harness runner needs tsx).

## Testing Approach

- `npm test` → `clarification-prompt.spec.ts` (pure, strip-safe).
- Manual dogfood run documented in `pipeline-runner.md` (not a CI gate): start a gated run against the dogfood repo, answer a prompt, confirm resume + development proceeds.
- `npm run typecheck && npm run lint`.
