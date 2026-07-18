import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideGate,
  calcQualityScore,
  distilGateReason,
  gateFileName,
  serializeGateYaml,
  qaGateSchema,
  qaAgentOutputSchema,
  clarificationSchema,
  type QaGate,
} from './qa-gate-output.ts';

// --- decideGate: each rule branch (FAIL-first order) ---

test('decideGate: risk ≥ 9 → FAIL', () => {
  const r = decideGate({ riskScores: [9], topIssues: [], nfr: [] });
  assert.equal(r.gate, 'FAIL');
  assert.match(r.reason, /9/);
});

test('decideGate: P0 security-test missing → FAIL', () => {
  assert.equal(decideGate({ p0SecurityTestMissing: true, topIssues: [], nfr: [] }).gate, 'FAIL');
});

test('decideGate: high severity → FAIL', () => {
  assert.equal(decideGate({ topIssues: [{ severity: 'high' }], nfr: [] }).gate, 'FAIL');
});

test('decideGate: NFR FAIL → FAIL', () => {
  assert.equal(decideGate({ topIssues: [], nfr: [{ status: 'FAIL' }] }).gate, 'FAIL');
});

test('decideGate: risk ≥ 6 (and < 9) → CONCERNS', () => {
  const r = decideGate({ riskScores: [6], topIssues: [], nfr: [] });
  assert.equal(r.gate, 'CONCERNS');
  assert.match(r.reason, /6/);
});

test('decideGate: P0 test missing → CONCERNS', () => {
  assert.equal(decideGate({ p0TestMissing: true, topIssues: [], nfr: [] }).gate, 'CONCERNS');
});

test('decideGate: medium severity only → CONCERNS', () => {
  assert.equal(decideGate({ topIssues: [{ severity: 'medium' }], nfr: [] }).gate, 'CONCERNS');
});

test('decideGate: NFR CONCERNS → CONCERNS', () => {
  assert.equal(decideGate({ topIssues: [], nfr: [{ status: 'CONCERNS' }] }).gate, 'CONCERNS');
});

test('decideGate: clean → PASS deterministic', () => {
  const r = decideGate({ topIssues: [], nfr: [{ status: 'PASS' }] });
  assert.equal(r.gate, 'PASS');
  assert.equal(r.deterministic, true);
});

test('decideGate: waiverActive → WAIVED', () => {
  const r = decideGate({ waiverActive: true, topIssues: [{ severity: 'high' }], nfr: [] });
  assert.equal(r.gate, 'WAIVED');
});

test('decideGate: FAIL-first — maxRisk 7 + high severity resolves to FAIL, not CONCERNS', () => {
  const r = decideGate({ riskScores: [7], topIssues: [{ severity: 'high' }], nfr: [] });
  assert.equal(r.gate, 'FAIL');
});

test('decideGate: unresolved decision → not deterministic', () => {
  assert.equal(
    decideGate({ topIssues: [], nfr: [], unresolvedDecision: true }).deterministic,
    false,
  );
});

test('decideGate: unresolved decision still flags non-deterministic on a PASS gate', () => {
  const r = decideGate({ topIssues: [], nfr: [{ status: 'PASS' }], unresolvedDecision: true });
  assert.equal(r.gate, 'PASS');
  assert.equal(r.deterministic, false);
});

// --- calcQualityScore ---

test('calcQualityScore: clean → 100', () => {
  assert.equal(calcQualityScore([{ status: 'PASS' }], []), 100);
});

test('calcQualityScore: 1 FAIL + 1 CONCERNS → 70', () => {
  assert.equal(calcQualityScore([{ status: 'FAIL' }, { status: 'CONCERNS' }], []), 70);
});

test('calcQualityScore: high + medium issues count as FAIL + CONCERNS', () => {
  assert.equal(calcQualityScore([], [{ severity: 'high' }, { severity: 'medium' }]), 70);
});

test('calcQualityScore: bounded at 0', () => {
  const nfr = [
    { status: 'FAIL' as const },
    { status: 'FAIL' as const },
    { status: 'FAIL' as const },
  ];
  const issues = [
    { severity: 'high' as const },
    { severity: 'high' as const },
    { severity: 'high' as const },
  ];
  assert.equal(calcQualityScore(nfr, issues), 0);
});

// --- gateFileName ---

test('gateFileName: canonical path', () => {
  assert.equal(
    gateFileName({ epic: '9', story: '3', num: 1, name: 'initial-review' }),
    'story.9.3.gate.1.initial-review.yml',
  );
});

