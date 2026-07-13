---
id: story.9.5.plan
title: "Implementation Plan: finaliseAgent — five-dimension DoD verification + acceptance"
type: plan
story-ref: story.9.5.finalise-agent.md
---

# Implementation Plan: `finaliseAgent`

> Requirements and acceptance criteria: [story.9.5.finalise-agent.md](story.9.5.finalise-agent.md)

## Overview

Build `finaliseAgent` as a pure reasoning node that fans out five DoD dimension checks (4 ported
from source `finalise-dod-*-prompt` helpers + 1 new NFR check), applies the acceptance matrix
(all-PASS + PASS/WAIVED gate), writes story-doc frontmatter on acceptance, and produces the DoD body
string for the deterministic stage to post as a PR comment. No tracker tools on the agent (ADR 0001).

## Task-by-Task Implementation Guide

### Task 1: `finalise-output.ts` — pure core module

**Files to create:**
- `src/mastra/agents/develop-story/finalise-output.ts` — schemas + helpers
- `src/mastra/agents/develop-story/finalise-output.spec.ts` — node:test suite

**Exact changes — `finalise-output.ts`:**

```typescript
import { z } from 'zod'

// --- Dimension result ---
export const dodDimensionResultSchema = z.object({
  overall: z.enum(['PASS', 'FAIL', 'PARTIAL', 'NEEDS_MANUAL_REVIEW']),
  summary: z.string(),
  gaps: z.array(z.string()),
})
export type DodDimensionResult = z.infer<typeof dodDimensionResultSchema>

// --- Agent structured output ---
export const finaliseOutputSchema = z.object({
  dimensions: z.object({
    ac: dodDimensionResultSchema,
    security: dodDimensionResultSchema,
    compliance: dodDimensionResultSchema,
    docs: dodDimensionResultSchema,
    nfr: dodDimensionResultSchema,
  }),
  accepted: z.boolean(),
  dodBody: z.string().nullable(),
  prNumber: z.number().nullable(),
  blocker: z.object({
    halted: z.boolean(),
    reason: z.string().nullable(),
  }),
})
export type FinaliseOutput = z.infer<typeof finaliseOutputSchema>

// --- NFR dimension check (the new 5th dimension) ---
export function checkNfrValidation(gate: {
  nfr_validation?: Record<string, { status: string; notes?: string }> | null
}): DodDimensionResult {
  const nfr = gate?.nfr_validation
  if (!nfr) {
    return {
      overall: 'NEEDS_MANUAL_REVIEW',
      summary: 'No NFR validation found in gate — manual review required.',
      gaps: ['nfr_validation missing from gate'],
    }
  }
  const statuses = Object.values(nfr).map((v) => v.status)
  if (statuses.some((s) => s === 'FAIL')) {
    const failing = Object.entries(nfr)
      .filter(([, v]) => v.status === 'FAIL')
      .map(([k]) => k)
    return {
      overall: 'FAIL',
      summary: `NFR validation failed for: ${failing.join(', ')}.`,
      gaps: failing.map((k) => `${k}: FAIL — ${nfr[k]?.notes ?? 'no notes'}`),
    }
  }
  if (statuses.some((s) => s === 'CONCERNS')) {
    const concerns = Object.entries(nfr)
      .filter(([, v]) => v.status === 'CONCERNS')
      .map(([k]) => k)
    return {
      overall: 'PARTIAL',
      summary: `NFR concerns for: ${concerns.join(', ')}.`,
      gaps: concerns.map((k) => `${k}: CONCERNS — ${nfr[k]?.notes ?? 'no notes'}`),
    }
  }
  return { overall: 'PASS', summary: 'All NFR dimensions pass.', gaps: [] }
}

// --- Acceptance decision matrix (FR10) ---
export function evaluateAcceptance(
  dimensions: FinaliseOutput['dimensions'],
  gate: { gate: string; waiver?: { active: boolean } | null }
): { accepted: boolean; gaps: string[] } {
  const gaps: string[] = []
  for (const [key, dim] of Object.entries(dimensions)) {
    if (dim.overall !== 'PASS') {
      gaps.push(`${key}: ${dim.overall} — ${dim.gaps.join('; ') || dim.summary}`)
    }
  }
  const gateVal = gate?.gate
  const isGatePass =
    gateVal === 'PASS' ||
    (gateVal === 'WAIVED' && gate?.waiver?.active === true)
  if (!isGatePass) {
    gaps.push(`QA gate: ${gateVal ?? 'absent'} — must be PASS or WAIVED with waiver.active=true`)
  }
  return { accepted: gaps.length === 0, gaps }
}

// --- DoD body builder ---
export function buildDodBody(
  dimensions: FinaliseOutput['dimensions'],
  gate: { gate: string; waiver?: { active: boolean; reason?: string; approved_by?: string } | null },
  storyTitle: string,
  prNumber: number | null
): string {
  const rows = Object.entries(dimensions)
    .map(([key, dim]) => `| ${key} | ${dim.overall} | ${dim.summary} |`)
    .join('\n')
  const waiver =
    gate.gate === 'WAIVED' && gate.waiver?.active
      ? `\n> **Waiver**: ${gate.waiver.reason ?? 'n/a'} — approved by ${gate.waiver.approved_by ?? 'unknown'}`
      : ''
  return [
    `<!-- finalise-canonical-summary -->`,
    `## Definition of Done — ${storyTitle}${prNumber ? ` (PR #${prNumber})` : ''}`,
    '',
    `| Dimension | Result | Summary |`,
    `|-----------|--------|---------|`,
    rows,
    `| **QA Gate** | **${gate.gate}** | Latest gate verdict |`,
    waiver,
    '',
    `**Overall: ACCEPTED** ✅`,
  ].join('\n')
}
```

**`finalise-output.spec.ts` — test cases:**
```typescript
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkNfrValidation, evaluateAcceptance, buildDodBody,
  dodDimensionResultSchema, finaliseOutputSchema
} from './finalise-output.ts'

