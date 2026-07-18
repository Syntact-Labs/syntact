import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dodDimensionResultSchema,
  finaliseOutputSchema,
  evaluateAcceptance,
  acceptByGate,
  buildDodBody,
  checkAcTraceability,
  checkSecurity,
  checkCompliance,
  checkDocs,
  checkNfrValidation,
} from './finalise-output.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const allPassDimensions = {
  ac: { overall: 'PASS' as const, summary: 'All ACs covered.', gaps: [] },
  security: { overall: 'PASS' as const, summary: 'No risks.', gaps: [] },
  compliance: { overall: 'PASS' as const, summary: 'Compliant.', gaps: [] },
  docs: { overall: 'PASS' as const, summary: 'Docs complete.', gaps: [] },
  nfr: { overall: 'PASS' as const, summary: 'All NFRs pass.', gaps: [] },
};

const passGate = {
  gate: 'PASS' as const,
  nfr_validation: {
    security: { status: 'PASS' as const },
    performance: { status: 'PASS' as const },
    reliability: { status: 'PASS' as const },
    maintainability: { status: 'PASS' as const },
  },
};

const waivedActiveGate = {
  gate: 'WAIVED' as const,
  waiver: { active: true, reason: 'Approved exception', approved_by: 'lead@example.com' },
  nfr_validation: passGate.nfr_validation,
};

const BACKEND_STORY = `---
epic: epic.9.functional-agents
status: "In Progress"
story_type: "backend / Mastra agent"
---

# Story 9.5

## Status

In Progress

## Acceptance Criteria

1. First criterion.

## Tasks / Subtasks

- [x] **Task 0** — (AC: 1)
- [x] **Task 1** — (AC: 1)

## Dev Agent Record

All tasks complete.
`;

// ---------------------------------------------------------------------------
// dodDimensionResultSchema
// ---------------------------------------------------------------------------

test('dodDimensionResultSchema: parses valid PASS result', () => {
  const r = dodDimensionResultSchema.safeParse({ overall: 'PASS', summary: 'All good.', gaps: [] });
  assert.equal(r.success, true);
});

test('dodDimensionResultSchema: parses valid NEEDS_MANUAL_REVIEW result', () => {
  const r = dodDimensionResultSchema.safeParse({
    overall: 'NEEDS_MANUAL_REVIEW',
    summary: 'No gate.',
    gaps: ['Gate absent'],
  });
  assert.equal(r.success, true);
});

test('dodDimensionResultSchema: rejects unknown overall value', () => {
  const r = dodDimensionResultSchema.safeParse({ overall: 'UNKNOWN', summary: 'x', gaps: [] });
  assert.equal(r.success, false);
});

test('dodDimensionResultSchema: rejects missing summary field', () => {
  const r = dodDimensionResultSchema.safeParse({ overall: 'PASS', gaps: [] });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// finaliseOutputSchema
// ---------------------------------------------------------------------------

test('finaliseOutputSchema: parses accepted output', () => {
  const input = {
    dimensions: allPassDimensions,
    accepted: true,
    dodBody: '## DoD\n\n| Dim | Status |\n|---|---|\n| AC | ✅ PASS |',
    prNumber: 42,
    blocker: { halted: false, reason: null },
  };
  const r = finaliseOutputSchema.safeParse(input);
  assert.equal(r.success, true);
});

test('finaliseOutputSchema: parses halted output with null dodBody', () => {
  const input = {
    dimensions: {
      ...allPassDimensions,
      ac: { overall: 'FAIL', summary: 'Missing.', gaps: ['AC 1 not covered'] },
    },
    accepted: false,
    dodBody: null,
    prNumber: null,
    blocker: { halted: true, reason: 'AC dimension FAIL' },
  };
  const r = finaliseOutputSchema.safeParse(input);
  assert.equal(r.success, true);
});

test('finaliseOutputSchema: rejects missing blocker field', () => {
  const input = {
    dimensions: allPassDimensions,
    accepted: true,
    dodBody: 'text',
    prNumber: 1,
  };
  const r = finaliseOutputSchema.safeParse(input);
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// evaluateAcceptance — matrix branches
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// acceptByGate — task.52 gate-authoritative acceptance (dimensions NOT consulted)
// ---------------------------------------------------------------------------

test('acceptByGate: PASS gate → accepted, regardless of (ignored) dimensions', () => {
  const { accepted, gaps } = acceptByGate(passGate);
  assert.equal(accepted, true);
  assert.equal(gaps.length, 0);
});

test('acceptByGate: WAIVED(active=true) → accepted', () => {
  assert.equal(acceptByGate(waivedActiveGate).accepted, true);
});

test('acceptByGate: WAIVED(active=false) → not accepted', () => {
  const { accepted, gaps } = acceptByGate({ gate: 'WAIVED', waiver: { active: false } });
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('waiver.active')));
});

test('acceptByGate: CONCERNS gate → not accepted', () => {
  const { accepted, gaps } = acceptByGate({ gate: 'CONCERNS' });
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('CONCERNS')));
});

