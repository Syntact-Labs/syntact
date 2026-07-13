---
id: task.56.plan
title: "Implementation Plan: Deterministic Format Gate (self-heal format failures in the QA loop)"
type: plan
task-ref: task.56.deterministic-format-gate.md
---

# Implementation Plan: Deterministic Format Gate

> Requirements and success criteria: [task.56.deterministic-format-gate.md](task.56.deterministic-format-gate.md)

## Overview

Add a self-healing Format Gate to the QA loop as a structural twin of the Lint Gate (task.34). The
gate runs the target repo's own `format:check`; on failure it runs the repo's `format:write`,
re-checks, and — if the check now passes — commits the formatting diff into the cycle. The whole module
is `@mastra/core`-free so it loads under the strip-types `.spec.ts` runner, and every command runs
through `runRepoCommand` (NFR9). The reference implementation is `gates/lint-gate.ts`; copy its shape
and add the write+re-check leg.

## Phase-by-Phase Implementation Guide

### Phase 1 — `gates/format-gate.ts`

**Files to create:** `src/mastra/pipeline/gates/format-gate.ts`,
`src/mastra/pipeline/gates/format-gate.spec.ts`.

**Pattern source:** `gates/lint-gate.ts` (verbatim structure for verdict schema, `Runner` type,
`MAX_OUTPUT_CHARS` truncation, and `buildGateFrom*Verdict`).

**Verdict + runner (copy from lint-gate, add `HEALED`):**

```ts
import { z } from 'zod';
import type { QaGate } from '../../agents/shared/qa-gate-output.ts';

export const FormatGateVerdictSchema = z.object({
  status: z.enum(['PASS', 'HEALED', 'FAIL', 'SKIP']),
  actionableFeedback: z.string(),
  rawOutput: z.string().optional(),
});
export type FormatGateVerdict = z.infer<typeof FormatGateVerdictSchema>;

// Structurally identical to LintRunner — the QA loop injects (cmd,args)=>runRepoCommand(sandbox,...).
export type FormatRunner = (
  cmd: string,
  args: string[],
) => Promise<{ exitCode: number; stdout: string; stderr: string }>;

const MAX_OUTPUT_CHARS = 4000;
```

**`runFormatGate` — the key difference from `runLintGate` is the write+re-check self-heal leg:**

```ts
export async function runFormatGate(
  runner: FormatRunner,
  checkCommand: string[] | undefined,
  writeCommand: string[] | undefined,
): Promise<FormatGateVerdict> {
  if (!checkCommand || checkCommand.length === 0) {
    return { status: 'SKIP', actionableFeedback: 'No format:check command configured — Format Gate skipped.' };
  }

  const check = await runner(checkCommand[0], checkCommand.slice(1));
  if (check.exitCode === 0) return { status: 'PASS', actionableFeedback: '' };

  // Self-heal: run the repo's writer, then re-check ONCE (no loop — bounded + deterministic).
  if (writeCommand && writeCommand.length > 0) {
    await runner(writeCommand[0], writeCommand.slice(1));
    const recheck = await runner(checkCommand[0], checkCommand.slice(1));
    if (recheck.exitCode === 0) {
      return { status: 'HEALED', actionableFeedback: 'Format violations auto-fixed via the repo formatter.' };
    }
  }

  // Still failing (or no writer) — literal truncated output for the fix step / advisory record.
  const combined = `${check.stdout}\n${check.stderr}`.trim();
  const truncated =
    combined.length > MAX_OUTPUT_CHARS ? `${combined.slice(0, MAX_OUTPUT_CHARS)}\n... (output truncated)` : combined;
  return {
    status: 'FAIL',
    actionableFeedback:
      'format:check failed and could not be auto-fixed (deterministic gate — zero LLM tokens). ' +
      `Literal output:\n\`\`\`\n${truncated}\n\`\`\``,
    rawOutput: truncated,
  };
}
```

**`buildGateFromFormatVerdict` — copy `buildGateFromLintVerdict` verbatim, change only the labels/id:**

- `story_title: 'Format Gate failure'`, `reviewer: 'Format Gate'`
- `top_issues[0].id = `STY-${cycleNum}`` (style; non-NFR prefix → `issueNfrDomain` returns null, which
  is fine — severity `high` still bands it first in `prioritizeIssues`)
- `nfr_validation.maintainability.status = 'FAIL'`, notes `'Format violations present'`
- `suggested_action`: "Run the repo's format:write script (prettier --write . / biome format --write)."

### Phase 2 — `extractFormatCommands`

**File:** `src/mastra/pipeline/gates/format-gate.ts` (add resolver), reuse
`workspace/format-artifacts.ts:detectFormatter`.

> **Note (review fix):** `detectFormatter` is currently **internal** to `format-artifacts.ts` (not
> exported) and is **async** — its real signature is `detectFormatter(run: ArtifactFormatRunner):
> Promise<FormatterKind>` where `FormatterKind = 'prettier' | 'biome' | 'none'` (`:107`). Phase 2/3
> therefore must (a) **export** `detectFormatter` from `format-artifacts.ts` (a one-line `export`
> change — add `format-artifacts.ts` to the *modified* files list), (b) `await` it with the injected
> runner, and (c) treat `'none'` (not `null`) as the SKIP signal.

```ts
import { detectFormatter, type FormatterKind } from '../workspace/format-artifacts.ts'; // (:107) prettier|biome|none

