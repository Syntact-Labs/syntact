import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  surfaceMapOutputSchema,
  loopAuditOutputSchema,
  testTriageOutputSchema,
  traceabilityMapOutputSchema,
  trackerPollOutputSchema,
  resumeDetectorOutputSchema,
  prBodyOutputSchema,
  qaCodeReviewOutputSchema,
  mapCodeReviewToTopIssues,
  serializeCodeReview,
  type QaCodeReviewFinding,
} from './analysis-outputs.ts';

// ---------------------------------------------------------------------------
// surfaceMapOutputSchema
// ---------------------------------------------------------------------------

test('surfaceMapOutputSchema: accepts valid shape with planFile null', () => {
  const r = surfaceMapOutputSchema.safeParse({
    files: [{ path: 'src/foo.ts', relevance: 'core logic' }],
    planFile: null,
    truncated: false,
  });
  assert.equal(r.success, true);
});

test('surfaceMapOutputSchema: accepts exactly 20 files', () => {
  const files = Array.from({ length: 20 }, (_, i) => ({
    path: `src/file${i}.ts`,
    relevance: 'relevant',
  }));
  const r = surfaceMapOutputSchema.safeParse({ files, planFile: 'plan.md', truncated: true });
  assert.equal(r.success, true);
});

test('surfaceMapOutputSchema: rejects more than 20 files', () => {
  const files = Array.from({ length: 21 }, (_, i) => ({
    path: `src/file${i}.ts`,
    relevance: 'relevant',
  }));
  const r = surfaceMapOutputSchema.safeParse({ files, planFile: null, truncated: true });
  assert.equal(r.success, false);
});

