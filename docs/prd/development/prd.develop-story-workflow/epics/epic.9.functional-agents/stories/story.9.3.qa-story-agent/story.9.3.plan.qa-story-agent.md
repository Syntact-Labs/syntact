---
id: story.9.3.plan
title: "Implementation Plan: qaStoryAgent — gate result conforming to the QA gate-file schema"
type: plan
story-ref: story.9.3.qa-story-agent.md
---

# Implementation Plan: `qaStoryAgent` — gate result conforming to the QA gate-file schema

> Requirements and acceptance criteria: [story.9.3.qa-story-agent.md](story.9.3.qa-story-agent.md)

## Overview

Build the pipeline's QA reasoning node as an idiomatic Mastra `Agent` modelled on `weatherAgent` (and
the siblings `reviewAgent` 9.1 / `developAgent` 9.2), plus a `qaGateSchema` that mirrors the canonical
QA gate-file. The agent runs the repo's tests/coverage **through the sandbox seam** (`runRepoCommand`,
NFR9), maps ACs to evidence, validates the four NFRs, applies the **deterministic gate rule**
(`decideGate`), and **persists** the gate to the canonical `story.{epic}.{story}.gate.{num}.{name}.yml`
via a hand-rolled `serializeGateYaml` (no YAML lib in the dep set). It also produces a `clarity` signal +
`clarifications[]` (same shape as 9.1). All unit-testable logic lives in pure, `@mastra/core`-free
modules so it runs under the strip-types test runner; the `Agent` + `createTool` wrappers are verified by
`tsc --noEmit` + a throwaway harness. Side-effect boundary: the agent writes only its gate artifact and
holds **no** tracker/commit tools (ADR 0001).

## Task-by-Task Implementation Guide

### Task 1: `qa-gate-output.ts` (pure core) + spec

**Files to create:**
- `src/mastra/agents/develop-story/qa-gate-output.ts`
- `src/mastra/agents/develop-story/qa-gate-output.spec.ts`

**Exact changes** (`qa-gate-output.ts`):