export function extractFormatCommands(
  pkgJsonRaw: string,
  detected: FormatterKind, // 'prettier' | 'biome' | 'none'
): { check?: string[]; write?: string[] } {
  let scripts: Record<string, string> = {};
  try { scripts = JSON.parse(pkgJsonRaw)?.scripts ?? {}; } catch { /* ignore */ }

  // 1. script-first (the repo's own contract)
  const checkScript = ['format:check', 'check:format', 'prettier:check'].find((s) => scripts[s]);
  const writeScript = ['format', 'format:write', 'format:fix', 'prettier:write'].find((s) => scripts[s]);
  if (checkScript) {
    return {
      check: ['npm', 'run', checkScript],
      write: writeScript ? ['npm', 'run', writeScript] : undefined,
    };
  }

  // 2. detector fallback (mirrors detectFormatter's prettier/biome resolution from task.54)
  if (detected === 'prettier') return { check: ['npx', 'prettier', '--check', '.'], write: ['npx', 'prettier', '--write', '.'] };
  if (detected === 'biome')    return { check: ['npx', 'biome', 'format', '.'],      write: ['npx', 'biome', 'format', '--write', '.'] };

  // 3. detected === 'none' (or nothing resolves) → SKIP
  return {};
}
```

> Mirror how the Lint Gate resolves `extractLintCommand` (`['npm','run','lint']` or override) — see the
> Lint Gate call site context at `qa-loop-body-step.ts:692-696`.

### Phase 3 — wire into the QA loop + self-heal commit

**File:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`, immediately after the Lint Gate block
(the Lint Gate is invoked ~L773; place the Format Gate after it, still before the LLM judge).

```ts
// ── Format Gate (task.56) — deterministic, self-healing; sibling of the Lint Gate ──
const sandboxForFmt = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
if (sandboxForFmt) {
  const fmtRunner = (cmd: string, args: string[]) => runRepoCommand(sandboxForFmt, cmd, args);
  const pkgRaw = (await fmtRunner('cat', ['package.json'])).stdout;
  // detectFormatter is async + takes the injected runner (NOT cwd/config) and returns 'none' when unresolved.
  const detected = await detectFormatter(fmtRunner);
  const { check: fmtCheck, write: fmtWrite } = extractFormatCommands(pkgRaw, detected);
  const fmtVerdict = await runFormatGate(fmtRunner, fmtCheck, fmtWrite);

  if (fmtVerdict.status === 'HEALED') {
    console.log(`[qa-loop] Format Gate HEALED (cycle ${cycleNum}) — committing formatting diff`);
    // Stage the heal diff EXCLUDING the work-item dir (task.18 allowlist / task.51 precedent),
    // then commit into this cycle so format:check is green at the PR. Reuse the existing
    // stageChanges/commitAndPush helpers already imported in this file (see the Step-9 commit block).
    // NOTE: run BEFORE the qaFix commit so the formatting change is part of the cycle's pushed state.
  } else if (fmtVerdict.status === 'FAIL' && failOnFormat) {
    gate = buildGateFromFormatVerdict(fmtVerdict, cycleNum, epicId, storyId);
    skipJudge = true; // mirror the Test/Lint FAIL synthesis path
  } else if (fmtVerdict.status === 'FAIL') {
    appendToReport(reportPath, `Format Gate advisory FAIL (cycle ${cycleNum}) — ${fmtVerdict.actionableFeedback}`);
  }
}
```

