import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { developStoryStateSchema } from '../../pipelines/develop-story/state.ts';
// Strip-types-safe imports only: pipeline-state.ts (zod), state.ts (zod + qa-gate-output zod).
// [Source: project memory — test-runner-strip-types-constraints]
import { pipelineStateSchema } from './pipeline-state.ts';

const BASE_STATE = {
  repoUrl: 'https://github.com/org/repo.git',
  repoHost: 'github' as const,
  repoOwner: 'org',
  repoName: 'repo',
  credentialsRef: 'env:GITHUB_TOKEN',
};

describe('pipelineStateSchema — base work-item-agnostic state (Story 14.1)', () => {
  test('applies the work-item-agnostic defaults', () => {
    const parsed = pipelineStateSchema.parse(BASE_STATE);
    assert.equal(parsed.provisioned, false);
    assert.equal(parsed.pipelineMode, 'standard');
    assert.equal(parsed.developIterCount, 0);
    assert.equal(parsed.qaCycleCount, 0);
    assert.deepEqual(parsed.approvalGates, []);
    assert.deepEqual(parsed.approvalLog, []);
    assert.equal(parsed.baseBranch, 'develop');
    // task.50 — run-level code-review gate defaults to blocking; prior qa-fix file list starts empty.
    assert.equal(parsed.codeReviewBlocking, true);
    assert.deepEqual(parsed.priorQaFixFilesModified, []);
  });

  test('round-trips an explicit codeReviewBlocking:false and a prior qa-fix file list (task.50)', () => {
    const parsed = pipelineStateSchema.parse({
      ...BASE_STATE,
      codeReviewBlocking: false,
      priorQaFixFilesModified: ['src/a.ts', 'src/b.ts'],
    });
    assert.equal(parsed.codeReviewBlocking, false);
    assert.deepEqual(parsed.priorQaFixFilesModified, ['src/a.ts', 'src/b.ts']);
  });

  test('round-trips representative base fields across the subsystems', () => {
    const parsed = pipelineStateSchema.parse({
      ...BASE_STATE,
      workingDir: '/clone/abc',
      sandboxId: 'sbx-1',
      terminalReason: 'halt',
      currentStage: 'develop',
      developIterCount: 3,
      lastCommitHash: null,
      qaCycleCount: 2,
      lastQaGate: 'CONCERNS',
      prUrl: 'https://github.com/org/repo/pull/7',
      recommendedStage: 4,
      resumeChoice: 'from-halt',
      startedAt: '2026-06-14T00:00:00Z',
      tracker: 'github',
      trackerIssue: '165',
      approvalGates: ['on-halt'],
      suspendedFor: 'approval',
      pendingApproval: { gate: 'on-halt', payload: { x: 1 }, requestedAt: '2026-06-14T00:00:00Z' },
      approvalLog: [
        { gate: 'on-halt', decision: 'approved', at: '2026-06-14T00:00:00Z', by: 'op' },
      ],
    });
    assert.equal(parsed.terminalReason, 'halt');
    assert.equal(parsed.developIterCount, 3);
    assert.equal(parsed.lastCommitHash, null);
    assert.equal(parsed.qaCycleCount, 2);
    assert.equal(parsed.prUrl, 'https://github.com/org/repo/pull/7');
    assert.equal(parsed.tracker, 'github');
    assert.deepEqual(parsed.approvalGates, ['on-halt']);
    assert.equal(parsed.pendingApproval?.gate, 'on-halt');
    assert.equal(parsed.approvalLog[0]?.by, 'op');
  });

  test('rejects an invalid base enum value', () => {
    const r = pipelineStateSchema.safeParse({ ...BASE_STATE, repoHost: 'gitlab' });
    assert.equal(r.success, false);
  });
});