// task.44 — a task run yields `task.{id}.gate.*.qa-task.yml` (was the bleed `story..{id}.gate.*.qa-story.yml`).
test('gateFileName: task kind yields task-flavoured gate name', () => {
  assert.equal(
    gateFileName({ kind: 'task', epic: '', story: '44', num: 2, name: 'qa-task' }),
    'task.44.gate.2.qa-task.yml',
  );
});

// develop-story regression guard: explicit story kind stays story-flavoured.
test('gateFileName: story kind stays story-flavoured (no regression)', () => {
  assert.equal(
    gateFileName({ kind: 'story', epic: '7', story: '4', num: 3, name: 'qa-story' }),
    'story.7.4.gate.3.qa-story.yml',
  );
});

// --- serializeGateYaml round-trips key fields ---

const sampleGate: QaGate = {
  schema: 1,
  story: '9.3',
  story_title: 'qaStoryAgent',
  gate: 'PASS',
  status_reason: 'All checks passed',
  reviewer: 'QA Story Agent',
  updated: '2026-06-09T00:00:00Z',
  top_issues: [],
  waiver: { active: false, reason: null, approved_by: null },
  quality_score: 100,
  evidence: { tests_reviewed: 3, risks_identified: 0, trace: { ac_covered: [1, 2], ac_gaps: [] } },
  nfr_validation: {
    security: { status: 'PASS', notes: '' },
    performance: { status: 'PASS', notes: '' },
    reliability: { status: 'PASS', notes: '' },
    maintainability: { status: 'PASS', notes: '' },
  },
};

test('serializeGateYaml: emits fixed-enum gate + empty top_issues + trace arrays', () => {
  const yaml = serializeGateYaml(sampleGate);
  assert.match(yaml, /^schema: 1$/m);
  assert.match(yaml, /gate: PASS/);
  assert.match(yaml, /top_issues: \[\]/);
  assert.match(yaml, /ac_covered: \[1, 2\]/);
  assert.match(yaml, /ac_gaps: \[\]/);
  assert.match(yaml, /waiver: \{ active: false/);
});

test('serializeGateYaml: emits top_issues block with fixed enums', () => {
  const yaml = serializeGateYaml({
    ...sampleGate,
    gate: 'FAIL',
    quality_score: 80,
    top_issues: [
      {
        id: 'SEC-001',
        severity: 'high',
        finding: 'leak',
        suggested_action: 'fix',
        suggested_owner: 'dev',
      },
    ],
  });
  assert.match(yaml, /- id: "SEC-001"/);
  assert.match(yaml, /severity: high/);
  assert.match(yaml, /suggested_owner: dev/);
});

test('serializeGateYaml: emits active waiver inline with approved_by', () => {
  const yaml = serializeGateYaml({
    ...sampleGate,
    gate: 'WAIVED',
    waiver: { active: true, reason: 'accepted risk', approved_by: 'po' },
  });
  assert.match(yaml, /waiver: \{ active: true, reason: "accepted risk", approved_by: "po" \}/);
});

test('serializeGateYaml: escapes embedded quotes', () => {
  const yaml = serializeGateYaml({ ...sampleGate, status_reason: 'has "quotes"' });
  assert.match(yaml, /status_reason: "has \\"quotes\\""/);
});

// --- schema parse accept/reject ---

test('qaGateSchema: accepts a well-formed gate', () => {
  assert.doesNotThrow(() => qaGateSchema.parse(sampleGate));
});

test('qaGateSchema: rejects out-of-set severity', () => {
  const bad = {
    ...sampleGate,
    top_issues: [
      {
        id: 'SEC-001',
        severity: 'critical',
        finding: 'x',
        suggested_action: 'y',
        suggested_owner: 'dev',
      },
    ],
  };
  assert.throws(() => qaGateSchema.parse(bad));
});

test('qaGateSchema: rejects out-of-set NFR status', () => {
  const bad = {
    ...sampleGate,
    nfr_validation: { ...sampleGate.nfr_validation, security: { status: 'BAD', notes: '' } },
  };
  assert.throws(() => qaGateSchema.parse(bad));
});

test('qaGateSchema: rejects out-of-set owner', () => {
  const bad = {
    ...sampleGate,
    top_issues: [
      {
        id: 'SEC-001',
        severity: 'high',
        finding: 'x',
        suggested_action: 'y',
        suggested_owner: 'qa',
      },
    ],
  };
  assert.throws(() => qaGateSchema.parse(bad));
});

test('qaGateSchema: rejects quality_score out of 0–100', () => {
  assert.throws(() => qaGateSchema.parse({ ...sampleGate, quality_score: 101 }));
});

test('clarificationSchema: accepts 2–4 options', () => {
  assert.doesNotThrow(() =>
    clarificationSchema.parse({
      question: 'Which file is most critical?',
      header: 'Critical',
      options: [
        { label: 'a', description: 'aa' },
        { label: 'b', description: 'bb' },
      ],
    }),
  );
});

test('clarificationSchema: rejects fewer than 2 options', () => {
  assert.throws(() =>
    clarificationSchema.parse({
      question: 'q',
      header: 'h',
      options: [{ label: 'a', description: 'aa' }],
    }),
  );
});

test('clarificationSchema: rejects more than 4 options', () => {
  assert.throws(() =>
    clarificationSchema.parse({
      question: 'q',
      header: 'h',
      options: [
        { label: 'a', description: '1' },
        { label: 'b', description: '2' },
        { label: 'c', description: '3' },
        { label: 'd', description: '4' },
        { label: 'e', description: '5' },
      ],
    }),
  );
});

test('qaAgentOutputSchema: accepts the full agent output shape (no gateFile — caller persists)', () => {
  assert.doesNotThrow(() =>
    qaAgentOutputSchema.parse({
      gate: sampleGate,
      clarity: { deterministic: true, reason: 'clean' },
      clarifications: [],
    }),
  );
});

test('qaAgentOutputSchema: rejects > 12 clarifications (batch-shape guard)', () => {
  const one = {
    question: 'q',
    header: 'h',
    options: [
      { label: 'a', description: '1' },
      { label: 'b', description: '2' },
    ],
  };
  assert.throws(() =>
    qaAgentOutputSchema.parse({
      gate: sampleGate,
      clarity: { deterministic: true, reason: 'r' },
      clarifications: Array(13).fill(one),
    }),
  );
});

// --- task.86 — distilGateReason (bounded terminal gate-reason roll-up) ---

const issue = (
  severity: 'low' | 'medium' | 'high',
  finding: string,
  owner = 'dev',
  action = '',
) => ({
  id: `X-${severity}`,
  severity,
  finding,
  suggested_action: action,
  suggested_owner: owner as 'dev' | 'sm' | 'po',
});

test('distilGateReason: substantive (high severity) — cosmetic:false, verdict + count + roll-up', () => {
  const gate: QaGate = {
    ...sampleGate,
    gate: 'FAIL',
    top_issues: [issue('high', 'null deref in handler'), issue('low', 'nit')],
  };
  const r = distilGateReason(gate, false);
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.issueCount, 2);
  assert.equal(r.cosmetic, false);
  assert.deepEqual(r.severities, { high: 1, low: 1 });
  assert.deepEqual(r.topFindings, ['null deref in handler', 'nit']);
});

