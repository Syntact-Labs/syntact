import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RUN_TOKEN_USAGE_KEY,
  type RunTokenUsage,
  elapsedSinceStart,
  emptyRunTokenUsage,
  formatRunTokenCost,
  formatRunTokenUsage,
  isRunOverBudget,
  readRunTokenUsage,
  recordAgentResultUsage,
  recordRunTokenUsage,
  resolveRunBudget,
  type UsageStore,
} from './usage-accounting.ts';

/** A RunTokenUsage with a given running total (other fields irrelevant to the budget predicate). */
function usageWithTotal(totalTokens: number): RunTokenUsage {
  return { inputTokens: 0, outputTokens: totalTokens, totalTokens, calls: 1, callsWithoutUsage: 0 };
}

/** In-memory `UsageStore` mirroring `RequestContext`'s get/set surface. */
function makeStore(): UsageStore & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return { map, get: (k) => map.get(k), set: (k, v) => void map.set(k, v) };
}

// ── recordRunTokenUsage ──────────────────────────────────────────────────────────────────────────

test('recordRunTokenUsage accumulates input/output/total across calls', () => {
  const store = makeStore();
  recordRunTokenUsage(store, { inputTokens: 100, outputTokens: 40, totalTokens: 140 });
  const after = recordRunTokenUsage(store, { inputTokens: 10, outputTokens: 5, totalTokens: 15 });
  assert.deepEqual(after, {
    inputTokens: 110,
    outputTokens: 45,
    totalTokens: 155,
    calls: 2,
    callsWithoutUsage: 0,
  });
  assert.deepEqual(readRunTokenUsage(store), after);
});

test('recordRunTokenUsage falls back to input+output when totalTokens is absent', () => {
  const store = makeStore();
  const after = recordRunTokenUsage(store, { inputTokens: 30, outputTokens: 12 });
  assert.equal(after.totalTokens, 42);
});