```ts
import { z } from 'zod';

export const GATE_VERDICT = ['PASS', 'CONCERNS', 'FAIL', 'WAIVED'] as const;
export const SEVERITY = ['low', 'medium', 'high'] as const;
export const NFR_STATUS = ['PASS', 'CONCERNS', 'FAIL'] as const;
export const OWNER = ['dev', 'sm', 'po'] as const;

const topIssueSchema = z.object({
  id: z.string().describe('Standard prefix: SEC-/PERF-/REL-/TEST-/MNT-/ARCH-/DOC-/REQ-'),
  severity: z.enum(SEVERITY),
  finding: z.string(),
  suggested_action: z.string(),
  suggested_owner: z.enum(OWNER),
});

const nfrItemSchema = z.object({ status: z.enum(NFR_STATUS), notes: z.string() });

export const qaGateSchema = z.object({
  schema: z.literal(1),
  story: z.string().describe('"{epic}.{story}"'),
  story_title: z.string(),
  gate: z.enum(GATE_VERDICT),
  status_reason: z.string().describe('1–2 sentences'),
  reviewer: z.string().default('QA Story Agent'),
  updated: z.string().describe('ISO-8601 timestamp'),
  top_issues: z.array(topIssueSchema),
  waiver: z.object({
    active: z.boolean(),
    reason: z.string().nullable(),
    approved_by: z.string().nullable(), // canonical gate field (epic AC calls it "approver")
  }),
  quality_score: z.number().int().min(0).max(100),
  evidence: z.object({
    tests_reviewed: z.number().int().min(0),
    risks_identified: z.number().int().min(0),
    trace: z.object({ ac_covered: z.array(z.number().int()), ac_gaps: z.array(z.number().int()) }),
  }),
  nfr_validation: z.object({
    security: nfrItemSchema,
    performance: nfrItemSchema,
    reliability: nfrItemSchema,
    maintainability: nfrItemSchema,
  }),
});
export type QaGate = z.infer<typeof qaGateSchema>;

// Clarification shape — SAME as Story 9.1 (reuse its export if it has landed).
export const clarificationSchema = z.object({
  question: z.string(),
  header: z.string(),
  options: z.array(z.object({ label: z.string(), description: z.string() })).min(2).max(4),
});

export const qaAgentOutputSchema = z.object({
  gate: qaGateSchema,
  gateFile: z.string().describe('Clone-relative path the gate was persisted to'),
  clarity: z.object({
    deterministic: z.boolean().describe('true when the gate rule resolved with no open human-decision point'),
    reason: z.string(),
  }),
  clarifications: z.array(clarificationSchema).max(12), // ≤3 batches × ≤4 questions
});
export type QaAgentOutput = z.infer<typeof qaAgentOutputSchema>;

// --- deterministic gate rule (the testable heart of AC1/AC3) ---

export interface DecideGateInput {
  riskScores?: number[];              // from qa-planning, if present
  p0SecurityTestMissing?: boolean;
  p0TestMissing?: boolean;
  topIssues: { severity: (typeof SEVERITY)[number] }[];
  nfr: { status: (typeof NFR_STATUS)[number] }[];
  waiverActive?: boolean;
  unresolvedDecision?: boolean;       // unclear severity / waiver / priority → not deterministic
}

export function decideGate(input: DecideGateInput): {
  gate: (typeof GATE_VERDICT)[number];
  deterministic: boolean;
  reason: string;
} {
  if (input.waiverActive) {
    return { gate: 'WAIVED', deterministic: !input.unresolvedDecision, reason: 'Issues explicitly waived' };
  }
  const maxRisk = Math.max(0, ...(input.riskScores ?? []));
  let gate: (typeof GATE_VERDICT)[number] = 'PASS';
  let reason = 'All checks within thresholds';
  // Apply in order; the FIRST matching rule that lands on FAIL wins; CONCERNS only if no FAIL.
  if (maxRisk >= 9) { gate = 'FAIL'; reason = `Risk score ${maxRisk} ≥ 9`; }
  else if (input.p0SecurityTestMissing) { gate = 'FAIL'; reason = 'Security/data-loss P0 test missing'; }
  else if (input.topIssues.some((i) => i.severity === 'high')) { gate = 'FAIL'; reason = 'High-severity issue'; }
  else if (input.nfr.some((n) => n.status === 'FAIL')) { gate = 'FAIL'; reason = 'NFR FAIL'; }
  else if (maxRisk >= 6) { gate = 'CONCERNS'; reason = `Risk score ${maxRisk} ≥ 6`; }
  else if (input.p0TestMissing) { gate = 'CONCERNS'; reason = 'P0 test missing'; }
  else if (input.topIssues.some((i) => i.severity === 'medium')) { gate = 'CONCERNS'; reason = 'Medium-severity issue'; }
  else if (input.nfr.some((n) => n.status === 'CONCERNS')) { gate = 'CONCERNS'; reason = 'NFR CONCERNS'; }
  return { gate, deterministic: !input.unresolvedDecision, reason };
}

export function calcQualityScore(
  nfr: { status: (typeof NFR_STATUS)[number] }[],
  topIssues: { severity: (typeof SEVERITY)[number] }[],
): number {
  const fails = nfr.filter((n) => n.status === 'FAIL').length + topIssues.filter((i) => i.severity === 'high').length;
  const concerns = nfr.filter((n) => n.status === 'CONCERNS').length + topIssues.filter((i) => i.severity === 'medium').length;
  return Math.max(0, Math.min(100, 100 - 20 * fails - 10 * concerns));
}

export function gateFileName(o: { epic: string; story: string; num: number; name: string }): string {
  return `story.${o.epic}.${o.story}.gate.${o.num}.${o.name}.yml`;
}

/** Hand-rolled YAML emission — NO yaml lib in the dep set (precedent: always-load-context.ts). */
export function serializeGateYaml(gate: QaGate): string {
  const esc = (s: string) => `"${s.replace(/"/g, '\\"')}"`;
  const lines: string[] = [];
  lines.push('schema: 1');
  lines.push(`story: ${esc(gate.story)}`);
  lines.push(`story_title: ${esc(gate.story_title)}`);
  lines.push(`gate: ${gate.gate}`);
  lines.push(`status_reason: ${esc(gate.status_reason)}`);
  lines.push(`reviewer: ${esc(gate.reviewer)}`);
  lines.push(`updated: ${esc(gate.updated)}`);
  lines.push(`quality_score: ${gate.quality_score}`);
  if (gate.top_issues.length === 0) lines.push('top_issues: []');
  else {
    lines.push('top_issues:');
    for (const i of gate.top_issues) {
      lines.push(`  - id: ${esc(i.id)}`);
      lines.push(`    severity: ${i.severity}`);
      lines.push(`    finding: ${esc(i.finding)}`);
      lines.push(`    suggested_action: ${esc(i.suggested_action)}`);
      lines.push(`    suggested_owner: ${i.suggested_owner}`);
    }
  }
  lines.push(
    gate.waiver.active
      ? `waiver: { active: true, reason: ${esc(gate.waiver.reason ?? '')}, approved_by: ${esc(gate.waiver.approved_by ?? '')} }`
      : 'waiver: { active: false }',
  );
  lines.push('evidence:');
  lines.push(`  tests_reviewed: ${gate.evidence.tests_reviewed}`);
  lines.push(`  risks_identified: ${gate.evidence.risks_identified}`);
  lines.push('  trace:');
  lines.push(`    ac_covered: [${gate.evidence.trace.ac_covered.join(', ')}]`);
  lines.push(`    ac_gaps: [${gate.evidence.trace.ac_gaps.join(', ')}]`);
  lines.push('nfr_validation:');
  for (const k of ['security', 'performance', 'reliability', 'maintainability'] as const) {
    const n = gate.nfr_validation[k];
    lines.push(`  ${k}: { status: ${n.status}, notes: ${esc(n.notes)} }`);
  }
  return lines.join('\n') + '\n';
}
```

**Spec** (`qa-gate-output.spec.ts`) — mirror `story-status.spec.ts` style:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideGate, calcQualityScore, gateFileName, serializeGateYaml, qaGateSchema } from './qa-gate-output.ts';

test('decideGate: high severity → FAIL', () => {
  const r = decideGate({ topIssues: [{ severity: 'high' }], nfr: [] });
  assert.equal(r.gate, 'FAIL');
});

test('decideGate: medium only → CONCERNS', () => {
  assert.equal(decideGate({ topIssues: [{ severity: 'medium' }], nfr: [] }).gate, 'CONCERNS');
});

test('decideGate: clean → PASS deterministic', () => {
  const r = decideGate({ topIssues: [], nfr: [{ status: 'PASS' }] });
  assert.equal(r.gate, 'PASS');
  assert.equal(r.deterministic, true);
});

test('decideGate: unresolved decision → not deterministic', () => {
  assert.equal(decideGate({ topIssues: [], nfr: [], unresolvedDecision: true }).deterministic, false);
});

test('decideGate: risk ≥ 9 → FAIL', () => {
  assert.equal(decideGate({ riskScores: [9], topIssues: [], nfr: [] }).gate, 'FAIL');
});

test('calcQualityScore: 1 FAIL + 1 CONCERNS', () => {
  assert.equal(calcQualityScore([{ status: 'FAIL' }, { status: 'CONCERNS' }], []), 70);
});

test('gateFileName: canonical path', () => {
  assert.equal(gateFileName({ epic: '9', story: '3', num: 1, name: 'initial-review' }), 'story.9.3.gate.1.initial-review.yml');
});

test('serializeGateYaml: emits fixed-enum gate + empty top_issues', () => {
  const yaml = serializeGateYaml({
    schema: 1, story: '9.3', story_title: 'x', gate: 'PASS', status_reason: 'ok',
    reviewer: 'QA Story Agent', updated: '2026-06-08T00:00:00Z', top_issues: [],
    waiver: { active: false, reason: null, approved_by: null }, quality_score: 100,
    evidence: { tests_reviewed: 3, risks_identified: 0, trace: { ac_covered: [1, 2], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS', notes: '' }, performance: { status: 'PASS', notes: '' },
      reliability: { status: 'PASS', notes: '' }, maintainability: { status: 'PASS', notes: '' },
    },
  });
  assert.match(yaml, /gate: PASS/);
  assert.match(yaml, /top_issues: \[\]/);
  assert.match(yaml, /ac_covered: \[1, 2\]/);
});

test('qaGateSchema: rejects out-of-set severity', () => {
  assert.throws(() => qaGateSchema.parse({ /* …with top_issues[0].severity: 'critical' */ }));
});
```

