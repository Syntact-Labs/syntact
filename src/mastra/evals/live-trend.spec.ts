/**
 * Specs for the committed live-trend history (task.71): row mapping from a RunReport, schema
 * round-trip, and the runId-idempotent append. Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  appendLiveTrendRow,
  buildLiveTrendRow,
  liveTrendRowSchema,
  loadLiveTrend,
  projectGateReason,
  projectModelTiers,
} from './live-trend.ts';
import { buildRunReport, type BuildRunReportMeta } from './run-report.ts';

// LEGACY 4-entry fixture (≤task.74 archives): includes the removed structuredOutput seam entry, which
// must keep parsing and projecting (task.75 backward compat). New reports emit the three chain tiers only.
const MODEL_TIERS_META: NonNullable<BuildRunReportMeta['modelTiers']> = [
  { tier: 'code', primary: 'openmodel/deepseek-v4-pro', fallbacks: ['google/gemini-2.5-flash'] },
  { tier: 'review', primary: 'google/gemini-2.5-flash', fallbacks: [] },
  { tier: 'analysis', primary: 'google/gemini-2.5-flash', fallbacks: [] },
  { tier: 'structuredOutput', primary: 'google/gemini-2.5-flash', fallbacks: [] },
];

const tmp = mkdtempSync(path.join(tmpdir(), 'live-trend-spec-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

/** A representative accepted live report (built through the real builder — no hand-rolled shapes). */
function sampleReport(runId = 'run-1') {
  return buildRunReport(
    {
      status: 'success',
      state: {
        terminalReason: 'completed',
        lastQaGate: 'PASS',
        qaCycleCount: 2,
        developIterCount: 1,
        currentStage: 'commit',
        prUrl: 'https://github.com/Gamaroff/syntact-dogfood/pull/42',
      },
    },
    {
      variant: 'live',
      kind: 'dogfood-task1',
      workItemRef: 'docs/tasks/task.1/task.1.md',
      frameworkSha: 'abc123',
      runId,
      startedAt: '2026-07-02T18:00:00.000Z',
      finishedAt: '2026-07-02T18:30:00.000Z',
      durationMs: 1_800_000,
      tokenUsage: 1_234_567,
    },
  );
}

describe('buildLiveTrendRow', () => {
  it('maps report fields into a schema-valid row', () => {
    const row = buildLiveTrendRow(sampleReport(), { findingsCount: 0 });
    assert.deepEqual(row, {
      timestamp: '2026-07-02T18:30:00.000Z',
      scenario: 'dogfood-task1',
      variant: 'live',
      runId: 'run-1',
      frameworkSha: 'abc123',
      accepted: true,
      terminalReason: 'completed',
      lastQaGate: 'PASS',
      qaCycleCount: 2,
      developIterCount: 1,
      lastCompleted: 'commit',
      durationMs: 1_800_000,
      tokenUsage: 1_234_567,
      findingsCount: 0,
      prUrl: 'https://github.com/Gamaroff/syntact-dogfood/pull/42',
      // task.73 — null when the sample report predates v4 (no stageSequence / tokenUsageDetail).
      stageCount: null,
      tokenCallsWithoutUsage: null,
      // task.74 — null when the sample report predates v5 (no volatile.modelTiers).
      modelTiers: null,
      // task.86 — null when the sample report carried no terminal gate reason.
      gateReason: null,
    });
    // Round-trip through the schema (what loadLiveTrend does per line).
    assert.deepEqual(liveTrendRowSchema.parse(JSON.parse(JSON.stringify(row))), row);
  });

  it('task.73 — populates stageCount + tokenCallsWithoutUsage from a v4 report', () => {
    const report = buildRunReport(
      {
        status: 'success',
        state: {
          terminalReason: 'completed',
          currentStage: 'commit',
          stageEvents: [
            { stage: 'resolve-task', at: '2026-07-02T18:00:01.000Z' },
            { stage: 'commit', at: '2026-07-02T18:30:00.000Z', tokensTotal: 1000 },
          ],
          tokenUsage: {
            inputTokens: 700,
            outputTokens: 300,
            totalTokens: 1000,
            calls: 4,
            callsWithoutUsage: 2,
          },
        },
      },
      {
        variant: 'live',
        kind: 'dogfood-task1',
        workItemRef: 'x',
        frameworkSha: 'sha',
        runId: 'r9',
      },
    );
    const row = buildLiveTrendRow(report, { findingsCount: 0 });
    assert.equal(row.stageCount, 2);
    assert.equal(row.tokenCallsWithoutUsage, 2);
    // A pre-v4 committed row (missing both fields) still validates (optional).
    assert.doesNotThrow(() =>
      liveTrendRowSchema.parse({
        ...row,
        stageCount: undefined,
        tokenCallsWithoutUsage: undefined,
      }),
    );
  });

  it('prefers an explicit timestamp and falls back finishedAt → startedAt', () => {
    const explicit = buildLiveTrendRow(sampleReport(), {
      findingsCount: 1,
      timestamp: '2026-07-03T00:00:00.000Z',
    });
    assert.equal(explicit.timestamp, '2026-07-03T00:00:00.000Z');
  });

  it('task.74 — projects volatile.modelTiers primaries into the row (fallbacks dropped)', () => {
    const report = buildRunReport(
      {
        status: 'success',
        state: { terminalReason: 'completed', currentStage: 'commit' },
      },
      {
        variant: 'live',
        kind: 'dogfood-task1',
        workItemRef: 'x',
        frameworkSha: 'sha',
        runId: 'r-models',
        modelTiers: MODEL_TIERS_META,
      },
    );
    const row = buildLiveTrendRow(report, { findingsCount: 0 });
    assert.deepEqual(row.modelTiers, {
      code: 'openmodel/deepseek-v4-pro',
      review: 'google/gemini-2.5-flash',
      analysis: 'google/gemini-2.5-flash',
      structuredOutput: 'google/gemini-2.5-flash',
    });
    // A pre-v5 committed row (missing the field) still validates (optional).
    assert.doesNotThrow(() => liveTrendRowSchema.parse({ ...row, modelTiers: undefined }));
  });
});