test('surfaceMapOutputSchema: rejects missing required field (truncated)', () => {
  const r = surfaceMapOutputSchema.safeParse({
    files: [{ path: 'src/foo.ts', relevance: 'x' }],
    planFile: null,
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// loopAuditOutputSchema
// ---------------------------------------------------------------------------

test('loopAuditOutputSchema: parses a valid progressing result with non-null hash', () => {
  const r = loopAuditOutputSchema.safeParse({
    status: 'progressing',
    completed: 3,
    total: 7,
    lastCommitHash: 'abc1234',
  });
  assert.equal(r.success, true);
});

test('loopAuditOutputSchema: accepts null lastCommitHash', () => {
  const r = loopAuditOutputSchema.safeParse({
    status: 'complete',
    completed: 7,
    total: 7,
    lastCommitHash: null,
  });
  assert.equal(r.success, true);
});

test('loopAuditOutputSchema: rejects invalid status enum', () => {
  const r = loopAuditOutputSchema.safeParse({
    status: 'unknown',
    completed: 3,
    total: 7,
    lastCommitHash: null,
  });
  assert.equal(r.success, false);
});

// Note: `completed <= total` is a caller-enforced logical invariant, NOT a schema constraint.
// A schema-valid object may have completed > total; the calling step is responsible for that check.
test('loopAuditOutputSchema: completed > total is schema-valid (caller-enforced invariant)', () => {
  const r = loopAuditOutputSchema.safeParse({
    status: 'progressing',
    completed: 9,
    total: 7,
    lastCommitHash: 'abc1234',
  });
  assert.equal(r.success, true);
});

// ---------------------------------------------------------------------------
// testTriageOutputSchema
// ---------------------------------------------------------------------------

test('testTriageOutputSchema: accepts exactly 10 failures with truncated_count 2', () => {
  const failures = Array.from({ length: 10 }, (_, i) => ({
    classification: 'real' as const,
    file: `test${i}.spec.ts`,
    line: i + 1,
    reason: 'real regression',
  }));
  const r = testTriageOutputSchema.safeParse({
    counts: { real: 10, flaky: 0, unrelated: 0 },
    failures,
    truncated_count: 2,
    next_file: 'src/foo.ts',
  });
  assert.equal(r.success, true);
});

test('testTriageOutputSchema: rejects 11 failures (.max(10) on failures[])', () => {
  const failures = Array.from({ length: 11 }, (_, i) => ({
    classification: 'real' as const,
    file: `test${i}.spec.ts`,
    line: i + 1,
    reason: 'real regression',
  }));
  const r = testTriageOutputSchema.safeParse({
    counts: { real: 11, flaky: 0, unrelated: 0 },
    failures,
    truncated_count: 0,
    next_file: null,
  });
  assert.equal(r.success, false);
});

test('testTriageOutputSchema: accepts truncated_count 0 and next_file null', () => {
  const r = testTriageOutputSchema.safeParse({
    counts: { real: 0, flaky: 0, unrelated: 0 },
    failures: [],
    truncated_count: 0,
    next_file: null,
  });
  assert.equal(r.success, true);
});

test('testTriageOutputSchema: accepts null line on a failure', () => {
  const r = testTriageOutputSchema.safeParse({
    counts: { real: 1, flaky: 0, unrelated: 0 },
    failures: [{ classification: 'real', file: 'a.spec.ts', line: null, reason: 'unknown line' }],
    truncated_count: 0,
    next_file: 'a.spec.ts',
  });
  assert.equal(r.success, true);
});

test('testTriageOutputSchema: rejects invalid classification enum', () => {
  const r = testTriageOutputSchema.safeParse({
    counts: { real: 1, flaky: 0, unrelated: 0 },
    failures: [{ classification: 'maybe', file: 'a.spec.ts', line: 1, reason: 'x' }],
    truncated_count: 0,
    next_file: null,
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// traceabilityMapOutputSchema
// ---------------------------------------------------------------------------

test('traceabilityMapOutputSchema: accepts valid mappings with one entry per AC', () => {
  const r = traceabilityMapOutputSchema.safeParse({
    mappings: [
      { ac: 1, evidence: ['src/foo.ts:10', 'foo.spec.ts'], covered: true },
      { ac: 2, evidence: [], covered: false },
    ],
    uncoveredCount: 1,
  });
  assert.equal(r.success, true);
});

test('traceabilityMapOutputSchema: rejects missing uncoveredCount', () => {
  const r = traceabilityMapOutputSchema.safeParse({
    mappings: [{ ac: 1, evidence: [], covered: false }],
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// trackerPollOutputSchema
// ---------------------------------------------------------------------------

test('trackerPollOutputSchema: accepts verified true with null discrepancy', () => {
  const r = trackerPollOutputSchema.safeParse({
    verified: true,
    currentStatus: 'In Progress',
    currentBoardColumn: 'In Progress',
    discrepancy: null,
  });
  assert.equal(r.success, true);
});

test('trackerPollOutputSchema: accepts verified false with discrepancy populated', () => {
  const r = trackerPollOutputSchema.safeParse({
    verified: false,
    currentStatus: 'Todo',
    currentBoardColumn: null,
    discrepancy: 'expected In Progress, got Todo',
  });
  assert.equal(r.success, true);
});

test('trackerPollOutputSchema: rejects missing currentStatus', () => {
  const r = trackerPollOutputSchema.safeParse({
    verified: true,
    currentBoardColumn: null,
    discrepancy: null,
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// resumeDetectorOutputSchema
// ---------------------------------------------------------------------------

test('resumeDetectorOutputSchema: accepts empty blockingIssues', () => {
  const r = resumeDetectorOutputSchema.safeParse({
    recommendedStage: 3,
    blockingIssues: [],
    deltasSincePause: [],
  });
  assert.equal(r.success, true);
});

test('resumeDetectorOutputSchema: accepts non-empty blockingIssues (halt is caller concern)', () => {
  const r = resumeDetectorOutputSchema.safeParse({
    recommendedStage: 2,
    blockingIssues: ['Missing QA gate file'],
    deltasSincePause: ['story.9.7.implementation.1.md'],
  });
  assert.equal(r.success, true);
});

test('resumeDetectorOutputSchema: rejects non-integer recommendedStage', () => {
  const r = resumeDetectorOutputSchema.safeParse({
    recommendedStage: 2.5,
    blockingIssues: [],
    deltasSincePause: [],
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// prBodyOutputSchema
// ---------------------------------------------------------------------------

test('prBodyOutputSchema: accepts non-empty string', () => {
  const r = prBodyOutputSchema.safeParse({ prBody: '## Summary\n\nFoo\n\nCloses #42' });
  assert.equal(r.success, true);
});

// Note: an empty string is schema-valid; IV7 (non-empty templated body) is enforced separately
// via the throwaway harness, NOT by the schema.
test('prBodyOutputSchema: accepts empty string (IV7 non-empty enforced in harness, not schema)', () => {
  const r = prBodyOutputSchema.safeParse({ prBody: '' });
  assert.equal(r.success, true);
});

test('prBodyOutputSchema: rejects non-string prBody', () => {
  const r = prBodyOutputSchema.safeParse({ prBody: 123 });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// qaCodeReviewOutputSchema (task.40)
// ---------------------------------------------------------------------------

const VALID_FINDING = {
  id: 'CR-1',
  category: 'bug' as const,
  severity: 'high' as const,
  confidence: 'high' as const,
  file_line: 'src/foo.ts:42',
  finding: 'null deref on the early-return path',
  suggested_action: 'guard with an optional chain',
  suggested_owner: 'dev' as const,
};
const REVIEWED = 'src/foo.ts (1 file, 1 hunk)';

test('qaCodeReviewOutputSchema: accepts a valid finding', () => {
  const r = qaCodeReviewOutputSchema.safeParse({
    reviewed: REVIEWED,
    findings: [VALID_FINDING],
    truncated_count: 0,
  });
  assert.equal(r.success, true);
});

test('qaCodeReviewOutputSchema: accepts an empty findings array (no-op review)', () => {
  const r = qaCodeReviewOutputSchema.safeParse({
    reviewed: REVIEWED,
    findings: [],
    truncated_count: 0,
  });
  assert.equal(r.success, true);
});

test('qaCodeReviewOutputSchema: rejects a missing reviewed field (canonical contract)', () => {
  const r = qaCodeReviewOutputSchema.safeParse({ findings: [], truncated_count: 0 });
  assert.equal(r.success, false);
});

test('qaCodeReviewOutputSchema: accepts exactly 20 findings, rejects 21 (cap)', () => {
  const mk = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...VALID_FINDING, id: `CR-${i + 1}` }));
  assert.equal(
    qaCodeReviewOutputSchema.safeParse({ reviewed: REVIEWED, findings: mk(20), truncated_count: 0 })
      .success,
    true,
  );
  assert.equal(
    qaCodeReviewOutputSchema.safeParse({ reviewed: REVIEWED, findings: mk(21), truncated_count: 1 })
      .success,
    false,
  );
});

test('qaCodeReviewOutputSchema: rejects an unknown category', () => {
  const r = qaCodeReviewOutputSchema.safeParse({
    reviewed: REVIEWED,
    findings: [{ ...VALID_FINDING, category: 'nit' }],
    truncated_count: 0,
  });
  assert.equal(r.success, false);
});

test('qaCodeReviewOutputSchema: rejects suggested_owner other than dev', () => {
  const r = qaCodeReviewOutputSchema.safeParse({
    reviewed: REVIEWED,
    findings: [{ ...VALID_FINDING, suggested_owner: 'sm' }],
    truncated_count: 0,
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// mapCodeReviewToTopIssues (task.40) — bug + high-confidence ONLY; cleanups / low-confidence excluded
// ---------------------------------------------------------------------------

const bug = (over: Partial<QaCodeReviewFinding> = {}): QaCodeReviewFinding => ({
  ...VALID_FINDING,
  ...over,
});

test('mapCodeReviewToTopIssues: a bug + high confidence becomes a CR-{cycle}-{n} top issue', () => {
  const out = mapCodeReviewToTopIssues([bug()], 2);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], {
    id: 'CR-2-1',
    severity: 'high',
    finding: VALID_FINDING.finding,
    suggested_action: VALID_FINDING.suggested_action,
    suggested_owner: 'dev',
  });
});

test('mapCodeReviewToTopIssues: cleanups are excluded (never block)', () => {
  const out = mapCodeReviewToTopIssues([bug({ category: 'cleanup' })], 1);
  assert.equal(out.length, 0);
});

test('mapCodeReviewToTopIssues: non-high-confidence bugs are excluded (never block)', () => {
  assert.equal(mapCodeReviewToTopIssues([bug({ confidence: 'medium' })], 1).length, 0);
  assert.equal(mapCodeReviewToTopIssues([bug({ confidence: 'low' })], 1).length, 0);
});

test('mapCodeReviewToTopIssues: numbers only the blocking subset, 1-based per cycle', () => {
  const findings = [
    bug({ id: 'a' }), // qualifies
    bug({ id: 'b', category: 'cleanup' }), // excluded
    bug({ id: 'c', confidence: 'low' }), // excluded
    bug({ id: 'd', severity: 'medium' }), // qualifies (bug + high confidence; severity carried through)
  ];
  const out = mapCodeReviewToTopIssues(findings, 3);
  assert.deepEqual(
    out.map((i) => i.id),
    ['CR-3-1', 'CR-3-2'],
  );
  assert.equal(out[1].severity, 'medium');
});

test('mapCodeReviewToTopIssues: empty findings yield no top issues', () => {
  assert.deepEqual(mapCodeReviewToTopIssues([], 1), []);
});

// ---------------------------------------------------------------------------
// serializeCodeReview (task.40)
// ---------------------------------------------------------------------------

test('serializeCodeReview: empty findings → a single no-findings line', () => {
  const s = serializeCodeReview({ reviewed: REVIEWED, findings: [], truncated_count: 0 });
  assert.match(s, /no findings/i);
});

test('serializeCodeReview: one line per finding with category/severity/confidence + anchor', () => {
  const s = serializeCodeReview({
    reviewed: REVIEWED,
    findings: [VALID_FINDING],
    truncated_count: 0,
  });
  assert.match(s, /1 finding/);
  assert.match(s, /bug\/high\/conf:high/);
  assert.match(s, /src\/foo\.ts:42/);
});

test('serializeCodeReview: surfaces the reviewed one-liner', () => {
  const s = serializeCodeReview({
    reviewed: REVIEWED,
    findings: [VALID_FINDING],
    truncated_count: 0,
  });
  assert.match(s, /reviewed: src\/foo\.ts/);
});

test('serializeCodeReview: surfaces the truncated overflow count', () => {
  const s = serializeCodeReview({
    reviewed: REVIEWED,
    findings: [VALID_FINDING],
    truncated_count: 4,
  });
  assert.match(s, /\+4 more, truncated/);
});
