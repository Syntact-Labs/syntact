import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type BuildRunReportMeta, buildRunReport } from './run-report.ts';
import { diffRunReport, formatRegressions } from './run-report-diff.ts';

const META: BuildRunReportMeta = {
  variant: 'file',
  kind: 'happy',
  workItemRef: 'docs/tasks/task.900.fullspine-fixture/task.900.fullspine-fixture.md',
  frameworkSha: 'sha-baseline',
};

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
};

const baseline = () => buildRunReport({ status: 'success', state: { ...HAPPY_STATE } }, META);

describe('diffRunReport — clean cases', () => {
  it('identical stable ⇒ ok:true, no regressions', () => {
    const result = diffRunReport(baseline(), baseline());
    assert.equal(result.ok, true);
    assert.deepEqual(result.regressions, []);
  });

  it('volatile-only differences never produce a regression', () => {
    const actual = buildRunReport(
      {
        status: 'success',
        state: {
          ...HAPPY_STATE,
          lastCommitHash: 'DIFFERENT',
          startedAt: '2030-01-01T00:00:00.000Z',
        },
      },
      { ...META, runId: 'other-run', durationMs: 99999, finishedAt: '2030-01-01T00:00:09.000Z' },
    );
    const result = diffRunReport(baseline(), actual);
    assert.equal(result.ok, true, 'commit hash / timestamps / runId / duration must not be diffed');
    assert.deepEqual(result.regressions, []);
  });

  it('meta differences (frameworkSha) never produce a regression', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...HAPPY_STATE } },
      { ...META, frameworkSha: 'a-totally-different-sha' },
    );
    assert.equal(diffRunReport(baseline(), actual).ok, true);
  });
});

describe('diffRunReport — regression detection', () => {
  it('a flipped terminalReason is a high-severity regression', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...HAPPY_STATE, terminalReason: 'non-acceptance' } },
      META,
    );
    const result = diffRunReport(baseline(), actual);
    assert.equal(result.ok, false);
    const tr = result.regressions.find((f) => f.field === 'terminalReason');
    assert.ok(tr, 'terminalReason regression missing');
    assert.equal(tr?.severity, 'high');
    assert.equal(tr?.expected, 'completed');
    assert.equal(tr?.actual, 'non-acceptance');
    // task.67 enrichment: every finding carries the actual run's frameworkSha, and a stage-scoped
    // terminal-signal regression (terminalReason) carries the furthest stage reached (currentStage).
    assert.equal(tr?.frameworkSha, 'sha-baseline');
    assert.equal(tr?.stage, 'commit');
    // flipping terminalReason to a non-accept reason also flips accepted + exitCode
    assert.ok(result.regressions.some((f) => f.field === 'accepted' && f.actual === false));
    assert.ok(result.regressions.some((f) => f.field === 'exitCode' && f.actual === 1));
  });

  it('a flipped lastQaGate is a medium-severity regression', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...HAPPY_STATE, lastQaGate: 'FAIL' } },
      META,
    );
    const result = diffRunReport(baseline(), actual);
    assert.equal(result.ok, false);
    const g = result.regressions.find((f) => f.field === 'lastQaGate');
    assert.equal(g?.severity, 'medium');
    assert.equal(g?.expected, 'PASS');
    assert.equal(g?.actual, 'FAIL');
    // task.67 enrichment: frameworkSha is always present; lastQaGate is NOT stage-scoped ⇒ no stage.
    assert.equal(g?.frameworkSha, 'sha-baseline');
    assert.equal(g?.stage, undefined);
  });

  it('a flipped reviewSkip is a regression', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...HAPPY_STATE, reviewSkip: true } },
      META,
    );
    const result = diffRunReport(baseline(), actual);
    assert.equal(result.ok, false);
    assert.ok(result.regressions.some((f) => f.field === 'reviewSkip'));
  });

  it('regressions are sorted most-severe first and carry scenario/variant', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...HAPPY_STATE, terminalReason: 'halt', developIterCount: 2 } },
      META,
    );
    const result = diffRunReport(baseline(), actual);
    assert.equal(result.regressions[0]?.severity, 'high');
    for (const f of result.regressions) {
      assert.equal(f.scenario, 'happy');
      assert.equal(f.variant, 'file');
    }
  });
});

// ── task.66 — structural mode + budget ceilings (tolerant live diff) ──

// A live-ish baseline: accepted, terminalReason accept-class, a PR opened, real duration/tokens.
const LIVE_META: BuildRunReportMeta = {
  variant: 'live',
  kind: 'dogfood-task1',
  workItemRef: 'docs/tasks/task.1.dogfood/task.1.dogfood.md',
  frameworkSha: 'sha-live',
  durationMs: 120_000,
  tokenUsage: 250_000,
};
const LIVE_STATE: Record<string, unknown> = {
  ...HAPPY_STATE,
  prUrl: 'https://github.com/Gamaroff/syntact-dogfood/pull/42',
};
const liveBaseline = () =>
  buildRunReport({ status: 'success', state: { ...LIVE_STATE } }, LIVE_META);