test('distilGateReason: cosmetic flag is passed through (single-sourced by caller)', () => {
  const gate: QaGate = {
    ...sampleGate,
    gate: 'CONCERNS',
    top_issues: [issue('low', 'consider documenting', 'po', 'document the field')],
  };
  // caller decides cosmetic via isNonActionableConcerns — distiller just records it
  assert.equal(distilGateReason(gate, true).cosmetic, true);
  assert.equal(distilGateReason(gate, false).cosmetic, false);
});

test('distilGateReason: empty top_issues — issueCount 0, empty roll-up, caller cosmetic honoured', () => {
  const gate: QaGate = { ...sampleGate, gate: 'CONCERNS', top_issues: [] };
  const r = distilGateReason(gate, true);
  assert.equal(r.issueCount, 0);
  assert.deepEqual(r.topFindings, []);
  assert.deepEqual(r.severities, {});
  assert.equal(r.cosmetic, true);
});

test('distilGateReason: caps topFindings at 3 (issueCount keeps full total)', () => {
  const gate: QaGate = {
    ...sampleGate,
    gate: 'FAIL',
    top_issues: [
      issue('high', 'a'),
      issue('high', 'b'),
      issue('medium', 'c'),
      issue('low', 'd'),
      issue('low', 'e'),
    ],
  };
  const r = distilGateReason(gate, false);
  assert.equal(r.issueCount, 5);
  assert.equal(r.topFindings.length, 3);
  assert.deepEqual(r.topFindings, ['a', 'b', 'c']);
  assert.deepEqual(r.severities, { high: 2, medium: 1, low: 2 });
});

test('distilGateReason: truncates each finding to 160 chars', () => {
  const long = 'x'.repeat(500);
  const gate: QaGate = { ...sampleGate, gate: 'FAIL', top_issues: [issue('high', long)] };
  const r = distilGateReason(gate, false);
  assert.equal(r.topFindings[0].length, 160);
});