// checkNfrValidation
describe('checkNfrValidation', () => {
  it('all PASS → PASS', () => {
    const r = checkNfrValidation({ nfr_validation: {
      security: { status: 'PASS' }, performance: { status: 'PASS' },
      reliability: { status: 'PASS' }, maintainability: { status: 'PASS' }
    }})
    assert.equal(r.overall, 'PASS')
  })
  it('one FAIL → FAIL', () => {
    const r = checkNfrValidation({ nfr_validation: {
      security: { status: 'FAIL' }, performance: { status: 'PASS' },
      reliability: { status: 'PASS' }, maintainability: { status: 'PASS' }
    }})
    assert.equal(r.overall, 'FAIL')
  })
  it('CONCERNS only → PARTIAL', () => {
    const r = checkNfrValidation({ nfr_validation: {
      security: { status: 'CONCERNS' }, performance: { status: 'PASS' },
      reliability: { status: 'PASS' }, maintainability: { status: 'PASS' }
    }})
    assert.equal(r.overall, 'PARTIAL')
  })
  it('null gate → NEEDS_MANUAL_REVIEW', () => {
    const r = checkNfrValidation({ nfr_validation: null })
    assert.equal(r.overall, 'NEEDS_MANUAL_REVIEW')
  })
})

// evaluateAcceptance
describe('evaluateAcceptance', () => {
  const allPass = {
    ac: { overall: 'PASS', summary: '', gaps: [] },
    security: { overall: 'PASS', summary: '', gaps: [] },
    compliance: { overall: 'PASS', summary: '', gaps: [] },
    docs: { overall: 'PASS', summary: '', gaps: [] },
    nfr: { overall: 'PASS', summary: '', gaps: [] },
  } as any
  it('all PASS + PASS gate → accepted', () => {
    const r = evaluateAcceptance(allPass, { gate: 'PASS' })
    assert.ok(r.accepted)
    assert.equal(r.gaps.length, 0)
  })
  it('all PASS + WAIVED active → accepted', () => {
    const r = evaluateAcceptance(allPass, { gate: 'WAIVED', waiver: { active: true } })
    assert.ok(r.accepted)
  })
  it('all PASS + CONCERNS gate → not accepted', () => {
    const r = evaluateAcceptance(allPass, { gate: 'CONCERNS' })
    assert.ok(!r.accepted)
    assert.ok(r.gaps.length > 0)
  })
  it('all PASS + FAIL gate → not accepted', () => {
    const r = evaluateAcceptance(allPass, { gate: 'FAIL' })
    assert.ok(!r.accepted)
  })
  it('one dim FAIL → not accepted', () => {
    const dims = { ...allPass, ac: { overall: 'FAIL', summary: 'missing test', gaps: ['AC1'] } }
    const r = evaluateAcceptance(dims, { gate: 'PASS' })
    assert.ok(!r.accepted)
    assert.ok(r.gaps.some(g => g.includes('ac')))
  })
  it('WAIVED active=false → not accepted', () => {
    const r = evaluateAcceptance(allPass, { gate: 'WAIVED', waiver: { active: false } })
    assert.ok(!r.accepted)
  })
})