describe('developStoryStateSchema — additive superset of the base (CR2 / IV2)', () => {
  test('a base-only payload parses against the composed schema (no field rejected)', () => {
    assert.doesNotThrow(() => developStoryStateSchema.parse(BASE_STATE));
    const parsed = developStoryStateSchema.parse(BASE_STATE);
    // base defaults survive through the extend
    assert.equal(parsed.provisioned, false);
    assert.equal(parsed.pipelineMode, 'standard');
    assert.deepEqual(parsed.approvalGates, []);
    // extension defaults present
    assert.equal(parsed.hasSuccessCriteriaTable, false);
    assert.equal(parsed.acCount, 0);
  });

  test('a pre-reshape base+story snapshot deserializes cleanly (resume superset)', () => {
    const snapshot = {
      ...BASE_STATE,
      // base-owned fields
      provisioned: true,
      currentStage: 'qa',
      developIterCount: 2,
      qaCycleCount: 1,
      approvalGates: ['qa-clarifications' as const],
      approvalLog: [
        { gate: 'qa-clarifications', decision: 'answered', at: '2026-06-14T00:00:00Z' },
      ],
      startedAt: '2026-06-14T00:00:00Z',
      // story-owned fields
      resolvedStoryFile: '/clone/story.14.1.md',
      epicId: '14',
      storyId: '1',
      epicBranch: 'feature/epic.14.pipeline-framework-extraction',
      storyBranch: 'feature/story.14.1.extract-pipeline-state',
      acCount: 3,
      hasSuccessCriteriaTable: true,
      reviewClarificationAnswers: [{ question: 'q', answer: 'a' }],
      qaResumePoint: 'qa-fix' as const,
    };
    const parsed = developStoryStateSchema.parse(snapshot);
    assert.equal(parsed.epicId, '14');
    assert.equal(parsed.storyId, '1');
    assert.equal(parsed.acCount, 3);
    assert.equal(parsed.hasSuccessCriteriaTable, true);
    assert.equal(parsed.qaResumePoint, 'qa-fix');
    assert.equal(parsed.developIterCount, 2);
    assert.equal(parsed.approvalGates[0], 'qa-clarifications');
  });

  test('developStoryStateSchema.shape.approvalGates resolves through .extend() (enum-parity canary)', () => {
    // The approval-gates parity spec depends on this access surviving the extract+extend.
    assert.ok(developStoryStateSchema.shape.approvalGates);
  });
});

describe('pipelineStateSchema — task.98 early-accept + decision ledger fields', () => {
  test('qaEarlyAccept defaults to true (run-level early-accept on)', () => {
    const parsed = pipelineStateSchema.parse(BASE_STATE);
    assert.equal(parsed.qaEarlyAccept, true);
  });

  test('qaDecisionLedger is optional — an older snapshot without it parses unchanged (resume-compatible)', () => {
    const parsed = pipelineStateSchema.parse(BASE_STATE);
    assert.equal(parsed.qaDecisionLedger, undefined);
  });

  test('qaDecisionLedger round-trips a populated ledger (resume survival)', () => {
    const ledger = [
      {
        cycle: 1,
        gate: 'PASS',
        issues: [
          {
            id: 'TEST-1',
            severity: 'low',
            finding: 'weak coverage',
            suggested_action: 'add a test',
          },
        ],
        fixDisposition: 'qa-fix modified src/App.test.tsx',
      },
      {
        cycle: 2,
        gate: 'CONCERNS',
        issues: [],
        fixDisposition: 'no qa-fix (task.83 format re-eval)',
      },
    ];
    const parsed = pipelineStateSchema.parse({ ...BASE_STATE, qaDecisionLedger: ledger });
    assert.deepEqual(parsed.qaDecisionLedger, ledger);
  });

  test('qaDecisionLedger rejects an entry with more than 8 issues (bound enforced at the schema)', () => {
    const tooMany = {
      cycle: 1,
      gate: 'CONCERNS',
      issues: Array.from({ length: 9 }, (_, i) => ({
        id: `I-${i}`,
        severity: 'low',
        finding: 'f',
        suggested_action: 'a',
      })),
      fixDisposition: 'x',
    };
    assert.throws(() => pipelineStateSchema.parse({ ...BASE_STATE, qaDecisionLedger: [tooMany] }));
  });
});
