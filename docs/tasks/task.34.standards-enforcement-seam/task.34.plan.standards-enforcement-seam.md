---
id: task.34.plan
title: "Implementation Plan: Lint gate"
type: plan
task-ref: task.34.standards-enforcement-seam.md
---

# Implementation Plan: Lint gate

> Requirements & criteria: [task.34.standards-enforcement-seam.md](task.34.standards-enforcement-seam.md)
> Decision: [adr.0003](../../architecture/decisions/adr.0003.library-skill-standards-enforcement-seam.md) (Alternatives considered) · Review: [task.34.review.1](task.34.review.1.standards-enforcement-seam.md)

## Overview

Run the target repo's own lint/typecheck script as a deterministic QA-loop gate, mirroring `runTestRunnerGate` exactly. A pure core (`run-lint.ts`) detects + classifies; the gate wraps it with an injected `runner` seam; Step 2e wires it into the loop. Single source of truth = the repo's lint config. No bespoke checks.

## Phase-by-Phase Implementation Guide

### Phase 1: Pure core + gate

**Files:** `src/mastra/pipeline/gates/run-lint.ts`, `gates/lint-gate.ts` (mirror `run-tests.ts` / `test-runner-gate.ts`)

```ts
// run-lint.ts — pure, type-strip-safe (NO @mastra/core), mirrors run-tests.ts
export function extractLintCommand(packageJsonText: string): string | null {
  try {
    const scripts = (JSON.parse(packageJsonText)?.scripts ?? {}) as Record<string,string>;
    return scripts.lint ? 'lint' : (scripts.typecheck ? 'typecheck' : null);   // presence only; always run via `npm run`
  } catch { return null; }
}

export interface LintRunSummary { status: 'PASS'|'FAIL'|'SKIP'; actionableFeedback: string; rawOutput?: string; }
const MAX = 4000;
export function classifyLintRun(found: boolean, exitCode: number, stdout: string, stderr: string): LintRunSummary {
  if (!found) return { status:'SKIP', actionableFeedback:'' };
  if (exitCode === 0) return { status:'PASS', actionableFeedback:'' };
  const out = `${stdout}\n${stderr}`.trim().slice(0, MAX);
  return { status:'FAIL', actionableFeedback: `Lint/typecheck failed. Fix the reported violations:\n${out}`, rawOutput: out };
}
```

```ts
// lint-gate.ts — mirrors test-runner-gate.ts (injected runner seam, NO requestContext)
import { z } from 'zod';
import { classifyLintRun } from './run-lint.ts';
export const LintVerdictSchema = z.object({ status: z.enum(['PASS','FAIL','SKIP']), actionableFeedback: z.string(), rawOutput: z.string().optional() });
export type LintVerdict = z.infer<typeof LintVerdictSchema>;
export type Runner = (cmd: string, args: string[]) => Promise<{ exitCode: number; stdout: string; stderr: string }>;

export async function runLintGate(runner: Runner, lintScript: string | null): Promise<LintVerdict> {
  if (!lintScript) return { status:'SKIP', actionableFeedback:'' };
  const { exitCode, stdout, stderr } = await runner('npm', ['run', lintScript]);   // `npm run lint` → node_modules/.bin on PATH
  return classifyLintRun(true, exitCode, stdout, stderr);
}

// mirror buildGateFromTestVerdict (qa-loop-body-step.ts:193-226)
export function buildGateFromLintVerdict(v: LintVerdict, cycleNum: number, ids): QaGate { /* top_issues[0].finding = v.actionableFeedback */ }
```

### Phase 2: QA-loop wiring + DoD policy

**`work-item-dod.ts`** — add a lint override + policy resolver (sibling of `testCommandOverride`/`resolveStaticGateConstraints`):

```ts
// inside WorkItemDoDSchema.deterministicConstraints:
lintCommandOverride: z.array(z.string()).optional(),
failOnLint: z.boolean().default(false),

export function resolveLintPolicy(workItemDod, fallback: { failOnLint: boolean }) {
  const dc = workItemDod?.deterministicConstraints;
  return { override: dc?.lintCommandOverride, failOnLint: dc?.failOnLint ?? fallback.failOnLint };
}
```