// buildDodBody
describe('buildDodBody', () => {
  it('returns non-empty markdown with marker', () => {
    const dims = {
      ac: { overall: 'PASS', summary: 'ok', gaps: [] },
      security: { overall: 'PASS', summary: 'ok', gaps: [] },
      compliance: { overall: 'PASS', summary: 'ok', gaps: [] },
      docs: { overall: 'PASS', summary: 'ok', gaps: [] },
      nfr: { overall: 'PASS', summary: 'ok', gaps: [] },
    } as any
    const body = buildDodBody(dims, { gate: 'PASS' }, 'My Story', 42)
    assert.ok(body.includes('<!-- finalise-canonical-summary -->'))
    assert.ok(body.includes('PR #42'))
    assert.ok(body.includes('ACCEPTED'))
  })
})

// Schema parse
describe('schemas', () => {
  it('dodDimensionResultSchema rejects unknown overall', () => {
    assert.throws(() =>
      dodDimensionResultSchema.parse({ overall: 'UNKNOWN', summary: '', gaps: [] })
    )
  })
  it('finaliseOutputSchema accepts valid object', () => {
    const dim = { overall: 'PASS', summary: '', gaps: [] }
    finaliseOutputSchema.parse({
      dimensions: { ac: dim, security: dim, compliance: dim, docs: dim, nfr: dim },
      accepted: true, dodBody: 'body', prNumber: 1,
      blocker: { halted: false, reason: null },
    })
  })
  it('finaliseOutputSchema accepts dodBody: null', () => {
    const dim = { overall: 'FAIL', summary: 'gap', gaps: ['x'] }
    finaliseOutputSchema.parse({
      dimensions: { ac: dim, security: dim, compliance: dim, docs: dim, nfr: dim },
      accepted: false, dodBody: null, prNumber: null,
      blocker: { halted: true, reason: 'ac: FAIL' },
    })
  })
})
```

### Task 2: DoD dimension helpers in `finalise-output.ts`

The four ported dimension helpers (`checkAcTraceability`, `checkSecurity`, `checkCompliance`,
`checkDocs`) can be lightweight stubs in `finalise-output.ts` that the agent calls in its reasoning
— the *real* dimension-level analysis is the agent's LLM reasoning (like the source's Explore
subagents). The functions accept story content/context and return a `DodDimensionResult` that the
agent uses as the structured envelope.

Pattern for the ported helpers:
```typescript
export function checkAcTraceability(
  acList: string[],
  codeEvidence: Record<string, string | null>
): DodDimensionResult {
  // codeEvidence: { [acId]: citationOrNull }
  const gaps = acList.filter(ac => !codeEvidence[ac])
  return gaps.length === 0
    ? { overall: 'PASS', summary: 'All ACs have code + test citations.', gaps: [] }
    : { overall: 'FAIL', summary: `${gaps.length} ACs missing citations.`, gaps }
}
```

The agent's instructions describe how to derive `codeEvidence` for each AC (grep story body for
checked tasks, consult diff via `storyStatusTool`). The helper provides the structured envelope.

### Task 3: `finalise-agent.ts`

**Files to create:**
- `src/mastra/agents/develop-story/finalise-agent.ts`

**Pattern** (from `weather-agent.ts` + Stories 9.1–9.4):
```typescript
import { Agent } from '@mastra/core/agent'
import { finaliseOutputSchema, checkNfrValidation, evaluateAcceptance, buildDodBody } from './finalise-output'
import { storyStatusTool } from '../../tools/develop-story/story-status-tool'
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool'
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool'
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool'

