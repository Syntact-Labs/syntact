import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  repairToolCallArguments,
  isToolCallRepairEnabled,
  withToolCallRepair,
  repairToolCallCallback,
} from './tool-call-repair.ts';

/** Helper: a repaired string must be parseable JSON, and round-trip to the expected object. */
function assertRepairsTo(raw: string, expected: unknown): void {
  const repaired = repairToolCallArguments(raw);
  const parsed = JSON.parse(repaired); // throws → test fails, which is what we want
  assert.deepEqual(parsed, expected);
}

test('repairToolCallArguments: already-valid JSON is returned unchanged (no-op fast path)', () => {
  const valid = '{"command":"bash","args":["-c","ls -la"]}';
  assert.equal(repairToolCallArguments(valid), valid);
});

test('repairToolCallArguments: valid nested/deep JSON passes through byte-identical', () => {
  const valid = JSON.stringify({ a: { b: [1, 2, { c: 'd' }] }, e: null, f: true });
  assert.equal(repairToolCallArguments(valid), valid);
});

test('repairToolCallArguments: stray \\| from a grep regex is repaired (the canonical task.57 failure)', () => {
  // The model emits a single backslash before | (legal in a regex, illegal as a JSON escape).
  const raw = '{"command":"bash","args":["-c","grep -n \'a\\|b\' x"]}';
  // JSON.parse must reject the raw form, proving the failure is real.
  assert.throws(() => JSON.parse(raw));
  assertRepairsTo(raw, { command: 'bash', args: ['-c', "grep -n 'a\\|b' x"] });
});

test('repairToolCallArguments: stray \\d / \\s / \\. regex escapes are repaired', () => {
  const raw = '{"pattern":"\\d+\\s\\.txt"}';
  assert.throws(() => JSON.parse(raw));
  assertRepairsTo(raw, { pattern: '\\d+\\s\\.txt' });
});

test('repairToolCallArguments: a ```json fenced object is unwrapped and parsed', () => {
  const raw = '```json\n{"file":"a.ts","line":10}\n```';
  assert.throws(() => JSON.parse(raw));
  assertRepairsTo(raw, { file: 'a.ts', line: 10 });
});

test('repairToolCallArguments: a bare ``` fence (no json tag) is unwrapped', () => {
  const raw = '```\n{"ok":true}\n```';
  assertRepairsTo(raw, { ok: true });
});

test('repairToolCallArguments: fence + stray backslash together are both repaired', () => {
  const raw = '```json\n{"args":["grep \'x\\|y\'"]}\n```';
  assert.throws(() => JSON.parse(raw));
  assertRepairsTo(raw, { args: ["grep 'x\\|y'"] });
});

test('repairToolCallArguments: valid JSON escapes are preserved (not double-escaped)', () => {
  // Newline, tab, quote, unicode — all legal JSON escapes that must survive untouched.
  const valid = '{"s":"line1\\nline2\\t\\"q\\"\\u00e9"}';
  // Already valid → no-op, and the parsed value is intact.
  assert.equal(repairToolCallArguments(valid), valid);
  assert.deepEqual(JSON.parse(repairToolCallArguments(valid)), { s: 'line1\nline2\t"q"é' });
});

test('repairToolCallArguments: unrepairable garbage is returned unchanged (caller surfaces original)', () => {
  const garbage = '{this is : not ::: json at all';
  assert.equal(repairToolCallArguments(garbage), garbage);
});

test('repairToolCallArguments: empty string is returned unchanged', () => {
  assert.equal(repairToolCallArguments(''), '');
});

test('isToolCallRepairEnabled: default (unset) is enabled', () => {
  assert.equal(isToolCallRepairEnabled({}), true);
});

test('isToolCallRepairEnabled: PIPELINE_TOOLCALL_REPAIR=0 disables (rollback off-switch)', () => {
  assert.equal(isToolCallRepairEnabled({ PIPELINE_TOOLCALL_REPAIR: '0' }), false);
});

test('isToolCallRepairEnabled: any non-zero value stays enabled', () => {
  assert.equal(isToolCallRepairEnabled({ PIPELINE_TOOLCALL_REPAIR: '1' }), true);
  assert.equal(isToolCallRepairEnabled({ PIPELINE_TOOLCALL_REPAIR: 'true' }), true);
});

test('withToolCallRepair: adds experimental_repairToolCall and preserves existing options (enabled)', () => {
  const base = { requestContext: { id: 'x' }, maxSteps: 50, structuredOutput: { schema: 1 } };
  const wrapped = withToolCallRepair(base, {});
  // Original keys preserved verbatim.
  assert.equal(wrapped.maxSteps, 50);
  assert.deepEqual(wrapped.requestContext, { id: 'x' });
  assert.deepEqual(wrapped.structuredOutput, { schema: 1 });
  // Repair callback added.
  assert.equal(typeof wrapped.experimental_repairToolCall, 'function');
});

test('withToolCallRepair: PIPELINE_TOOLCALL_REPAIR=0 returns options unchanged (no-op pass-through)', () => {
  const base = { maxSteps: 50 };
  const wrapped = withToolCallRepair(base, { PIPELINE_TOOLCALL_REPAIR: '0' });
  assert.equal(wrapped, base); // same reference — true no-op
  assert.equal('experimental_repairToolCall' in wrapped, false);
});

test('repairToolCallCallback: repairs a malformed tool call and returns the corrected input', async () => {
  const toolCall = {
    type: 'tool-call',
    toolCallId: 'c1',
    toolName: 'bash',
    input: '{"command":"bash","args":["-c","grep \'a\\|b\' x"]}',
  };
  const result = await repairToolCallCallback({ toolCall });
  assert.notEqual(result, null);
  assert.deepEqual(JSON.parse(result!.input), { command: 'bash', args: ['-c', "grep 'a\\|b' x"] });
  // Identity fields are preserved on the repaired tool call.
  assert.equal(result!.toolCallId, 'c1');
  assert.equal(result!.toolName, 'bash');
});

test('repairToolCallCallback: returns null when args are already valid (let SDK proceed normally)', async () => {
  const toolCall = { type: 'tool-call', toolCallId: 'c2', toolName: 'bash', input: '{"ok":true}' };
  assert.equal(await repairToolCallCallback({ toolCall }), null);
});

test('repairToolCallCallback: returns null when args are unrepairable (surface original error)', async () => {
  const toolCall = { type: 'tool-call', toolCallId: 'c3', toolName: 'bash', input: '{not json:::' };
  assert.equal(await repairToolCallCallback({ toolCall }), null);
});

test('repairToolCallCallback: non-string input returns null (defensive — never throws)', async () => {
  // The AI-SDK guarantees a string, but guard so a non-string never throws inside the callback.
  const toolCall = {
    type: 'tool-call',
    toolCallId: 'c4',
    toolName: 'bash',
    input: undefined as never,
  };
  assert.equal(await repairToolCallCallback({ toolCall }), null);
});
