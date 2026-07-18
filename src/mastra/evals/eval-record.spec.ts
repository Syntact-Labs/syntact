/**
 * Specs for the captured-artifact eval record (task.109 Phase 2): schema round-trip, disk read/write, and
 * absent-file handling. Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  buildEvalRecord,
  EVAL_RECORD_SCHEMA_VERSION,
  evalRecordFilename,
  parseEvalRecord,
  readEvalRecord,
  serializeEvalRecord,
  writeEvalRecord,
} from './eval-record.ts';

const tmpDirs: string[] = [];
function tmp(): string {
  const d = mkdtempSync(path.join(tmpdir(), 'eval-record-'));
  tmpDirs.push(d);
  return d;
}
after(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

const REC = {
  runId: 'run-1',
  scenario: 'dogfood-story1',
  baseRef: 'develop',
  headRef: 'HEAD',
  productPaths: ['.', ':(exclude)docs/**'],
  diff: '+ const x = getByRole("button");',
  capturedAt: '2026-07-11T00:00:00Z',
};

describe('eval record', () => {
  it('builds a validated record stamped with the schema version', () => {
    const rec = buildEvalRecord(REC);
    assert.equal(rec.schema, EVAL_RECORD_SCHEMA_VERSION);
    assert.equal(rec.scenario, 'dogfood-story1');
    assert.equal(rec.diff, REC.diff);
  });

  it('round-trips through serialize/parse (pretty JSON, trailing newline)', () => {
    const rec = buildEvalRecord(REC);
    const json = serializeEvalRecord(rec);
    assert.ok(json.endsWith('\n'));
    assert.deepEqual(parseEvalRecord(json), rec);
  });

  it('writes and reads a record from disk', () => {
    const dir = tmp();
    const p = path.join(dir, evalRecordFilename('dogfood-story1'));
    assert.equal(evalRecordFilename('dogfood-story1'), 'dogfood-story1.record.json');
    writeEvalRecord(p, buildEvalRecord(REC));
    assert.deepEqual(readEvalRecord(p), buildEvalRecord(REC));
  });

  it('readEvalRecord returns null for an absent file', () => {
    assert.equal(readEvalRecord(path.join(tmp(), 'nope.record.json')), null);
  });

  it('accepts an empty diff (a green run may generate no product change)', () => {
    const rec = buildEvalRecord({ ...REC, diff: '' });
    assert.equal(rec.diff, '');
  });

  it('rejects a malformed record', () => {
    assert.throws(() => parseEvalRecord('{"schema":1}'));
  });
});
