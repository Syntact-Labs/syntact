import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NON_ACCEPT_TERMINAL_REASONS } from '../pipeline/agents/run-outcome.ts';
import {
  type BuildRunReportMeta,
  buildRunReport,
  parseRunReport,
  parseRunReportObject,
  RUN_REPORT_SCHEMA_VERSION,
  serializeRunReport,
} from './run-report.ts';

const META: BuildRunReportMeta = {
  variant: 'file',
  kind: 'happy',
  workItemRef: 'docs/tasks/task.900.fullspine-fixture/task.900.fullspine-fixture.md',
  frameworkSha: 'deadbeef',
};

/** A fully-populated success state mirroring what the fullspine happy scenario leaves on res.state. */
const HAPPY_STATE: Record<string, unknown> = {
  terminalReason: 'completed',
  pipelineMode: 'lite',
  currentStage: 'commit',
  reviewSkip: false,
  developHalted: false,
  qaHalted: false,
  lastQaGate: 'PASS',
  developIterCount: 1,
  qaCycleCount: 0,
  startedAt: '2026-07-01T00:00:00.000Z',
  lastCommitHash: 'abc1234',
  prUrl: '',
  baseBranch: 'develop',
};

describe('buildRunReport — meta + stable/volatile split', () => {
  it('populates meta from the caller and pins the schema version', () => {
    const report = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    assert.equal(report.meta.schema, RUN_REPORT_SCHEMA_VERSION);
    assert.equal(report.meta.variant, 'file');
    assert.equal(report.meta.kind, 'happy');
    assert.equal(report.meta.workItemRef, META.workItemRef);
    assert.equal(report.meta.frameworkSha, 'deadbeef');
  });

  it('maps stable fields off state (incl. lastCompleted ← currentStage)', () => {
    const { stable } = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    assert.equal(stable.status, 'success');
    assert.equal(stable.terminalReason, 'completed');
    assert.equal(stable.accepted, true);
    assert.equal(stable.exitCode, 0);
    assert.equal(stable.pipelineMode, 'lite');
    assert.equal(stable.reviewSkip, false);
    assert.equal(stable.developHalted, false);
    assert.equal(stable.qaHalted, false);
    assert.equal(stable.lastQaGate, 'PASS');
    assert.equal(stable.developIterCount, 1);
    assert.equal(stable.qaCycleCount, 0);
    assert.equal(stable.lastCompleted, 'commit');
    // task.70 — no epicBranch in this (task-shaped) state ⇒ prBaseBranch falls back to baseBranch.
    assert.equal(stable.prBaseBranch, 'develop');
  });

  it('sources prBaseBranch from epicBranch (story) in preference to baseBranch', () => {
    const { stable } = buildRunReport(
      {
        status: 'success',
        state: {
          ...HAPPY_STATE,
          epicBranch: 'feature/epic.1.task-management',
          baseBranch: 'develop',
        },
      },
      META,
    );
    assert.equal(stable.prBaseBranch, 'feature/epic.1.task-management');
  });

  it('records volatile fields but they carry no structural meaning', () => {
    const { volatile } = buildRunReport(
      { status: 'success', state: HAPPY_STATE },
      { ...META, runId: 'run-1', finishedAt: '2026-07-01T00:00:05.000Z', durationMs: 5000 },
    );
    assert.equal(volatile.runId, 'run-1');
    assert.equal(volatile.startedAt, '2026-07-01T00:00:00.000Z'); // falls back to state.startedAt
    assert.equal(volatile.finishedAt, '2026-07-01T00:00:05.000Z');
    assert.equal(volatile.durationMs, 5000);
    assert.equal(volatile.tokenUsage, null); // variant 'file' ⇒ always null
    assert.equal(volatile.lastCommitHash, 'abc1234');
    assert.equal(volatile.prUrl, '');
  });

  it('reads missing/undefined state fields defensively as null (reviewSkip may be absent)', () => {
    const report = buildRunReport({ status: 'failed', state: { terminalReason: 'halt' } }, META);
    assert.equal(report.stable.reviewSkip, null);
    assert.equal(report.stable.pipelineMode, null);
    assert.equal(report.stable.developHalted, null);
    assert.equal(report.stable.lastQaGate, null);
    assert.equal(report.stable.developIterCount, null);
    assert.equal(report.stable.lastCompleted, null);
    // task.70 — neither epicBranch nor baseBranch present ⇒ null.
    assert.equal(report.stable.prBaseBranch, null);
    assert.equal(report.volatile.startedAt, null);
    assert.equal(report.volatile.lastCommitHash, null);
  });

  it('handles an entirely absent state without throwing', () => {
    const report = buildRunReport({ status: 'success' }, META);
    assert.equal(report.stable.terminalReason, null);
    // success + no terminalReason ⇒ not in the non-accept set ⇒ accepted
    assert.equal(report.stable.accepted, true);
    assert.equal(report.stable.exitCode, 0);
  });
});