### Task 2: canonical gate-file write tool

**Files to create:**
- `src/mastra/tools/develop-story/gate-file.ts` (pure helper + `.spec.ts`)
- `src/mastra/tools/develop-story/gate-file-tool.ts` (`createTool` wrapper)

**Pure helper** — resolve next num from the existing `qaCycleCount` `DirReader`, serialize, write. Mirror
`qa-cycle.ts`'s injectable-reader convention:

```ts
// gate-file.ts
import path from 'node:path';
import fs from 'node:fs';
import { qaCycleCount, defaultDirReader, type DirReader } from './qa-cycle';
import { gateFileName, serializeGateYaml, type QaGate } from '../../agents/develop-story/qa-gate-output';

export type FileWriter = (file: string, contents: string) => void;
const defaultWriter: FileWriter = (file, contents) => fs.writeFileSync(file, contents, 'utf8');

export function writeGateFile(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  name: string;
  gate: QaGate;
  dirReader?: DirReader;
  writer?: FileWriter;
}): { gateFile: string; num: number } {
  const reader = opts.dirReader ?? defaultDirReader;
  const { gateLatest } = qaCycleCount({ storyDirAbs: opts.storyDirAbs, epic: opts.epic, story: opts.story });
  const num = (gateLatest ?? 0) + 1;
  const fileName = gateFileName({ epic: opts.epic, story: opts.story, num, name: opts.name });
  const abs = path.join(opts.storyDirAbs, fileName);
  (opts.writer ?? defaultWriter)(abs, serializeGateYaml(opts.gate));
  return { gateFile: fileName, num };
}
```

