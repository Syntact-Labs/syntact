/**
 * Specs for the cycle's pure core (task.71): CLI contract, archive naming determinism, and the
 * exit-code fold. Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  archivePathFor,
  buildArchiveFilename,
  CYCLE_EXIT,
  kindsToRun,
  mapCycleExits,
  parseCycleArgs,
} from './dogfood-cycle-core.ts';

const argv = (...rest: string[]) => ['node', 'dogfood-cycle.ts', ...rest];

describe('parseCycleArgs', () => {
  it('defaults: task kind, live mode, reset+analytics on, no gates, teardown on', () => {
    assert.deepEqual(parseCycleArgs(argv()), {
      kind: 'task',
      file: null,
      skipReset: false,
      noAnalytics: false,
      dryRun: false,
      maxTokens: null,
      maxDurationMs: null,
      gates: null,
      keepBranches: false,
    });
  });

  it('parses every documented flag in both --k v and --k=v forms', () => {
    const parsed = parseCycleArgs(
      argv(
        '--kind',
        'story',
        '--file=1.2',
        '--skip-reset',
        '--no-analytics',
        '--dry-run',
        '--max-tokens=2000000',
        '--max-duration-ms',
        '1800000',
        '--gates=pre-finalise',
        '--keep-branches',
      ),
    );
    assert.deepEqual(parsed, {
      kind: 'story',
      file: '1.2',
      skipReset: true,
      noAnalytics: true,
      dryRun: true,
      maxTokens: 2_000_000,
      maxDurationMs: 1_800_000,
      gates: 'pre-finalise',
      keepBranches: true,
    });
  });

  it('task.82 — parses --gates (both forms) and --keep-branches; defaults leave them off', () => {
    assert.equal(parseCycleArgs(argv('--gates', 'pre-finalise')).gates, 'pre-finalise');
    assert.equal(
      parseCycleArgs(argv('--gates=pre-finalise,on-halt')).gates,
      'pre-finalise,on-halt',
    );
    assert.equal(parseCycleArgs(argv('--keep-branches')).keepBranches, true);
    assert.equal(parseCycleArgs(argv()).gates, null);
    assert.equal(parseCycleArgs(argv()).keepBranches, false);
  });

  it('task.82 — --gates requires a value', () => {
    assert.throws(() => parseCycleArgs(argv('--gates')), /--gates requires a value/);
  });

  it('rejects bad kinds, unknown flags, non-positive budgets, and --file with --kind all', () => {
    assert.throws(() => parseCycleArgs(argv('--kind', 'both')), /--kind must be/);
    assert.throws(() => parseCycleArgs(argv('--frobnicate')), /Unknown flag/);
    assert.throws(() => parseCycleArgs(argv('--max-tokens', '-5')), /positive number/);
    assert.throws(() => parseCycleArgs(argv('--max-tokens', 'lots')), /positive number/);
    assert.throws(
      () => parseCycleArgs(argv('--kind', 'all', '--file', '1.2')),
      /cannot be combined/,
    );
  });
});

describe('kindsToRun', () => {
  it('expands "all" to task-then-story (run order matters — proven path first)', () => {
    assert.deepEqual(kindsToRun('all'), ['task', 'story']);
    assert.deepEqual(kindsToRun('task'), ['task']);
    assert.deepEqual(kindsToRun('story'), ['story']);
  });
});

describe('buildArchiveFilename / archivePathFor', () => {
  it('is deterministic and filesystem-safe (colons replaced)', () => {
    assert.equal(
      buildArchiveFilename('2026-07-02T18:30:00.000Z', 'run-abc123'),
      '2026-07-02T18-30-00.000Z.run-abc123.report.json',
    );
  });

  it('falls back on missing timestamp/runId instead of throwing', () => {
    assert.equal(buildArchiveFilename(null, null), 'unknown-time.unknown-run.report.json');
    assert.equal(buildArchiveFilename('', ''), 'unknown-time.unknown-run.report.json');
  });

  it('nests under the scenario dir in the archive root', () => {
    assert.equal(
      archivePathFor('dogfood-task1', '2026-07-02T18:30:00.000Z', 'r1'),
      '.e2e/archive/live/dogfood-task1/2026-07-02T18-30-00.000Z.r1.report.json',
    );
  });
});

describe('mapCycleExits — the documented exit contract fold', () => {
  it('worst outcome wins (precondition > usage > regression > suspended > ok)', () => {
    assert.equal(mapCycleExits([CYCLE_EXIT.ok, CYCLE_EXIT.ok]), 0);
    assert.equal(mapCycleExits([CYCLE_EXIT.ok, CYCLE_EXIT.regression]), 1);
    assert.equal(mapCycleExits([CYCLE_EXIT.regression, CYCLE_EXIT.precondition]), 3);
    assert.equal(mapCycleExits([]), 0);
  });

  it('task.82 — suspended (4) ranks ABOVE ok but BELOW regression (not a failure)', () => {
    // suspended alone / over ok ⇒ suspended surfaces.
    assert.equal(mapCycleExits([CYCLE_EXIT.suspended]), CYCLE_EXIT.suspended);
    assert.equal(mapCycleExits([CYCLE_EXIT.ok, CYCLE_EXIT.suspended]), CYCLE_EXIT.suspended);
    // A real regression / precondition failure must NOT be masked by a sibling suspended run.
    assert.equal(
      mapCycleExits([CYCLE_EXIT.suspended, CYCLE_EXIT.regression]),
      CYCLE_EXIT.regression,
    );
    assert.equal(
      mapCycleExits([CYCLE_EXIT.suspended, CYCLE_EXIT.precondition]),
      CYCLE_EXIT.precondition,
    );
  });

  it('task.96 — inconclusive (5) is a distinct exit code, ranks ABOVE ok but BELOW regression', () => {
    // Distinct code (not colliding with any existing one).
    assert.equal(CYCLE_EXIT.inconclusive, 5);
    const codes = Object.values(CYCLE_EXIT);
    assert.equal(new Set(codes).size, codes.length, 'CYCLE_EXIT codes must be unique');

    // inconclusive alone / over ok ⇒ inconclusive surfaces (an infra blip must not read as a clean pass).
    assert.equal(mapCycleExits([CYCLE_EXIT.inconclusive]), CYCLE_EXIT.inconclusive);
    assert.equal(mapCycleExits([CYCLE_EXIT.ok, CYCLE_EXIT.inconclusive]), CYCLE_EXIT.inconclusive);

    // A real regression / precondition failure must NOT be masked by a sibling inconclusive (infra) run.
    assert.equal(
      mapCycleExits([CYCLE_EXIT.inconclusive, CYCLE_EXIT.regression]),
      CYCLE_EXIT.regression,
    );
    assert.equal(
      mapCycleExits([CYCLE_EXIT.inconclusive, CYCLE_EXIT.precondition]),
      CYCLE_EXIT.precondition,
    );
  });
});