export const finaliseAgent = new Agent({
  id: 'finalise-agent',
  name: 'Finalise Agent',
  instructions: `...`, // ported from .claude/skills/finalise/SKILL.md
  model: 'google/gemini-2.5-flash', // record chosen string in Dev Agent Record
  structuredOutput: { schema: finaliseOutputSchema },
  tools: { alwaysLoadContextTool, storyStatusTool, artifactVerificationTool, qaCycleTool },
})
```

**Instructions must encode:**
1. Locate latest gate via `qaCycleTool` + `artifactVerificationTool` (throws if absent → `NEEDS_MANUAL_REVIEW` on NFR dim)
2. Run five DoD dimension checks: call `checkNfrValidation(gate)` for the NFR dimension; derive the
   other four from story content (AC coverage, security signals, compliance markers, doc updates)
3. Call `evaluateAcceptance(dimensions, gate)` for the binary decision
4. If `accepted: true`: write story frontmatter via `storyStatusTool` write surface — `status: accepted`,
   body `Status: Accepted`, `completed_date: {today ISO}`, `updated: {today ISO}`, ensure `pr_number`
5. Call `buildDodBody(dimensions, gate, storyTitle, prNumber)` → `dodBody`
6. Return schema-valid object via `structuredOutput`
7. HALT path: `accepted: false`, `dodBody: null`, `blocker.halted: true`, `blocker.reason: gaps.join('\n')`

**Key constraint to encode in instructions:**
- Do NOT call any tracker tool, postPRComment, or transitionStatus — these are deterministic stage
  concerns (Epic 10). The agent produces `dodBody`; the stage posts it.
- ACs / Dev Notes / Testing sections are read-only — writes are confined to the FR10 surface.

### Task 4: Registration in `src/mastra/index.ts`

**Before:**
```typescript
agents: { weatherAgent, reviewAgent, developAgent, qaStoryAgent, qaFixAgent }
```

**After:**
```typescript
import { finaliseAgent } from './agents/develop-story/finalise-agent'
// ...
agents: { weatherAgent, reviewAgent, developAgent, qaStoryAgent, qaFixAgent, finaliseAgent }
```

Additive only — no other lines change.

### Task 5: Throwaway harness (`scratch-finalise-harness.ts` — DO NOT COMMIT)

```typescript
// scratch-finalise-harness.ts — throwaway, delete after IV confirmation
import { finaliseAgent } from './src/mastra/agents/develop-story/finalise-agent'

const requestContext = new Map([['workingDir', '/tmp/syntact-finalise-fixture']])

// Fixture (a): complete-DoD + PASS-gate
const prompt = `
  Story file: /tmp/syntact-finalise-fixture/story.9.5.finalise-agent.md
  Gate file:  /tmp/syntact-finalise-fixture/story.9.5.finalise-agent.gate.1.initial.yml
`
const result = await finaliseAgent.generate(prompt, { requestContext })
const out = await result.object
console.log('IV1 — accepted:', out.accepted)            // expect true
console.log('IV1 — dodBody:', out.dodBody?.slice(0, 100)) // expect non-null
console.log('IV1 — all dims PASS:', Object.values(out.dimensions).every(d => d.overall === 'PASS'))
```

Run: `node --import tsx scratch-finalise-harness.ts`

### Task 6: Regression gate

```bash
npx tsc --noEmit   # must stay clean
npm test           # existing .spec.ts suite must stay green
```

## Key Patterns and References

- **Agent construction pattern**: `src/mastra/agents/weather-agent.ts` — the only existing agent;
  `id`, `name`, `instructions`, `model`, `structuredOutput: { schema }`, `tools`.
- **Pure helper pattern**: `src/mastra/tools/develop-story/story-status.ts` (pure zod schemas) +
  `story-status.spec.ts` (node:test, strip-types-safe) — match this file pair exactly.
- **Tool reuse**: `storyStatusTool`, `artifactVerificationTool`, `qaCycleTool` already exist from
  Epic 7 (Stories 7.x) and are used by 9.1–9.4. Do NOT create duplicate tool files.
- **`await result.object`** — the only valid way to read structured output (not `output`/`experimental_output`).
  [Source: architecture/concepts/coding-standards.md#schemas-zod; verified against @mastra/core 1.38.0]
- **No sandbox handle**: unlike 9.2/9.3/9.4, `finaliseAgent` does not run target-repo commands —
  no `runRepoCommand`, no `createRunSandbox`. Only `requestContext.get('workingDir')` is needed.

## Testing Approach

- `finalise-output.spec.ts` covers all pure-logic branches (node:test, `--experimental-strip-types`
  safe — imports only `zod` + `node:*`)
- `evaluateAcceptance` matrix: 6 scenarios (all-PASS+PASS, all-PASS+WAIVED-active, all-PASS+CONCERNS,
  all-PASS+FAIL, one-dim-FAIL, WAIVED-inactive)
- `checkNfrValidation`: 4 scenarios (all-PASS, one-FAIL, CONCERNS-only, null-gate)
- `buildDodBody`: non-empty markdown with marker + PR number
- Schema accept/reject for both `dodDimensionResultSchema` and `finaliseOutputSchema`
- Agent construction (`finalise-agent.ts`) + tool wiring: `tsc --noEmit` + throwaway harness (IV1–IV5)