describe('projectModelTiers (task.74)', () => {
  it('returns null for absent modelTiers (pre-v5)', () => {
    assert.equal(projectModelTiers(null), null);
    assert.equal(projectModelTiers(undefined), null);
  });

  it('passes a legacy structuredOutput entry through when present (≤task.74 archives)', () => {
    assert.deepEqual(projectModelTiers(MODEL_TIERS_META), {
      code: 'openmodel/deepseek-v4-pro',
      review: 'google/gemini-2.5-flash',
      analysis: 'google/gemini-2.5-flash',
      structuredOutput: 'google/gemini-2.5-flash',
    });
  });

  it('projects a three-tier report without structuredOutput (task.75 — seam removed)', () => {
    const threeTier = MODEL_TIERS_META.filter((e) => e.tier !== 'structuredOutput');
    assert.deepEqual(projectModelTiers(threeTier), {
      code: 'openmodel/deepseek-v4-pro',
      review: 'google/gemini-2.5-flash',
      analysis: 'google/gemini-2.5-flash',
    });
  });

  it('returns null when a chain tier is missing (partial ⇒ unknown, not a half-row)', () => {
    const partial = MODEL_TIERS_META.filter((e) => e.tier !== 'code');
    assert.equal(projectModelTiers(partial), null);
  });
});

describe('projectGateReason (task.86)', () => {
  const GATE_REASON = {
    verdict: 'CONCERNS',
    issueCount: 1,
    topFindings: ['cosmetic nit'],
    severities: { low: 1 },
    cosmetic: true,
  };

  it('returns null for absent gateReason (pre-v6 / no gate)', () => {
    assert.equal(projectGateReason(null), null);
    assert.equal(projectGateReason(undefined), null);
  });

  it('projects the report gateReason 1:1', () => {
    assert.deepEqual(projectGateReason(GATE_REASON), GATE_REASON);
  });

  it('buildLiveTrendRow: null gateReason when the report carries none; populated when it does', () => {
    assert.equal(buildLiveTrendRow(sampleReport(), { findingsCount: 0 }).gateReason, null);
    const report = buildRunReport(
      {
        status: 'failed',
        state: { terminalReason: 'non-acceptance', terminalGateReason: GATE_REASON },
      },
      {
        variant: 'live',
        kind: 'dogfood-task1',
        workItemRef: 'x',
        frameworkSha: 'sha',
        runId: 'r-gr',
      },
    );
    const row = buildLiveTrendRow(report, { findingsCount: 1 });
    assert.deepEqual(row.gateReason, GATE_REASON);
    // A pre-v6 committed row (missing the field) still validates (optional).
    assert.doesNotThrow(() => liveTrendRowSchema.parse({ ...row, gateReason: undefined }));
  });
});

describe('appendLiveTrendRow / loadLiveTrend', () => {
  it('appends rows and reads them back; re-append of the same runId is a no-op', () => {
    const trendPath = path.join(tmp, 'live-trend.jsonl');
    const row1 = buildLiveTrendRow(sampleReport('run-1'), { findingsCount: 0 });
    const row2 = buildLiveTrendRow(sampleReport('run-2'), { findingsCount: 3 });

    assert.equal(appendLiveTrendRow(row1, trendPath), true);
    assert.equal(appendLiveTrendRow(row2, trendPath), true);
    assert.equal(appendLiveTrendRow(row1, trendPath), false, 'dedupe by runId');

    const rows = loadLiveTrend(trendPath);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], row1);
    assert.deepEqual(rows[1], row2);
    // One JSON object per line, newline-terminated (the JSONL contract).
    const raw = readFileSync(trendPath, 'utf8');
    assert.equal(raw.endsWith('\n'), true);
    assert.equal(raw.trim().split('\n').length, 2);
  });

  it('loadLiveTrend returns [] for a missing file and throws on a corrupt line', () => {
    assert.deepEqual(loadLiveTrend(path.join(tmp, 'nope.jsonl')), []);
    const badPath = path.join(tmp, 'bad.jsonl');
    const row = buildLiveTrendRow(sampleReport('run-x'), { findingsCount: 0 });
    assert.equal(appendLiveTrendRow(row, badPath), true);
    appendFileSync(badPath, 'not-json\n');
    assert.throws(() => loadLiveTrend(badPath));
  });
});
