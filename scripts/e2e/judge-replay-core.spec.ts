/**
 * Unit tests for the pure judge-replay determinism core (task.87 Phase 1). Runs under
 * `node --experimental-strip-types --test` via the `scripts/**\/*.spec.ts` glob — no `@mastra/core`,
 * no live model.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyGate,
  summarizeReplays,
  isAcceptingObservation,
  buildTrendRow,
  formatSummaryLine,
  type ReplayGate,
  type ReplayObservation,
} from './judge-replay-core.ts';

// Minimal gate factory — only the fields classifyGate / isNonActionableConcerns read.
function gate(
  verdict: 'PASS' | 'CONCERNS' | 'FAIL' | 'WAIVED',
  issues: Array<{
    severity: 'low' | 'medium' | 'high';
    suggested_owner?: 'dev' | 'sm' | 'po';
    suggested_action?: string;
  }> = [],
  qualityScore = 90,
): ReplayGate {
  return {
    gate: verdict,
    quality_score: qualityScore,
    top_issues: issues.map((i, n) => ({
      id: `X-${n}`,
      severity: i.severity,
      finding: 'finding',
      suggested_action: i.suggested_action ?? 'consider documenting',
      suggested_owner: i.suggested_owner ?? 'sm',
    })),
  } as ReplayGate;
}

describe('classifyGate', () => {
  it('flags a clean PASS as non-cosmetic, accepting', () => {
    const obs = classifyGate(gate('PASS'), 1);
    assert.equal(obs.verdict, 'PASS');
    assert.equal(obs.cosmetic, false);
    assert.equal(obs.issueCount, 0);
    assert.equal(isAcceptingObservation(obs), true);
  });

  it('flags an empty CONCERNS as cosmetic (isNonActionableConcerns [].every semantics)', () => {
    const obs = classifyGate(gate('CONCERNS'), 1);
    assert.equal(obs.cosmetic, true);
    assert.equal(isAcceptingObservation(obs), false);
  });

  it('flags a low/non-dev/advisory CONCERNS as cosmetic', () => {
    const obs = classifyGate(
      gate('CONCERNS', [
        { severity: 'low', suggested_owner: 'sm', suggested_action: 'consider clarifying' },
      ]),
      1,
    );
    assert.equal(obs.cosmetic, true);
  });

  it('flags a dev-owned code-edit CONCERNS as substantive (not cosmetic)', () => {
    const obs = classifyGate(
      gate('CONCERNS', [
        { severity: 'low', suggested_owner: 'dev', suggested_action: 'add a null check' },
      ]),
      1,
    );
    assert.equal(obs.cosmetic, false);
  });

  it('flags a medium-severity CONCERNS as substantive', () => {
    const obs = classifyGate(gate('CONCERNS', [{ severity: 'medium' }]), 1);
    assert.equal(obs.cosmetic, false);
  });

  it('rolls up severities', () => {
    const obs = classifyGate(
      gate('FAIL', [{ severity: 'high' }, { severity: 'low' }, { severity: 'low' }]),
      1,
    );
    assert.deepEqual(obs.severities, { high: 1, low: 2 });
  });
});

describe('summarizeReplays', () => {
  it('reports zero flip-rate for a perfectly stable PASS run', () => {
    const obs = [1, 2, 3, 4, 5].map((r) => classifyGate(gate('PASS'), r));
    const s = summarizeReplays(obs);
    assert.equal(s.flipRate, 0);
    assert.equal(s.modeVerdict, 'PASS');
    assert.equal(s.distinctVerdicts, 1);
    assert.equal(s.passConcernsFlip, false);
    assert.equal(s.allNonAccepting, false);
  });

  it('detects a PASS↔CONCERNS flip and its rate', () => {
    const obs: ReplayObservation[] = [
      classifyGate(gate('PASS'), 1),
      classifyGate(gate('PASS'), 2),
      classifyGate(gate('PASS'), 3),
      classifyGate(gate('CONCERNS'), 4), // cosmetic empty CONCERNS
      classifyGate(gate('CONCERNS', [{ severity: 'low', suggested_owner: 'sm' }]), 5),
    ];
    const s = summarizeReplays(obs);
    assert.equal(s.modeVerdict, 'PASS');
    assert.equal(s.flips, 2);
    assert.equal(s.flipRate, 0.4);
    assert.equal(s.passConcernsFlip, true);
    assert.equal(s.cosmeticConcerns, 2);
    assert.equal(s.substantiveConcerns, 0);
  });

  it('marks a substantive run all-non-accepting (non-suppression invariant holds)', () => {
    const obs = [1, 2, 3, 4, 5].map((r) =>
      classifyGate(
        gate('CONCERNS', [
          { severity: 'medium', suggested_owner: 'dev', suggested_action: 'fix the race' },
        ]),
        r,
      ),
    );
    const s = summarizeReplays(obs);
    assert.equal(s.substantiveConcerns, 5);
    assert.equal(s.cosmeticConcerns, 0);
    assert.equal(s.allNonAccepting, true);
    assert.equal(s.acceptingReps, 0);
  });

  it('breaks a mode tie deterministically by canonical verdict order (PASS before CONCERNS)', () => {
    const obs = [classifyGate(gate('PASS'), 1), classifyGate(gate('CONCERNS'), 2)];
    const s = summarizeReplays(obs);
    assert.equal(s.modeVerdict, 'PASS'); // tie → PASS wins (earlier in VERDICTS)
    assert.equal(s.flips, 1);
  });

  it('throws on an empty observation set', () => {
    assert.throws(() => summarizeReplays([]), /no observations/);
  });
});

describe('buildTrendRow / formatSummaryLine', () => {
  it('builds a deterministic trend row from a summary (timestamp passed in)', () => {
    const obs = [1, 2, 3, 4, 5].map((r) => classifyGate(gate('PASS'), r));
    const s = summarizeReplays(obs);
    const row = buildTrendRow({
      timestamp: '2026-07-08T00:00:00.000Z',
      fixture: 'task-cosmetic',
      label: 'after',
      temperature: 0,
      model: 'deepseek/deepseek-v4-pro',
      summary: s,
    });
    assert.equal(row.timestamp, '2026-07-08T00:00:00.000Z');
    assert.equal(row.label, 'after');
    assert.equal(row.temperature, 0);
    assert.equal(row.flipRate, 0);
    assert.equal(row.verdictCounts.PASS, 5);
  });

  it('formats a readable one-line summary', () => {
    const obs = [classifyGate(gate('PASS'), 1), classifyGate(gate('CONCERNS'), 2)];
    const line = formatSummaryLine('task-cosmetic', 'before', summarizeReplays(obs));
    assert.match(line, /\[before\] task-cosmetic/);
    assert.match(line, /flipRate=0\.50/);
    assert.match(line, /PASS×1/);
  });
});