**Self-heal commit detail (Risk #1 mitigation):** stage with the same scope rule the Step-8b empty-diff
check uses — exclude the whole work-item dir (`storyDirAbs`) so the format commit reflects *source*
changes only and cannot sweep generated artifacts (report/gate/bug). The format-heal stage must run
before the cycle's qaFix commit (or carry its own commit) so the formatted tree is what gets pushed.

**`failOnFormat` resolution:** read from the work-item `dod-json` exactly where `failOnLint` is read
(grep `failOnLint` in this file for the resolution site) — add a sibling `failOnFormat` lookup,
defaulting `false`.

### Phase 4 — qaFix honesty/efficacy hardening

**File:** `src/mastra/pipeline/agents/instruction-templates.ts`, `buildQaFixInstructions` (L336–391).

- In the command guidance (~L356, the "formatters" line), add an explicit instruction: *"If a
  `top_issue` is a formatting / `format:check` / prettier failure, run the repo's
  `format`/`format:write` script via `runCommandTool` and verify with a re-run before listing it in
  `issuesAddressed`."*
- In the output-contract section (~L385–386), tighten: *"Only include an issue id in `issuesAddressed`
  after a verified change to a non-doc file; `testStatus` must be the result of an actual
  `runTestsTool` run, not an assumption."*
- This is defense-in-depth — the deterministic gate already pre-empts the formatting case, but it stops
  the false `issuesAddressed`/`testStatus=pass` self-report observed in the dogfood runs.

## Key Patterns and References

- **Lint Gate** (`gates/lint-gate.ts`) — copy the verdict schema, `MAX_OUTPUT_CHARS` truncation,
  `Runner` seam, and `buildGateFrom*Verdict` shape verbatim; add the write+re-check leg.
- **`detectFormatter`** (`workspace/format-artifacts.ts:107`, task.54) — prettier/biome resolution;
  reuse, never re-implement.
- **`runRepoCommand`** (`workspace/sandbox.ts:56`) — the only execution path (NFR9); never
  `node:child_process`.
- **Gate FAIL synthesis precedent** — `buildGateFromTestVerdict` / `buildGateFromLintVerdict` +
  `skipJudge` wiring in `qa-loop-body-step.ts` (Test Runner Gate ~L670, Lint Gate ~L773).
- **Commit scope** — task.18 opt-in allowlist + task.51 `formatGeneratedArtifacts` (exclude the
  work-item dir from the source-format commit).
- **ADR 0001 / 0003 / 0004** — enforcement is a deterministic gate, not a tool; the gate carries no
  rules (the repo's formatter config is the single source of truth); no product strings in `pipeline/`.

## Testing Approach

- `gates/format-gate.spec.ts` (co-located, strip-types runner):
  - **SKIP**: no check command → `{status:'SKIP'}`; runner never called.
  - **PASS**: check exit 0 → `{status:'PASS'}`; write never called.
  - **HEALED**: check exit 1, write called, re-check exit 0 → `{status:'HEALED'}`; assert command
    sequence `[check, write, check]`.
  - **FAIL**: check exit 1, write called, re-check exit 1 → `{status:'FAIL'}` with truncated output.
  - `extractFormatCommands`: script-present → npm-run; config-only prettier → `npx prettier`; nothing →
    `{}`.
  - `buildGateFromFormatVerdict`: `gate:'FAIL'`, `top_issues[0]` id `STY-N`/severity/owner,
    maintainability NFR FAIL.
- Run via `npm run harness` (project memory: harness-runner-needs-tsx). Keep the module import graph
  `zod` + type-only `QaGate` so the strip-types runner loads it (test-runner-strip-types-constraints).
- A QA-loop wiring spec (in the existing qa-loop harness) asserting: HEALED stages outside
  `storyDirAbs` only, and a `failOnFormat` FAIL sets `skipJudge` + synthesizes the gate.