**Tool wrapper** — copy `story-status-tool.ts`'s `requestContext` guard + `repoRoot` seam exactly:

```ts
// gate-file-tool.ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { writeGateFile } from './gate-file';
import { qaGateSchema } from '../../agents/develop-story/qa-gate-output';

export const gateFileTool = createTool({
  id: 'write-qa-gate',
  description:
    'Persist a QA gate object to the canonical co-located story.{epic}.{story}.gate.{num}.{name}.yml path in the per-run clone. Resolves the next gate number from existing artifacts. Restricted to the gate artifact — never edits story content.',
  inputSchema: z.object({
    epic: z.string(),
    story: z.string(),
    storyDir: z.string().describe('Story directory path RELATIVE to the clone root'),
    name: z.string().describe('Descriptive slug for the gate file'),
    gate: qaGateSchema,
  }),
  outputSchema: z.object({ gateFile: z.string(), num: z.number().int() }),
  execute: async ({ epic, story, storyDir, name, gate }, { requestContext }) => {
    if (!requestContext) throw new Error('gateFileTool: requestContext missing — cannot resolve the per-run clone (FR21)');
    const storyDirAbs = path.join(repoRoot(requestContext), storyDir); // single FR21 seam — never process.cwd()
    return writeGateFile({ storyDirAbs, epic, story, name, gate });
  },
});
```

`gate-file.spec.ts` covers next-number resolution (no gates → 1; existing `gate.2` → 3) and that the
written contents are `serializeGateYaml(gate)` (inject a fake `DirReader` + capture `FileWriter`).

### Task 3: sandbox-bound test/coverage execution (NFR9)

**Reuse Story 9.2's `runTestsTool`** (`src/mastra/tools/develop-story/run-tests-tool.ts` →
`runRepoCommand(sandbox, …)`). Do **not** re-implement. If 9.2 has not landed when 9.3 is implemented,
lift 9.2's Task-2 tool verbatim and note the consolidation for the wiring epic. The tool reads the
sandbox off `requestContext.get('sandbox')` and throws if absent (NFR9). [See story.9.2 §Task 2.]

### Task 4: `qa-story-agent.ts`

**Files to create:** `src/mastra/agents/develop-story/qa-story-agent.ts`

```ts
import { Agent } from '@mastra/core/agent';
import { qaAgentOutputSchema } from './qa-gate-output';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool';
import { runTestsTool } from '../../tools/develop-story/run-tests-tool';
import { gateFileTool } from '../../tools/develop-story/gate-file-tool';

export const qaStoryAgent = new Agent({
  id: 'qa-story-agent',
  name: 'QA Story Agent',
  instructions: `<ported qa-story instructions — see below>`,
  model: 'google/gemini-2.5-flash', // provider-prefixed (FR7); confirm a reasoning model at impl time
  structuredOutput: { schema: qaAgentOutputSchema },
  tools: { alwaysLoadContextTool, storyStatusTool, artifactVerificationTool, qaCycleTool, runTestsTool, gateFileTool },
});
```

**Instruction content to port** (from `.claude/skills/qa-story/SKILL.md` + `qa-gate/SKILL.md`):
- Run the **direct-tools / lite** path — the agent is the single reasoning node; **no** parallel-agent
  fan-out, **no** interactive elicitation (FR19 autonomous).
- Assess **test architecture + coverage** by running the repo's tests **only** through `runTestsTool`
  (the sandbox seam); read coverage from the repo's own config (no hard-coded `80`/`95`).