**`qa-loop-body-step.ts`** — **Step 2e** right after the test-runner gate (Step 2d, lines 597-617), before the `if (!skipJudge)` judge guard:

```ts
// ── Step 2e — Lint Gate (runs the repo's own linter; zero LLM tokens; mirrors Step 2d) ──
if (!skipJudge) {
  const { override, failOnLint } = resolveLintPolicy(state.workItemDod, descriptorLintFallback);
  const runner = (cmd, args) => runRepoCommand(sandbox, cmd, args);
  let lintScript = override ? null : extractLintCommand((await runRepoCommand(sandbox,'cat',['package.json'])).stdout);
  const lintVerdict = override
    ? classifyLintRun(true, ...(await runRepoCommand(sandbox, override[0], override.slice(1))))   // explicit override command
    : await runLintGate(runner, lintScript);
  if (lintVerdict.status === 'FAIL' && failOnLint) {
    gate = buildGateFromLintVerdict(lintVerdict, cycleNum, { epicId, storyId });
    skipJudge = true;                       // → qaFixAgent recovery, re-checked next cycle
  } else if (lintVerdict.status === 'FAIL') {
    console.log(`[qa-loop] Lint Gate advisory (cycle ${cycleNum})`);
  }
}
```

**`story-descriptor.ts`** — supply the fallback policy:
```ts
// descriptorLintFallback threaded via the factory (like other descriptor values)
lintPolicy: { failOnLint: false },
```

### Phase 3: Tests

- `run-lint.spec.ts` — `extractLintCommand` (lint / typecheck / none); `classifyLintRun` (found+exit0 → PASS, found+nonzero → FAIL w/ truncated output, not-found → SKIP).
- `lint-gate.spec.ts` — inject a fake `runner`; assert `PASS`/`FAIL`/`SKIP` and `buildGateFromLintVerdict` shape. No sandbox (seam-injected, like `test-runner-gate.spec`).
- QA-loop **harness** — fixture repo with `scripts.lint` that exits non-zero on a seeded violation: gate FAIL + `failOnLint` → `skipJudge`, `qaFixAgent` invoked; `failOnLint:false` → judge runs; remove `scripts.lint` → `SKIP`, byte-equivalent.

## Key Patterns and References

- **Mirror the test gate exactly** — `test-runner-gate.ts` (injected `runner`, `PASS|FAIL|SKIP`, `buildGateFrom…Verdict`) + Step 2d wiring + `skipJudge`. The lint gate is the same shape with `npm run lint` instead of `npm test`.
- **`npm run <script>`** — run via npm (not the raw command) so `node_modules/.bin` is on PATH (same reasoning as `run-tests-tool.ts:59`).
- **DoD seam reuse** — `lintCommandOverride` sits beside `testCommandOverride` (`work-item-dod.ts:20`); `resolveLintPolicy` mirrors `resolveStaticGateConstraints`. One channel.
- **NFR9** — execute only through the sandbox `runner`, never host `child_process`.
- **Type-strip split** — `run-lint.ts` pure; `lint-gate.ts` imports only `zod`/types.

## Testing Approach
- Unit (strip-types): pure detect/classify + gate via injected runner.
- Integration: QA-loop harness with a seeded lint failure (FAIL/advisory/SKIP paths).
- Regression: QA-loop byte-equivalence when no lint script (`SKIP`).

## Note — pre-existing lint debt
Running the repo's whole-repo lint as a blocking gate can FAIL on violations the change didn't introduce. Ship `failOnLint:false` (advisory) first. A later refinement scopes lint to changed files (`npm run lint -- <files>` where the linter accepts file args, changed files via `git diff --name-only <base>...HEAD` reusing `qa-loop-diff`'s base) — out of scope for v1, recorded in the task Risks.