test('acceptByGate: FAIL gate → not accepted', () => {
  assert.equal(acceptByGate({ gate: 'FAIL' }).accepted, false);
});

test('acceptByGate: missing gate → not accepted', () => {
  const { accepted, gaps } = acceptByGate(null);
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('missing')));
});

test('acceptByGate: PASS gate accepts even though the agent dimensions would FAIL (the task.52 fix)', () => {
  // The dogfood regression: ac:FAIL (circular "status In Progress") + nfr:NEEDS_MANUAL_REVIEW. The gate
  // is PASS, so gate-authoritative acceptance accepts; evaluateAcceptance (advisory) would have rejected.
  const adverseDims = {
    ...allPassDimensions,
    ac: { overall: 'FAIL' as const, summary: 'status In Progress', gaps: ['no artifacts'] },
    nfr: { overall: 'NEEDS_MANUAL_REVIEW' as const, summary: 'no gate', gaps: ['unavailable'] },
  };
  assert.equal(acceptByGate(passGate).accepted, true);
  assert.equal(evaluateAcceptance(adverseDims, passGate).accepted, false); // advisory disagrees, ignored
});

test('evaluateAcceptance: all PASS + PASS gate → accepted true, no gaps', () => {
  const { accepted, gaps } = evaluateAcceptance(allPassDimensions, passGate);
  assert.equal(accepted, true);
  assert.equal(gaps.length, 0);
});

test('evaluateAcceptance: all PASS + WAIVED(active=true) → accepted true', () => {
  const { accepted } = evaluateAcceptance(allPassDimensions, waivedActiveGate);
  assert.equal(accepted, true);
});

test('evaluateAcceptance: all PASS + WAIVED(active=false) → accepted false', () => {
  const gate = { gate: 'WAIVED' as const, waiver: { active: false } };
  const { accepted, gaps } = evaluateAcceptance(allPassDimensions, gate);
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('waiver.active')));
});

test('evaluateAcceptance: one FAIL dimension → accepted false', () => {
  const dims = {
    ...allPassDimensions,
    ac: { overall: 'FAIL' as const, summary: 'Gaps.', gaps: ['AC 1 missing'] },
  };
  const { accepted, gaps } = evaluateAcceptance(dims, passGate);
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes("'ac'")));
});

test('evaluateAcceptance: PARTIAL dimension → accepted false', () => {
  const dims = {
    ...allPassDimensions,
    security: { overall: 'PARTIAL' as const, summary: 'Some concerns.', gaps: ['x'] },
  };
  const { accepted } = evaluateAcceptance(dims, passGate);
  assert.equal(accepted, false);
});

test('evaluateAcceptance: NEEDS_MANUAL_REVIEW dimension → accepted false', () => {
  const dims = {
    ...allPassDimensions,
    nfr: { overall: 'NEEDS_MANUAL_REVIEW' as const, summary: 'No gate.', gaps: ['missing'] },
  };
  const { accepted } = evaluateAcceptance(dims, passGate);
  assert.equal(accepted, false);
});

test('evaluateAcceptance: CONCERNS gate → accepted false', () => {
  const gate = { gate: 'CONCERNS' as const };
  const { accepted, gaps } = evaluateAcceptance(allPassDimensions, gate);
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('CONCERNS')));
});

test('evaluateAcceptance: FAIL gate → accepted false', () => {
  const gate = { gate: 'FAIL' as const };
  const { accepted, gaps } = evaluateAcceptance(allPassDimensions, gate);
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('FAIL')));
});

test('evaluateAcceptance: null gate → accepted false', () => {
  const { accepted, gaps } = evaluateAcceptance(allPassDimensions, null);
  assert.equal(accepted, false);
  assert.ok(gaps.some((g) => g.includes('QA gate')));
});

// ---------------------------------------------------------------------------
// buildDodBody
// ---------------------------------------------------------------------------