- Map each **AC → test evidence** → `evidence.trace.ac_covered` / `ac_gaps`.
- Validate the **four NFRs** (security / performance / reliability / maintainability), each
  `{ status, notes }`.
- Collect `top_issues[]` with **fixed** enums (`severity ∈ {low, medium, high}`, prefixed IDs,
  `suggested_owner ∈ {dev, sm, po}`).
- Apply the **deterministic gate rule** (`decideGate`), compute `quality_score` (`calcQualityScore`), set
  `clarity.deterministic` (`false` when a waiver/severity/priority decision is unresolved), and **persist**
  the gate via `gateFileTool` (which resolves the next `{num}`).
- Always emit `clarifications[]` from the Phase-1 risk-context + ambiguous-gate decision points (same
  shape as 9.1).

> **Scope note for the implementer:** the bounded QA loop, the re-review skip/scope decision, PR/tracker
> comments, and board moves are **deterministic Epic 8-adapter / global Epic 10** concerns — NOT this
> story. `qaStoryAgent` performs **one** review pass, produces the gate object, persists it, and reports.

### Task 5: register additively

**File:** `src/mastra/index.ts`

```ts
import { qaStoryAgent } from './agents/develop-story/qa-story-agent';
// ...
agents: { weatherAgent, /* reviewAgent (9.1), developAgent (9.2), */ qaStoryAgent }, // additive — weatherAgent untouched
```

### Task 6: throwaway harness (IV1–IV3)

A `scratch-*.ts` (uncommitted) that:
1. Provisions a cloned-repo fixture (tiny target repo + `Ready for QA` story doc + a passing test, plus an
   *ambiguous-gate* variant) under a temp dir.
2. `const sandbox = createRunSandbox({ workingDir }); await sandbox.start();`
3. Builds a `requestContext` with `workingDir` = the clone **and** `sandbox` = the handle.
4. `const result = await qaStoryAgent.generate(prompt, { requestContext }); const out = await result.object;`
5. Asserts: `out.gate` parses against `qaGateSchema` and the file at `out.gateFile` exists at the
   canonical path + re-parses to the same verdict (IV1); the test/coverage command ran on the sandbox,
   not host (IV2); the ambiguous-gate fixture yields `out.clarifications.length >= 1` +
   `out.clarity.deterministic === false` (IV3).

Delete after verification (cannot be a `.spec.ts` — `@mastra/core` fails under strip-types).

### Task 7: regression gate

`npx tsc --noEmit` and `npm test` both clean; confirm the `weatherAgent`/composition still loads.

## Key Patterns and References

- **Gate-file schema + decision rule**: `.claude/skills/qa-gate/SKILL.md` (fixed enums, deterministic
  rule order, quality-score formula, co-located naming) and `.claude/skills/qa-story/SKILL.md` (NFR +
  traceability outputs).
- **Next-gate-number resolution**: `tools/develop-story/qa-cycle.ts` `qaCycleCount` → `gateLatest`
  (already exists; reuse — do not re-implement artifact counting).
- **Command-exec seam (NFR9)**: `workspace/develop-story/sandbox.ts` `runRepoCommand(sandbox, …)`;
  sandbox handle stashed by `bindSandboxStep` via `requestContext.set('sandbox', …)`. Reuse 9.2's
  `runTestsTool`.
- **Path seam (FR21)**: `tools/develop-story/repo-root.ts` `repoRoot(requestContext)`.
- **No-YAML-lib precedent**: `tools/develop-story/always-load-context.ts` (line-based parsing) — emit the
  gate YAML by hand.
- **Pure-helper + thin-tool split**: `story-status.ts` (tested) vs `story-status-tool.ts` (no spec).
- **Agent shape**: `weather-agent.ts`; sibling structured-output agents: `reviewAgent` (9.1) /
  `developAgent` (9.2).
- **Clarifications shape**: `reviewAgent` / `review-output.ts` (Story 9.1) — reuse `clarificationSchema`.

## Testing Approach

- Unit (strip-types, `npm test`): `qa-gate-output.spec.ts` (`decideGate` branches + deterministic flag,
  `calcQualityScore`, `serializeGateYaml`, `gateFileName`, schema parse accept/reject) and
  `gate-file.spec.ts` (next-number resolution + write contents). Pure logic only.
- Type check: `npx tsc --noEmit`.
- Behavioural: throwaway harness over a cloned-repo fixture (IV1–IV3), exercising the sandbox seam and
  the canonical gate-file write.
- Regression: existing spec suite + composition load (IV4).