const BUDGET = { maxDurationMs: 45 * 60 * 1000, maxTokens: 5_000_000 };

describe('diffRunReport — structural mode (task.66)', () => {
  it('a benign lastQaGate PASS→CONCERNS flip that still accepts is OK in structural but a regression in strict', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE, lastQaGate: 'CONCERNS' } },
      LIVE_META,
    );
    // Structural: gate verdict is never compared → clean.
    assert.equal(
      diffRunReport(liveBaseline(), actual, { mode: 'structural', budget: BUDGET }).ok,
      true,
    );
    // Strict (default): lastQaGate differs → regression. Proves the two modes diverge exactly here.
    assert.equal(diffRunReport(liveBaseline(), actual).ok, false);
  });

  it('a non-accept terminal (concerns-unfixable) fails structural on accepted + terminalReason class', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE, terminalReason: 'concerns-unfixable' } },
      LIVE_META,
    );
    const result = diffRunReport(liveBaseline(), actual, { mode: 'structural', budget: BUDGET });
    assert.equal(result.ok, false);
    assert.ok(result.regressions.some((f) => f.field === 'accepted' && f.actual === false));
    assert.ok(result.regressions.some((f) => f.field === 'terminalReason'));
    // task.67 enrichment reaches the structural builder too: every finding carries the live frameworkSha.
    assert.ok(result.regressions.every((f) => f.frameworkSha === 'sha-live'));
  });

  it('a duration overrun over the ceiling is a budget Finding', () => {
    const slow = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE } },
      {
        ...LIVE_META,
        durationMs: 99 * 60 * 1000, // 99 min > 45 min ceiling
      },
    );
    const result = diffRunReport(liveBaseline(), slow, { mode: 'structural', budget: BUDGET });
    assert.equal(result.ok, false);
    const d = result.regressions.find((f) => f.field === 'durationMs');
    assert.ok(d, 'durationMs budget Finding missing');
    assert.equal(d?.actual, 99 * 60 * 1000);
  });

  it('a token overrun over the ceiling is a budget Finding', () => {
    const heavy = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE } },
      {
        ...LIVE_META,
        tokenUsage: 9_999_999, // > 5M ceiling
      },
    );
    const result = diffRunReport(liveBaseline(), heavy, { mode: 'structural', budget: BUDGET });
    assert.equal(result.ok, false);
    assert.ok(result.regressions.some((f) => f.field === 'tokenUsage'));
  });

  it('duration/tokens over ceiling do NOT regress when no budget is supplied', () => {
    const slowHeavy = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE } },
      {
        ...LIVE_META,
        durationMs: 99 * 60 * 1000,
        tokenUsage: 9_999_999,
      },
    );
    // No budget ⇒ volatile numbers are never asserted; invariants still hold ⇒ ok.
    assert.equal(diffRunReport(liveBaseline(), slowHeavy, { mode: 'structural' }).ok, true);
  });

  it('a dropped PR (prUrl went empty) is a structural regression', () => {
    const noPr = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE, prUrl: '' } },
      LIVE_META,
    );
    const result = diffRunReport(liveBaseline(), noPr, { mode: 'structural' });
    assert.equal(result.ok, false);
    assert.ok(result.regressions.some((f) => f.field === 'prUrl'));
  });

  it('within-budget, still-accepting run with same invariants is clean', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE, lastQaGate: 'CONCERNS', developIterCount: 3 } },
      { ...LIVE_META, durationMs: 200_000, tokenUsage: 300_000 },
    );
    assert.equal(
      diffRunReport(liveBaseline(), actual, { mode: 'structural', budget: BUDGET }).ok,
      true,
    );
  });
});

// ── task.70 — structural Invariant 4: a story PR must target its epic branch (feature/epic.{N}.*) ──

const STORY_META: BuildRunReportMeta = {
  variant: 'live',
  kind: 'dogfood-story1', // contains "story" ⇒ Invariant 4 applies (live story kind, not a `story-*` file kind)
  workItemRef:
    'docs/development/syntact-dogfood-repo/epic.1.task-management/stories/story.1.1.add-and-list-tasks.md',
  frameworkSha: 'sha-story',
  durationMs: 120_000,
  tokenUsage: 250_000,
};
const STORY_STATE_EPIC: Record<string, unknown> = {
  ...HAPPY_STATE,
  prUrl: 'https://github.com/Gamaroff/syntact-dogfood/pull/7',
  epicBranch: 'feature/epic.1.task-management',
  baseBranch: 'develop',
};
const storyEpicBaseline = () =>
  buildRunReport({ status: 'success', state: { ...STORY_STATE_EPIC } }, STORY_META);