describe('buildRunReport — classifyRunOutcome wiring', () => {
  it('a success with no non-accept terminalReason is accepted (exit 0)', () => {
    const { stable } = buildRunReport(
      { status: 'success', state: { terminalReason: 'completed' } },
      META,
    );
    assert.equal(stable.accepted, true);
    assert.equal(stable.exitCode, 0);
  });

  for (const reason of NON_ACCEPT_TERMINAL_REASONS) {
    it(`a success bailed with terminalReason='${reason}' is NOT accepted (exit 1)`, () => {
      const { stable } = buildRunReport(
        { status: 'success', state: { terminalReason: reason } },
        META,
      );
      assert.equal(stable.accepted, false, `${reason} should not be accepted`);
      assert.equal(stable.exitCode, 1);
      assert.equal(stable.terminalReason, reason);
    });
  }

  it('a non-success Mastra status is NOT accepted (exit 1)', () => {
    const { stable } = buildRunReport({ status: 'failed', state: {} }, META);
    assert.equal(stable.accepted, false);
    assert.equal(stable.exitCode, 1);
  });
});

describe('task.73 — stage telemetry (v4)', () => {
  const STAGE_EVENTS = [
    { stage: 'resolve-task', at: '2026-07-01T00:00:00.000Z' },
    {
      stage: 'develop-loop-body',
      at: '2026-07-01T00:00:05.000Z',
      tokensTotal: 1200,
      detail: 'iter=1',
    },
    { stage: 'commit', at: '2026-07-01T00:00:09.000Z', tokensTotal: 1500 },
  ];

  it('derives stable.stageSequence (ordered labels) from state.stageEvents', () => {
    const { stable } = buildRunReport(
      { status: 'success', state: { terminalReason: 'completed', stageEvents: STAGE_EVENTS } },
      META,
    );
    assert.deepEqual(stable.stageSequence, ['resolve-task', 'develop-loop-body', 'commit']);
  });

  it('records the full event log + full RunTokenUsage in volatile', () => {
    const tokenUsage = {
      inputTokens: 1000,
      outputTokens: 500,
      totalTokens: 1500,
      calls: 3,
      callsWithoutUsage: 1,
    };
    const { volatile } = buildRunReport(
      { status: 'success', state: { stageEvents: STAGE_EVENTS, tokenUsage } },
      META,
    );
    assert.deepEqual(volatile.stageEvents, STAGE_EVENTS);
    assert.deepEqual(volatile.tokenUsageDetail, tokenUsage);
  });

  it('null stage fields when the run recorded no events / no token detail', () => {
    const report = buildRunReport(
      { status: 'success', state: { terminalReason: 'completed' } },
      META,
    );
    assert.equal(report.stable.stageSequence, null);
    assert.equal(report.volatile.stageEvents, null);
    assert.equal(report.volatile.tokenUsageDetail, null);
  });

  it('round-trips a v4 report with stage telemetry', () => {
    const report = buildRunReport(
      { status: 'success', state: { stageEvents: STAGE_EVENTS } },
      META,
    );
    assert.deepEqual(parseRunReport(serializeRunReport(report)), report);
  });
});