test('buildDodBody: full-pass input returns non-empty markdown', () => {
  const body = buildDodBody(allPassDimensions, passGate, 'Story 9.5', 42);
  assert.ok(body.length > 0);
  assert.match(body, /## Definition of Done/);
  assert.match(body, /\*\*PR\*\*: #42/);
  assert.match(body, /PASS/);
  assert.match(body, /<!-- finalise-canonical-summary -->/);
});

test('buildDodBody: halted input (FAIL dimension, FAIL gate) still returns table rows', () => {
  const dims = {
    ...allPassDimensions,
    ac: { overall: 'FAIL' as const, summary: 'Gaps.', gaps: ['AC 1'] },
  };
  const gate = { gate: 'FAIL' as const };
  const body = buildDodBody(dims, gate, 'Story 9.5', null);
  assert.match(body, /❌ FAIL/);
  assert.match(body, /\*\*PR\*\*: \(not resolved\)/);
});

test('buildDodBody: WAIVED gate shows waiver details', () => {
  const body = buildDodBody(allPassDimensions, waivedActiveGate, 'Story 9.5', 7);
  assert.match(body, /WAIVED/);
  assert.match(body, /Approved exception/);
});

// ---------------------------------------------------------------------------
// checkNfrValidation
// ---------------------------------------------------------------------------

test('checkNfrValidation: all four PASS → PASS', () => {
  const result = checkNfrValidation(passGate);
  assert.equal(result.overall, 'PASS');
  assert.equal(result.gaps.length, 0);
});

test('checkNfrValidation: one FAIL → FAIL', () => {
  const gate = {
    gate: 'CONCERNS' as const,
    nfr_validation: {
      security: { status: 'FAIL' as const, notes: 'Bad crypto' },
      performance: { status: 'PASS' as const },
      reliability: { status: 'PASS' as const },
      maintainability: { status: 'PASS' as const },
    },
  };
  const result = checkNfrValidation(gate);
  assert.equal(result.overall, 'FAIL');
  assert.ok(result.gaps.some((g) => g.includes('security')));
});

test('checkNfrValidation: CONCERNS only (no FAIL) → PARTIAL', () => {
  const gate = {
    gate: 'CONCERNS' as const,
    nfr_validation: {
      security: { status: 'PASS' as const },
      performance: { status: 'CONCERNS' as const, notes: 'Slow' },
      reliability: { status: 'PASS' as const },
      maintainability: { status: 'PASS' as const },
    },
  };
  const result = checkNfrValidation(gate);
  assert.equal(result.overall, 'PARTIAL');
  assert.ok(result.gaps.some((g) => g.includes('performance')));
});

test('checkNfrValidation: null gate → NEEDS_MANUAL_REVIEW', () => {
  const result = checkNfrValidation(null);
  assert.equal(result.overall, 'NEEDS_MANUAL_REVIEW');
  assert.ok(result.gaps.length > 0);
});

test('checkNfrValidation: gate with no nfr_validation → NEEDS_MANUAL_REVIEW', () => {
  const result = checkNfrValidation({ gate: 'PASS' });
  assert.equal(result.overall, 'NEEDS_MANUAL_REVIEW');
});

// ---------------------------------------------------------------------------
// checkAcTraceability (smoke tests)
// ---------------------------------------------------------------------------

test('checkAcTraceability: all tasks [x] + Dev Agent Record → PASS', () => {
  const result = checkAcTraceability(BACKEND_STORY);
  assert.equal(result.overall, 'PASS');
  assert.equal(result.gaps.length, 0);
});

test('checkAcTraceability: unchecked task → FAIL', () => {
  const story = BACKEND_STORY.replace('- [x] **Task 0**', '- [ ] **Task 0**');
  const result = checkAcTraceability(story);
  assert.equal(result.overall, 'FAIL');
  assert.ok(result.gaps.some((g) => g.includes('unchecked')));
});

test('checkAcTraceability: no Dev Agent Record → FAIL', () => {
  const story = BACKEND_STORY.replace('## Dev Agent Record', '## Other Section');
  const result = checkAcTraceability(story);
  assert.equal(result.overall, 'FAIL');
  assert.ok(result.gaps.some((g) => g.includes('Dev Agent Record')));
});

// ---------------------------------------------------------------------------
// checkSecurity (smoke tests)
// ---------------------------------------------------------------------------

test('checkSecurity: backend/agent story → PASS (no auth or API surface)', () => {
  const result = checkSecurity(BACKEND_STORY);
  assert.equal(result.overall, 'PASS');
});

test('checkSecurity: no auth/API surface → PASS (backend)', () => {
  const nonAuthStory = `---\nstory_type: "data pipeline"\n---\n# Story\n`;
  const result = checkSecurity(nonAuthStory);
  assert.equal(result.overall, 'PASS');
});

// ---------------------------------------------------------------------------
// checkCompliance (smoke tests)
// ---------------------------------------------------------------------------

test('checkCompliance: backend/agent story type → PASS (no changelog required)', () => {
  const result = checkCompliance(BACKEND_STORY);
  assert.equal(result.overall, 'PASS');
});

test('checkCompliance: ui story without changelog → PARTIAL', () => {
  const uiStory = `---\nstory_type: "ui feature"\n---\n# Story\n\nThis story adds a new button.`;
  const result = checkCompliance(uiStory);
  assert.equal(result.overall, 'PARTIAL');
  assert.ok(result.gaps.some((g) => g.toLowerCase().includes('changelog')));
});

// ---------------------------------------------------------------------------
// checkDocs (smoke tests)
// ---------------------------------------------------------------------------

test('checkDocs: agent/backend story → PASS (no user-facing docs required)', () => {
  const result = checkDocs(BACKEND_STORY);
  assert.equal(result.overall, 'PASS');
});

test('checkDocs: task story (no specific story_type) → PASS', () => {
  const taskStory = `---\nstory_type: "technical task"\n---\n# Task\n`;
  const result = checkDocs(taskStory);
  assert.equal(result.overall, 'PASS');
});