test('recordRunTokenUsage counts a usage-less call and flags it via callsWithoutUsage', () => {
  const store = makeStore();
  recordRunTokenUsage(store, undefined);
  const after = recordRunTokenUsage(store, { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
  assert.equal(after.calls, 2);
  assert.equal(after.callsWithoutUsage, 2);
  assert.equal(after.totalTokens, 0);
});

test('recordRunTokenUsage ignores non-finite / negative token counts (treated as 0)', () => {
  const store = makeStore();
  const after = recordRunTokenUsage(store, {
    inputTokens: Number.NaN,
    outputTokens: -5,
    totalTokens: Number.POSITIVE_INFINITY,
  });
  assert.deepEqual(after, {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    calls: 1,
    callsWithoutUsage: 1,
  });
});

// ── recordAgentResultUsage ───────────────────────────────────────────────────────────────────────

test('recordAgentResultUsage prefers totalUsage over last-step usage', () => {
  const store = makeStore();
  recordAgentResultUsage(store, {
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    totalUsage: { inputTokens: 100, outputTokens: 50, totalTokens: 150 },
  });
  assert.equal(readRunTokenUsage(store).totalTokens, 150);
});

test('recordAgentResultUsage falls back to usage when totalUsage is absent', () => {
  const store = makeStore();
  recordAgentResultUsage(store, { usage: { inputTokens: 7, outputTokens: 3, totalTokens: 10 } });
  assert.equal(readRunTokenUsage(store).totalTokens, 10);
});

test('recordAgentResultUsage is a no-op when the store is nullish', () => {
  // Smoke/eval harnesses call agents without a pipeline requestContext — must not throw.
  assert.doesNotThrow(() => recordAgentResultUsage(undefined, { usage: { totalTokens: 5 } }));
  assert.doesNotThrow(() => recordAgentResultUsage(null, undefined));
});

// ── readRunTokenUsage / format ─────────────────────────────────────────────────────────────────

test('readRunTokenUsage returns empty totals before anything is recorded', () => {
  assert.deepEqual(readRunTokenUsage(makeStore()), emptyRunTokenUsage());
});

test('formatRunTokenUsage renders a one-line summary with thousands separators', () => {
  const line = formatRunTokenUsage({
    inputTokens: 12000,
    outputTokens: 3400,
    totalTokens: 15400,
    calls: 6,
    callsWithoutUsage: 0,
  });
  assert.match(line, /15,400 total/);
  assert.match(line, /12,000 in \+ 3,400 out/);
  assert.match(line, /across 6 agent call\(s\)/);
  assert.doesNotMatch(line, /partial/);
});

test('formatRunTokenUsage appends a partial-usage warning when some calls reported no usage', () => {
  const line = formatRunTokenUsage({
    inputTokens: 100,
    outputTokens: 50,
    totalTokens: 150,
    calls: 4,
    callsWithoutUsage: 2,
  });
  assert.match(line, /partial: 2 call\(s\) reported no usage/);
});

test('formatRunTokenUsage reports unavailable when no calls were recorded', () => {
  assert.match(formatRunTokenUsage(emptyRunTokenUsage()), /unavailable/);
  assert.match(formatRunTokenUsage(undefined), /unavailable/);
});

// ── formatRunTokenCost (Token Cost report cell — task.59) ──────────────────────────────────────────

test('formatRunTokenCost strips the "Token usage: " label for a populated usage', () => {
  const usage = {
    inputTokens: 12000,
    outputTokens: 3400,
    totalTokens: 15400,
    calls: 6,
    callsWithoutUsage: 0,
  };
  const cell = formatRunTokenCost(usage);
  // Same content as the formatter, minus the leading label — and pipe-free (markdown-table-safe).
  assert.equal(cell, formatRunTokenUsage(usage).replace(/^Token usage: /, ''));
  assert.doesNotMatch(cell, /^Token usage: /);
  assert.match(cell, /15,400 total/);
  assert.doesNotMatch(cell, /\|/);
});

test('formatRunTokenCost renders the unavailable sentinel for undefined / no recorded usage', () => {
  assert.equal(formatRunTokenCost(undefined), 'unavailable (no agent calls recorded)');
  assert.equal(formatRunTokenCost(emptyRunTokenUsage()), 'unavailable (no agent calls recorded)');
});

// ── constant ─────────────────────────────────────────────────────────────────────────────────────

test('RUN_TOKEN_USAGE_KEY is stable (the runner + commit step share this requestContext key)', () => {
  assert.equal(RUN_TOKEN_USAGE_KEY, 'pipelineTokenUsage');
});

// ── task.105 isRunOverBudget — truth table ─────────────────────────────────────────────────────────

test('isRunOverBudget: unset ceiling (uncapped default) ⇒ never over budget', () => {
  // The shipped default — both bounds undefined. No usage total or elapsed can trip it.
  assert.equal(isRunOverBudget(usageWithTotal(0), {}, 0), false);
  assert.equal(isRunOverBudget(usageWithTotal(9_999_999), {}, 9_999_999), false);
});

test('isRunOverBudget: empty usage (nothing recorded yet) ⇒ not over budget even with a ceiling set', () => {
  assert.equal(isRunOverBudget(emptyRunTokenUsage(), { maxTokens: 1000 }, 0), false);
});

test('isRunOverBudget: token ceiling — under / at / over', () => {
  const budget = { maxTokens: 1000 };
  assert.equal(isRunOverBudget(usageWithTotal(999), budget, 0), false, 'under ⇒ false');
  assert.equal(isRunOverBudget(usageWithTotal(1000), budget, 0), true, 'at (>=) ⇒ true');
  assert.equal(isRunOverBudget(usageWithTotal(1001), budget, 0), true, 'over ⇒ true');
});

test('isRunOverBudget: duration ceiling — under / at / over', () => {
  const budget = { maxDurationMs: 60_000 };
  assert.equal(isRunOverBudget(usageWithTotal(0), budget, 59_999), false, 'under ⇒ false');
  assert.equal(isRunOverBudget(usageWithTotal(0), budget, 60_000), true, 'at (>=) ⇒ true');
  assert.equal(isRunOverBudget(usageWithTotal(0), budget, 60_001), true, 'over ⇒ true');
});

test('isRunOverBudget: either axis independently trips it (token OR duration)', () => {
  const budget = { maxTokens: 1000, maxDurationMs: 60_000 };
  assert.equal(isRunOverBudget(usageWithTotal(2000), budget, 0), true, 'tokens over, duration under');
  assert.equal(isRunOverBudget(usageWithTotal(0), budget, 120_000), true, 'duration over, tokens under');
  assert.equal(isRunOverBudget(usageWithTotal(10), budget, 10), false, 'both under ⇒ false');
});

test('isRunOverBudget: NaN/negative elapsed (absent/unparseable startedAt) never trips the duration bound', () => {
  const budget = { maxDurationMs: 1 };
  assert.equal(isRunOverBudget(usageWithTotal(0), budget, Number.NaN), false);
  assert.equal(isRunOverBudget(usageWithTotal(0), budget, -5), false);
});

// ── task.105 resolveRunBudget — env resolution ─────────────────────────────────────────────────────

test('resolveRunBudget: absent env ⇒ both bounds undefined (ships uncapped by default)', () => {
  const b = resolveRunBudget({});
  assert.equal(b.maxTokens, undefined);
  assert.equal(b.maxDurationMs, undefined);
});

test('resolveRunBudget: env override sets each bound independently', () => {
  const b = resolveRunBudget({ PIPELINE_MAX_TOKENS: '500000', PIPELINE_MAX_DURATION_MS: '1800000' });
  assert.equal(b.maxTokens, 500_000);
  assert.equal(b.maxDurationMs, 1_800_000);
});

test('resolveRunBudget: malformed / non-positive env ⇒ treated as unset (uncapped), not a crash or 0 ceiling', () => {
  for (const bad of ['abc', '0', '-100', '', '1.5', 'NaN', 'Infinity']) {
    const b = resolveRunBudget({ PIPELINE_MAX_TOKENS: bad });
    assert.equal(b.maxTokens, undefined, `"${bad}" must resolve to undefined (uncapped)`);
  }
  // Whitespace-padded integers are numeric (Number(" 100 ") === 100) — accepted, not "malformed".
  assert.equal(resolveRunBudget({ PIPELINE_MAX_TOKENS: ' 100 ' }).maxTokens, 100);
});

test('elapsedSinceStart: parses ISO startedAt; NaN for absent/unparseable', () => {
  const started = '2026-07-13T00:00:00.000Z';
  const now = Date.parse(started) + 5_000;
  assert.equal(elapsedSinceStart(started, now), 5_000);
  assert.equal(Number.isNaN(elapsedSinceStart(undefined, now)), true);
  assert.equal(Number.isNaN(elapsedSinceStart('not-a-date', now)), true);
});