describe('task.74 — model attribution (v5)', () => {
  // LEGACY 4-entry shape (≤task.74 archives, incl. the removed structuredOutput seam) — must keep
  // parsing forever (task.75 backward compat). New reports carry the three chain tiers only.
  const MODEL_TIERS = [
    {
      tier: 'code' as const,
      primary: 'google/gemini-2.5-pro',
      fallbacks: ['google/gemini-2.5-flash'],
    },
    {
      tier: 'review' as const,
      primary: 'google/gemini-2.5-flash',
      fallbacks: ['google/gemini-2.5-pro'],
    },
    { tier: 'analysis' as const, primary: 'google/gemini-2.5-flash', fallbacks: [] },
    { tier: 'structuredOutput' as const, primary: 'google/gemini-2.5-flash', fallbacks: [] },
  ];
  const MODEL_TIERS_V75 = MODEL_TIERS.slice(0, 3);

  it('round-trips a task.75+ report carrying the three chain tiers only', () => {
    const report = buildRunReport(
      { status: 'success', state: HAPPY_STATE },
      { ...META, modelTiers: MODEL_TIERS_V75 },
    );
    assert.deepEqual(parseRunReport(serializeRunReport(report)), report);
    assert.deepEqual(report.volatile.modelTiers, MODEL_TIERS_V75);
  });

  it('threads runner-supplied modelTiers into volatile (id strings only)', () => {
    const { volatile } = buildRunReport(
      { status: 'success', state: HAPPY_STATE },
      { ...META, modelTiers: MODEL_TIERS },
    );
    assert.deepEqual(volatile.modelTiers, MODEL_TIERS);
  });

  it('modelTiers is null when the runner does not supply it (file variant)', () => {
    const { volatile } = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    assert.equal(volatile.modelTiers, null);
  });

  it('round-trips a v5 report carrying modelTiers', () => {
    const report = buildRunReport(
      { status: 'success', state: HAPPY_STATE },
      { ...META, modelTiers: MODEL_TIERS },
    );
    assert.deepEqual(parseRunReport(serializeRunReport(report)), report);
  });

  it('parses a pre-v5 archive object (no volatile.modelTiers field present)', () => {
    const report = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    const obj = JSON.parse(serializeRunReport(report)) as {
      meta: { schema: number };
      volatile: Record<string, unknown>;
    };
    // Simulate a pre-v5 archive: strip the field entirely and pin the old schema number.
    delete obj.volatile.modelTiers;
    obj.meta.schema = 4;
    const parsed = parseRunReportObject(obj);
    assert.equal(parsed.volatile.modelTiers ?? null, null);
  });
});

describe('buildRunReport — task.86 volatile.gateReason', () => {
  const GATE_REASON = {
    verdict: 'CONCERNS',
    issueCount: 2,
    topFindings: ['missing test for edge case', 'consider renaming foo'],
    severities: { low: 1, medium: 1 },
    cosmetic: false,
  };

  it('reads state.terminalGateReason into volatile.gateReason', () => {
    const { volatile } = buildRunReport(
      { status: 'failed', state: { ...HAPPY_STATE, terminalGateReason: GATE_REASON } },
      META,
    );
    assert.deepEqual(volatile.gateReason, GATE_REASON);
  });

  it('gateReason is null when the state carries none (pre-gate halt / clean run)', () => {
    const { volatile } = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    assert.equal(volatile.gateReason, null);
  });

  it('gateReason is null when state.terminalGateReason is explicitly null', () => {
    const { volatile } = buildRunReport(
      { status: 'failed', state: { ...HAPPY_STATE, terminalGateReason: null } },
      META,
    );
    assert.equal(volatile.gateReason, null);
  });

  it('round-trips a v6 report carrying gateReason', () => {
    const report = buildRunReport(
      { status: 'failed', state: { ...HAPPY_STATE, terminalGateReason: GATE_REASON } },
      META,
    );
    assert.equal(report.meta.schema, RUN_REPORT_SCHEMA_VERSION);
    assert.deepEqual(parseRunReport(serializeRunReport(report)), report);
  });

  it('parses a pre-v6 archive object (no volatile.gateReason field present) → null', () => {
    const report = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    const obj = JSON.parse(serializeRunReport(report)) as {
      meta: { schema: number };
      volatile: Record<string, unknown>;
    };
    // Simulate a pre-v6 archive: strip the field entirely and pin the old schema number.
    delete obj.volatile.gateReason;
    obj.meta.schema = 5;
    const parsed = parseRunReportObject(obj);
    assert.equal(parsed.volatile.gateReason ?? null, null);
  });
});

describe('serialize / parse round-trip', () => {
  it('serializeRunReport → parseRunReport preserves the report', () => {
    const report = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    const json = serializeRunReport(report);
    assert.ok(json.endsWith('\n'), 'serialized report should end with a newline');
    assert.deepEqual(parseRunReport(json), report);
  });

  it('parseRunReport rejects a structurally invalid report', () => {
    assert.throws(() => parseRunReport('{"meta":{},"stable":{},"volatile":{}}'));
  });

  it('parseRunReportObject validates an already-decoded object (no re-parse) equivalently', () => {
    const report = buildRunReport({ status: 'success', state: HAPPY_STATE }, META);
    const obj = JSON.parse(serializeRunReport(report));
    assert.deepEqual(parseRunReportObject(obj), report);
    assert.throws(() => parseRunReportObject({ meta: {}, stable: {}, volatile: {} }));
  });
});
