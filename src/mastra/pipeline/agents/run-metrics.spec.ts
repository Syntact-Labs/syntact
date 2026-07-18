// Pure-helper unit tests for the in-memory metrics registry + Prometheus exposition formatter (task.117).
// Imports nothing from `@mastra/core`, so it runs under `node --experimental-strip-types --test`; the
// relative imports carry the explicit `.ts` extension for that runner. [test-runner-strip-types-constraints]
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRunMetricsRegistry,
  escapeLabelValue,
  normalizeRouteLabel,
  toMetricOutcome,
  type RunObservation,
} from './run-metrics.ts';
import { NON_ACCEPT_TERMINAL_REASONS } from './run-outcome.ts';

/** A complete accepted-task observation with real histogram signals; override per test. */
function obs(overrides: Partial<RunObservation> = {}): RunObservation {
  return {
    kind: 'task',
    outcome: 'accepted',
    reason: 'completed',
    totalTokens: 1000,
    durationSeconds: 90,
    qaCycles: 2,
    ...overrides,
  };
}

/** Parse `name{a="b",c="d"} 5` → the raw label-block string (between the braces), or null if none. */
function labelBlock(line: string): string | null {
  const m = line.match(/\{([^}]*)\}/);
  return m ? m[1] : null;
}

test('HELP and TYPE appear exactly once per metric, before that metric’s series', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs());
  const text = r.render();
  for (const name of [
    'syntact_pipeline_run_tokens_total',
    'syntact_pipeline_run_duration_seconds',
    'syntact_pipeline_qa_cycles',
    'syntact_pipeline_run_terminal_total',
  ]) {
    const help = text.match(new RegExp(`^# HELP ${name} `, 'gm')) ?? [];
    const type = text.match(new RegExp(`^# TYPE ${name} `, 'gm')) ?? [];
    assert.equal(help.length, 1, `${name} HELP once`);
    assert.equal(type.length, 1, `${name} TYPE once`);
    // HELP/TYPE precede the first series line for the metric.
    const helpIdx = text.indexOf(`# HELP ${name}`);
    const firstSeries = text.search(new RegExp(`^${name}(_bucket|_sum|_count)?\\{`, 'm'));
    assert.ok(
      helpIdx >= 0 && (firstSeries === -1 || helpIdx < firstSeries),
      `${name} HELP before series`,
    );
  }
});

test('all four §2 metric names appear with their contract-specified types (literal-string assertions)', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs());
  const text = r.render();
  assert.match(text, /^# TYPE syntact_pipeline_run_tokens_total counter$/m);
  assert.match(text, /^# TYPE syntact_pipeline_run_duration_seconds histogram$/m);
  assert.match(text, /^# TYPE syntact_pipeline_qa_cycles histogram$/m);
  assert.match(text, /^# TYPE syntact_pipeline_run_terminal_total counter$/m);
});

test('every series carries service="syntact"', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(
    obs({
      kind: 'story',
      outcome: 'non-accepted',
      reason: 'halt',
      qaCycles: 3,
      durationSeconds: 200,
    }),
  );
  const text = r.render();
  const seriesLines = text.split('\n').filter((l) => l && !l.startsWith('#'));
  assert.ok(seriesLines.length > 0);
  for (const line of seriesLines) {
    assert.match(line, /service="syntact"/, `series missing service label: ${line}`);
  }
});

test('counter increments accumulate per label-set; distinct label-sets are distinct series', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs({ totalTokens: 100 }));
  r.recordRun(obs({ totalTokens: 250 })); // same {task,accepted} label-set → accumulate
  r.recordRun(obs({ kind: 'story', totalTokens: 40 })); // distinct label-set
  const text = r.render();
  assert.match(
    text,
    /^syntact_pipeline_run_tokens_total\{service="syntact",kind="task",outcome="accepted"\} 350$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_run_tokens_total\{service="syntact",kind="story",outcome="accepted"\} 40$/m,
  );
});

