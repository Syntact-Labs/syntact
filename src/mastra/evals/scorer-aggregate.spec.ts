import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aggregateScorers, aggregateScorersByModel, type ScorerRow } from './scorer-aggregate.ts';

const row = (o: Partial<ScorerRow> & { scorerId: string; score: number | null }): ScorerRow => ({
  entityId: 'review-agent',
  source: 'LIVE',
  ...o,
});

test('aggregateScorers: groups by (scorerId, entityId, source) with count/mean/min/max', () => {
  const out = aggregateScorers([
    row({ scorerId: 'answer-relevancy-scorer', score: 0.2 }),
    row({ scorerId: 'answer-relevancy-scorer', score: 1.0 }),
    row({ scorerId: 'answer-relevancy-scorer', entityId: 'qa-story-agent', score: 0.8 }),
  ]);
  assert.equal(out.length, 2);
  const review = out.find((a) => a.entityId === 'review-agent')!;
  assert.equal(review.n, 2);
  assert.equal(review.mean, 0.6);
  assert.equal(review.min, 0.2);
  assert.equal(review.max, 1.0);
  const qa = out.find((a) => a.entityId === 'qa-story-agent')!;
  assert.equal(qa.n, 1);
  assert.equal(qa.mean, 0.8);
});

test('aggregateScorers: low flag trips when mean < threshold (default 0.5)', () => {
  const [agg] = aggregateScorers([
    row({ scorerId: 'review-completeness-scorer', score: 0.0 }),
    row({ scorerId: 'review-completeness-scorer', score: 0.0 }),
  ]);
  assert.equal(agg.mean, 0.0);
  assert.equal(agg.low, true);

  const [healthy] = aggregateScorers([row({ scorerId: 'gate-consistency-scorer', score: 1.0 })]);
  assert.equal(healthy.low, false);
});

test('aggregateScorers: custom low threshold', () => {
  const [agg] = aggregateScorers([row({ scorerId: 's', score: 0.7 })], 0.8);
  assert.equal(agg.low, true);
});

test('aggregateScorers: drops null/NaN scores; omits empty groups; empty input → []', () => {
  assert.deepEqual(aggregateScorers([]), []);
  const out = aggregateScorers([
    row({ scorerId: 's', score: null }),
    row({ scorerId: 's', score: Number.NaN }),
    row({ scorerId: 's', score: 0.5 }),
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].n, 1);
  assert.equal(out[0].mean, 0.5);
});

test('aggregateScorers: distinct source values are not merged', () => {
  const out = aggregateScorers([
    row({ scorerId: 's', source: 'LIVE', score: 1.0 }),
    row({ scorerId: 's', source: 'TEST', score: 0.0 }),
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(
    out.map((a) => a.source),
    ['LIVE', 'TEST'],
  );
});

test('aggregateScorers: output is stably ordered by scorerId, entityId, source', () => {
  const out = aggregateScorers([
    row({ scorerId: 'b-scorer', entityId: 'z', score: 1 }),
    row({ scorerId: 'a-scorer', entityId: 'b', score: 1 }),
    row({ scorerId: 'a-scorer', entityId: 'a', score: 1 }),
  ]);
  assert.deepEqual(
    out.map((a) => `${a.scorerId}/${a.entityId}`),
    ['a-scorer/a', 'a-scorer/b', 'b-scorer/z'],
  );
});

test('aggregateScorers: ignores resourceId (global bucket counts correlated + legacy rows alike)', () => {
  const out = aggregateScorers([
    row({ scorerId: 's', score: 0.2, resourceId: 'run-1' }),
    row({ scorerId: 's', score: 0.8, resourceId: null }), // legacy — still counted globally
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].n, 2);
  assert.equal(out[0].mean, 0.5);
});

// ── task.79 — run/model-correlated aggregate ──────────────────────────────────────────────────────

test('aggregateScorersByModel: joins resourceId→model and means per (model, scorer, entity)', () => {
  const runIdToModel = new Map([
    ['run-a', 'code=cheap'],
    ['run-b', 'code=cheap'],
    ['run-c', 'code=pricey'],
  ]);
  const out = aggregateScorersByModel(
    [
      row({ scorerId: 'review-completeness', score: 0.0, resourceId: 'run-a' }),
      row({ scorerId: 'review-completeness', score: 0.4, resourceId: 'run-b' }),
      row({ scorerId: 'review-completeness', score: 1.0, resourceId: 'run-c' }),
    ],
    runIdToModel,
  );
  assert.deepEqual([...out.keys()].sort(), ['code=cheap', 'code=pricey']);
  const cheap = out.get('code=cheap')!;
  assert.equal(cheap.length, 1);
  assert.equal(cheap[0].n, 2);
  assert.equal(cheap[0].mean, 0.2);
  assert.equal(cheap[0].min, 0.0);
  assert.equal(cheap[0].max, 0.4);
  assert.equal(cheap[0].low, true);
  const pricey = out.get('code=pricey')!;
  assert.equal(pricey[0].mean, 1.0);
  assert.equal(pricey[0].low, false);
});

test('aggregateScorersByModel: legacy rows (null/empty resourceId) are dropped, NOT miscounted (SC3)', () => {
  const runIdToModel = new Map([['run-a', 'code=cheap']]);
  const out = aggregateScorersByModel(
    [
      row({ scorerId: 's', score: 0.9, resourceId: 'run-a' }),
      row({ scorerId: 's', score: 0.1, resourceId: null }), // legacy → dropped from model slice
      row({ scorerId: 's', score: 0.1, resourceId: '' }), // empty → dropped
    ],
    runIdToModel,
  );
  const cheap = out.get('code=cheap')!;
  assert.equal(cheap.length, 1);
  assert.equal(cheap[0].n, 1); // only the correlated row
  assert.equal(cheap[0].mean, 0.9);
});

test('aggregateScorersByModel: rows whose resourceId is not among loaded runs are dropped', () => {
  const out = aggregateScorersByModel(
    [row({ scorerId: 's', score: 0.5, resourceId: 'unknown-run' })],
    new Map([['run-a', 'code=cheap']]),
  );
  assert.equal(out.size, 0);
});

test('aggregateScorersByModel: drops null/NaN scores; empty input / empty map → empty', () => {
  assert.equal(aggregateScorersByModel([], new Map()).size, 0);
  const out = aggregateScorersByModel(
    [
      row({ scorerId: 's', score: null, resourceId: 'run-a' }),
      row({ scorerId: 's', score: Number.NaN, resourceId: 'run-a' }),
      row({ scorerId: 's', score: 0.6, resourceId: 'run-a' }),
    ],
    new Map([['run-a', 'm']]),
  );
  assert.equal(out.get('m')!.length, 1);
  assert.equal(out.get('m')![0].n, 1);
  assert.equal(out.get('m')![0].mean, 0.6);
});

test('aggregateScorersByModel: two scorers under one model are stably ordered by scorerId', () => {
  const out = aggregateScorersByModel(
    [
      row({ scorerId: 'b-scorer', score: 1, resourceId: 'r' }),
      row({ scorerId: 'a-scorer', score: 1, resourceId: 'r' }),
    ],
    new Map([['r', 'm']]),
  );
  assert.deepEqual(
    out.get('m')!.map((s) => s.scorerId),
    ['a-scorer', 'b-scorer'],
  );
});

test('aggregateScorersByModel: custom low threshold', () => {
  const out = aggregateScorersByModel(
    [row({ scorerId: 's', score: 0.7, resourceId: 'r' })],
    new Map([['r', 'm']]),
    0.8,
  );
  assert.equal(out.get('m')![0].low, true);
});
