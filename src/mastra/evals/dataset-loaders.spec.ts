import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadGateDataset,
  loadReviewDataset,
  normaliseVerdict,
  parseGateFile,
  parseReviewFile,
} from './dataset-loaders.ts';

// Fixture mirrors the real serializeGateYaml format (see task.1.gate.1.*.yml).
const GATE_PASS = `schema: 1
story: "task.1.answer-relevancy-scorer"
gate: PASS
status_reason: "Additive wiring — all criteria met."
reviewer: "qa-task"
updated: "2026-06-04T08:30:00Z"

waiver: { active: false }

top_issues: []

nfr_validation:
  type_safety: { status: PASS, notes: "tsc clean" }
`;

const GATE_CONCERNS = `schema: 1
story: "task.7.example"
gate: CONCERNS
status_reason: "One medium issue."
top_issues:
  - id: DOC-1
    severity: medium
    finding: "Stale line reference"
    suggested_action: "Update"
    suggested_owner: dev
nfr_validation:
  security: { status: PASS, notes: "ok" }
`;

const GATE_WAIVED = `schema: 1
story: "task.x"
gate: WAIVED
top_issues:
  - id: SEC-1
    severity: high
    finding: "x"
waiver: { active: true, reason: "accepted risk", approved_by: "po" }
`;

describe('parseGateFile', () => {
  it('parses a PASS gate with no issues', () => {
    const r = parseGateFile(GATE_PASS, 'task.1.gate.1.x.yml');
    assert.equal(r?.expected.decision, 'PASS');
    assert.equal(r?.expected.maxSeverity, null);
    assert.equal(r?.id, 'task.1.answer-relevancy-scorer');
  });
  it('extracts the max severity from top_issues', () => {
    const r = parseGateFile(GATE_CONCERNS);
    assert.equal(r?.expected.decision, 'CONCERNS');
    assert.equal(r?.expected.maxSeverity, 'medium');
    assert.match(r?.context ?? '', /Stale line reference/);
  });
  it('reads WAIVED gates (the eval excludes them downstream, the loader still records them)', () => {
    const r = parseGateFile(GATE_WAIVED);
    assert.equal(r?.expected.decision, 'WAIVED');
    assert.equal(r?.expected.maxSeverity, 'high');
  });
  it('returns null for content with no gate decision', () => {
    assert.equal(parseGateFile('schema: 1\nstory: "x"\n'), null);
  });
});

describe('normaliseVerdict', () => {
  it('maps recommendation phrasings to canonical verdicts', () => {
    assert.equal(normaliseVerdict('✅ READY TO IMPLEMENT'), 'GO');
    assert.equal(normaliseVerdict('⚠️ NEEDS REVISION'), 'NO-GO (Revision)');
    assert.equal(normaliseVerdict('REQUIRES REWORK'), 'NO-GO (Rework)');
    assert.equal(normaliseVerdict('something else'), null);
  });
});

const REVIEW = `---
type: review
task-ref: task.9.scorers-evals-production-agents.md
---

# Task Review Report

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Recommendation:** READY TO IMPLEMENT (after applying fixes)

## Executive Summary

Task 9 is a well-structured, observer-only task.
`;

describe('parseReviewFile', () => {
  it('parses verdict + counts + ref', () => {
    const r = parseReviewFile(REVIEW, 'task.9.review.1.x.md');
    assert.equal(r?.expected.verdict, 'GO');
    assert.equal(r?.expected.criticalCount, 0);
    assert.equal(r?.expected.importantCount, 4);
    assert.equal(r?.id, 'task.9.scorers-evals-production-agents.md');
    assert.match(r?.context ?? '', /observer-only/);
  });
  it('returns null when no recommendation/verdict is present', () => {
    assert.equal(parseReviewFile('# Notes\n\nNo verdict here.'), null);
  });
});

// Smoke tests against the live docs tree (npm test runs with cwd = repo root). These assert the
// loaders find the real historical corpus and that every label is well-formed.
describe('loaders against the real corpus', () => {
  it('loads gate records with valid decisions', () => {
    const ds = loadGateDataset(['docs']);
    assert.ok(ds.length >= 50, `expected ≥50 gate records, got ${ds.length}`);
    for (const r of ds) {
      assert.ok(['PASS', 'CONCERNS', 'FAIL', 'WAIVED'].includes(r.expected.decision));
    }
  });
  it('loads review records with valid verdicts', () => {
    const ds = loadReviewDataset(['docs']);
    assert.ok(ds.length >= 50, `expected ≥50 review records, got ${ds.length}`);
    for (const r of ds) {
      assert.ok(['GO', 'NO-GO (Revision)', 'NO-GO (Rework)'].includes(r.expected.verdict));
    }
  });
});