test('terminal counter increments once per run, keyed by reason', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs({ reason: 'completed' }));
  r.recordRun(obs({ reason: 'completed' }));
  r.recordRun(obs({ reason: 'budget-exceeded', outcome: 'inconclusive' }));
  const text = r.render();
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="completed"\} 2$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="budget-exceeded"\} 1$/m,
  );
});

test('histograms: cumulative buckets (monotonic), +Inf equals _count, plus _sum and _count', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs({ qaCycles: 2, durationSeconds: null })); // isolate qa histogram
  r.recordRun(obs({ qaCycles: 5, durationSeconds: null }));
  const text = r.render();
  const lines = text.split('\n');
  const bucketVals = lines
    .filter((l) => l.startsWith('syntact_pipeline_qa_cycles_bucket'))
    .map((l) => Number(l.trim().split(' ').pop()));
  // Monotonic non-decreasing across ascending buckets (…, +Inf last).
  for (let i = 1; i < bucketVals.length; i += 1) {
    assert.ok(bucketVals[i] >= bucketVals[i - 1], 'buckets must be cumulative/monotonic');
  }
  // le="2" bucket sees the qaCycles=2 obs; le="5" sees both.
  assert.match(
    text,
    /^syntact_pipeline_qa_cycles_bucket\{service="syntact",kind="task",le="2"\} 1$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_qa_cycles_bucket\{service="syntact",kind="task",le="5"\} 2$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_qa_cycles_bucket\{service="syntact",kind="task",le="\+Inf"\} 2$/m,
  );
  assert.match(text, /^syntact_pipeline_qa_cycles_count\{service="syntact",kind="task"\} 2$/m);
  assert.match(text, /^syntact_pipeline_qa_cycles_sum\{service="syntact",kind="task"\} 7$/m);
});

test('le is the final label on bucket lines (Prometheus convention)', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs({ durationSeconds: 100, qaCycles: null }));
  const text = r.render();
  const bucketLines = text.split('\n').filter((l) => l.includes('_bucket{'));
  assert.ok(bucketLines.length > 0);
  for (const line of bucketLines) {
    const block = labelBlock(line)!;
    const keys = block.split(',').map((kv) => kv.split('=')[0]);
    assert.equal(keys[keys.length - 1], 'le', `le must be last: ${line}`);
  }
});

test('label-value escaping handles backslash, quote, and newline', () => {
  assert.equal(escapeLabelValue('a\\b'), 'a\\\\b');
  assert.equal(escapeLabelValue('a"b'), 'a\\"b');
  assert.equal(escapeLabelValue('a\nb'), 'a\\nb');
  // End-to-end: a reason carrying a quote is escaped in the emitted series.
  const r = createRunMetricsRegistry();
  r.recordRun(obs({ reason: 'we"ird' }));
  assert.match(r.render(), /reason="we\\"ird"/);
});

test('empty registry renders valid output — HELP/TYPE with no series, never a crash', () => {
  const r = createRunMetricsRegistry();
  const text = r.render();
  assert.match(text, /^# TYPE syntact_pipeline_run_tokens_total counter$/m);
  assert.match(text, /^# TYPE syntact_pipeline_run_duration_seconds histogram$/m);
  // No series lines at all.
  const seriesLines = text.split('\n').filter((l) => l && !l.startsWith('#'));
  assert.equal(seriesLines.length, 0);
});

test('a null histogram input adds no observation while counters still increment', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs({ durationSeconds: null, qaCycles: null, totalTokens: 500 }));
  const text = r.render();
  // Counters incremented…
  assert.match(text, /^syntact_pipeline_run_tokens_total\{[^}]*\} 500$/m);
  assert.match(text, /^syntact_pipeline_run_terminal_total\{[^}]*\} 1$/m);
  // …but NO duration/qa histogram series were created (no synthetic 0).
  assert.doesNotMatch(text, /^syntact_pipeline_run_duration_seconds_count\{/m);
  assert.doesNotMatch(text, /^syntact_pipeline_qa_cycles_count\{/m);
});

test('reset clears all series', () => {
  const r = createRunMetricsRegistry();
  r.recordRun(obs());
  r.reset();
  const seriesLines = r
    .render()
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));
  assert.equal(seriesLines.length, 0);
});