describe('diffRunReport — structural Invariant 4 (task.70: story PR targets epic branch)', () => {
  it('a story run whose PR targets the epic branch is clean', () => {
    const result = diffRunReport(storyEpicBaseline(), storyEpicBaseline(), {
      mode: 'structural',
      budget: BUDGET,
    });
    assert.equal(result.ok, true);
    assert.deepEqual(result.regressions, []);
  });

  it('a story run whose PR targets develop (not the epic branch) is a high-severity regression', () => {
    const wrongBase = buildRunReport(
      // no epicBranch ⇒ prBaseBranch falls back to baseBranch ('develop') — which is NOT feature/epic.{N}.*
      {
        status: 'success',
        state: { ...STORY_STATE_EPIC, epicBranch: undefined, baseBranch: 'develop' },
      },
      STORY_META,
    );
    const result = diffRunReport(storyEpicBaseline(), wrongBase, {
      mode: 'structural',
      budget: BUDGET,
    });
    assert.equal(result.ok, false);
    const f = result.regressions.find((r) => r.field === 'prBaseBranch');
    assert.ok(f, 'prBaseBranch Invariant 4 regression missing');
    assert.equal(f?.severity, 'high');
    assert.equal(f?.actual, 'develop');
    assert.equal(f?.frameworkSha, 'sha-story');
  });

  it('a story run with no PR base branch (null) is a regression', () => {
    const noBase = buildRunReport(
      {
        status: 'success',
        state: { ...STORY_STATE_EPIC, epicBranch: undefined, baseBranch: undefined },
      },
      STORY_META,
    );
    const result = diffRunReport(storyEpicBaseline(), noBase, {
      mode: 'structural',
      budget: BUDGET,
    });
    assert.equal(result.ok, false);
    assert.ok(result.regressions.some((r) => r.field === 'prBaseBranch' && r.actual === null));
  });

  it('a benign QA-judge flip that still accepts + correct epic base stays clean (Invariant 4 tolerant of F5)', () => {
    const flip = buildRunReport(
      { status: 'success', state: { ...STORY_STATE_EPIC, lastQaGate: 'CONCERNS' } },
      STORY_META,
    );
    assert.equal(
      diffRunReport(storyEpicBaseline(), flip, { mode: 'structural', budget: BUDGET }).ok,
      true,
    );
  });

  it('a TASK run targeting develop is exempt from Invariant 4 (no prBaseBranch regression)', () => {
    // LIVE_META.kind = 'dogfood-task1' (no "story") ⇒ Invariant 4 does not apply — develop is a valid base.
    const taskRun = buildRunReport(
      { status: 'success', state: { ...LIVE_STATE, baseBranch: 'develop' } },
      LIVE_META,
    );
    const result = diffRunReport(liveBaseline(), taskRun, { mode: 'structural', budget: BUDGET });
    assert.equal(result.ok, true);
    assert.ok(!result.regressions.some((r) => r.field === 'prBaseBranch'));
  });
});

describe('task.73 — stageSequence array equality (the strict-diff !== gotcha)', () => {
  const withStages = (stages: string[]) =>
    buildRunReport(
      {
        status: 'success',
        state: {
          ...HAPPY_STATE,
          stageEvents: stages.map((s) => ({ stage: s, at: '2026-07-01T00:00:00.000Z' })),
        },
      },
      META,
    );

  it('identical stageSequence ⇒ no regression (deep equality, not reference)', () => {
    const result = diffRunReport(withStages(['a', 'b', 'c']), withStages(['a', 'b', 'c']));
    assert.equal(result.ok, true, 'equal arrays must not mis-compare by reference');
  });

  it('a reordered stageSequence ⇒ a medium regression', () => {
    const result = diffRunReport(withStages(['a', 'b', 'c']), withStages(['a', 'c', 'b']));
    const finding = result.regressions.find((f) => f.field === 'stageSequence');
    assert.ok(finding, 'reorder must be flagged');
    assert.equal(finding?.severity, 'medium');
  });

  it('a different length stageSequence ⇒ a regression', () => {
    assert.equal(diffRunReport(withStages(['a', 'b']), withStages(['a', 'b', 'c'])).ok, false);
  });

  it('present-vs-absent (pre-v4 baseline against a v4 run) ⇒ a regression (forces regen)', () => {
    const result = diffRunReport(baseline(), withStages(['a', 'b']));
    assert.equal(result.ok, false, 'null baseline stageSequence vs a real array must regress');
  });
});

describe('formatRegressions', () => {
  it('renders a clean message when ok', () => {
    assert.match(
      formatRegressions(diffRunReport(baseline(), baseline())),
      /No structural regressions/,
    );
  });

  it('renders each regression with severity and field', () => {
    const actual = buildRunReport(
      { status: 'success', state: { ...HAPPY_STATE, lastQaGate: 'FAIL' } },
      META,
    );
    const out = formatRegressions(diffRunReport(baseline(), actual));
    assert.match(out, /lastQaGate/);
    assert.match(out, /\[medium\]/);
  });
});