// ───────────────────────── task.125 — operational metrics ─────────────────────────

test('empty registry adds NO series lines even with the task.125 metrics present (gauge untouched)', () => {
  const r = createRunMetricsRegistry();
  const text = r.render();
  // The new metrics still emit HELP/TYPE …
  assert.match(text, /^# TYPE syntact_pipeline_runs_in_flight gauge$/m);
  assert.match(text, /^# TYPE syntact_http_requests_total counter$/m);
  assert.match(text, /^# TYPE syntact_http_request_duration_seconds histogram$/m);
  assert.match(text, /^# TYPE syntact_pipeline_stage_duration_seconds histogram$/m);
  // … but NO data series (a never-touched gauge and empty maps stay series-less).
  const seriesLines = text.split('\n').filter((l) => l && !l.startsWith('#'));
  assert.equal(seriesLines.length, 0);
});

test('the four §2 metrics render BEFORE the task.125 metrics (scrape byte-compat for the §2 surface)', () => {
  const r = createRunMetricsRegistry();
  const text = r.render();
  const idx = (name: string) => text.indexOf(`# HELP ${name}`);
  const lastS2 = idx('syntact_pipeline_run_terminal_total');
  for (const name of [
    'syntact_pipeline_runs_in_flight',
    'syntact_http_requests_total',
    'syntact_http_request_duration_seconds',
    'syntact_pipeline_stage_duration_seconds',
  ]) {
    assert.ok(idx(name) > lastS2, `${name} must render after the §2 surface`);
  }
});

test('in-flight gauge: untouched ⇒ no series; a start renders 1; symmetric start/end returns to 0', () => {
  const r = createRunMetricsRegistry();
  assert.doesNotMatch(r.render(), /^syntact_pipeline_runs_in_flight\{/m); // untouched ⇒ series-less
  r.recordRunStart();
  assert.match(r.render(), /^syntact_pipeline_runs_in_flight\{service="syntact"\} 1$/m);
  r.recordRunStart();
  assert.match(r.render(), /^syntact_pipeline_runs_in_flight\{service="syntact"\} 2$/m);
  r.recordRunEnd();
  r.recordRunEnd();
  // Leak-free: back to 0, and — being touched — it now HONESTLY reports 0 (not absent).
  assert.match(r.render(), /^syntact_pipeline_runs_in_flight\{service="syntact"\} 0$/m);
});

test('in-flight gauge clamps at 0 — a decrement with no matching increment never goes negative', () => {
  const r = createRunMetricsRegistry();
  r.recordRunEnd(); // spurious end (e.g. a Studio start-async run that never hit the intake seam)
  assert.match(r.render(), /^syntact_pipeline_runs_in_flight\{service="syntact"\} 0$/m);
  assert.doesNotMatch(r.render(), /syntact_pipeline_runs_in_flight\{service="syntact"\} -/);
});

test('http request counter increments per method/route/status; latency histogram keyed without status', () => {
  const r = createRunMetricsRegistry();
  r.recordHttpRequest({ method: 'GET', route: '/metrics', status: 200, durationSeconds: 0.02 });
  r.recordHttpRequest({ method: 'GET', route: '/metrics', status: 200, durationSeconds: 0.04 });
  r.recordHttpRequest({ method: 'POST', route: '/runs', status: 500, durationSeconds: 1.5 });
  const text = r.render();
  assert.match(
    text,
    /^syntact_http_requests_total\{service="syntact",method="GET",route="\/metrics",status="200"\} 2$/m,
  );
  assert.match(
    text,
    /^syntact_http_requests_total\{service="syntact",method="POST",route="\/runs",status="500"\} 1$/m,
  );
  // Latency histogram: no `status` label (measures duration, not outcome), le last, +Inf == _count.
  assert.match(
    text,
    /^syntact_http_request_duration_seconds_count\{service="syntact",method="GET",route="\/metrics"\} 2$/m,
  );
  assert.match(
    text,
    /^syntact_http_request_duration_seconds_bucket\{service="syntact",method="GET",route="\/metrics",le="0.05"\} 2$/m,
  );
});

test('an unclocked (NaN) http duration still counts the request but skips the latency observation', () => {
  const r = createRunMetricsRegistry();
  r.recordHttpRequest({
    method: 'GET',
    route: '/metrics',
    status: 200,
    durationSeconds: Number.NaN,
  });
  const text = r.render();
  assert.match(text, /^syntact_http_requests_total\{[^}]*route="\/metrics"[^}]*\} 1$/m);
  assert.doesNotMatch(text, /^syntact_http_request_duration_seconds_count\{/m);
});

test('per-stage timing: durations fold into a {kind,stage} histogram in seconds; negatives skipped', () => {
  const r = createRunMetricsRegistry();
  r.recordStageDurations('task', [
    { stage: 'develop', durationMs: 5000 },
    { stage: 'qa', durationMs: 60000 },
    { stage: 'bad', durationMs: -1 }, // un-anchored gap ⇒ skipped
  ]);
  const text = r.render();
  assert.match(
    text,
    /^syntact_pipeline_stage_duration_seconds_sum\{service="syntact",kind="task",stage="develop"\} 5$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_stage_duration_seconds_count\{service="syntact",kind="task",stage="qa"\} 1$/m,
  );
  // The negative-duration stage created no series.
  assert.doesNotMatch(text, /stage="bad"/);
});

test('reset clears the task.125 metrics too (gauge back to untouched)', () => {
  const r = createRunMetricsRegistry();
  r.recordRunStart();
  r.recordHttpRequest({ method: 'GET', route: '/metrics', status: 200, durationSeconds: 0.01 });
  r.recordStageDurations('story', [{ stage: 'review', durationMs: 1000 }]);
  r.reset();
  const seriesLines = r
    .render()
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));
  assert.equal(seriesLines.length, 0);
});

test('normalizeRouteLabel: matched pattern preferred; blank/wildcard ⇒ fallback; root preserved', () => {
  assert.equal(normalizeRouteLabel('/runs/:id'), '/runs/:id');
  assert.equal(normalizeRouteLabel('/metrics'), '/metrics');
  assert.equal(normalizeRouteLabel(undefined), 'unmatched');
  assert.equal(normalizeRouteLabel(''), 'unmatched');
  assert.equal(normalizeRouteLabel('  '), 'unmatched');
  assert.equal(normalizeRouteLabel('/*'), 'unmatched');
  assert.equal(normalizeRouteLabel('*'), 'unmatched');
  assert.equal(normalizeRouteLabel('/'), '/');
  assert.equal(normalizeRouteLabel(undefined, 'other'), 'other');
});

test('toMetricOutcome: completed⇒accepted; infra-error/budget-exceeded⇒inconclusive; non-accept members⇒non-accepted', () => {
  assert.equal(toMetricOutcome('success', 'completed'), 'accepted');
  assert.equal(toMetricOutcome('success', undefined), 'accepted');
  assert.equal(toMetricOutcome('success', 'infra-error'), 'inconclusive');
  assert.equal(toMetricOutcome('success', 'budget-exceeded'), 'inconclusive');
  for (const reason of NON_ACCEPT_TERMINAL_REASONS) {
    assert.equal(toMetricOutcome('success', reason), 'non-accepted', `${reason} ⇒ non-accepted`);
  }
  // A hard-failed Mastra status with no terminalReason is non-accepted (not inconclusive).
  assert.equal(toMetricOutcome('failed', undefined), 'non-accepted');
});
