// Strip-types-safe imports only (no `@mastra/core`) — runs under `node --experimental-strip-types --test`.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  runLintGate,
  buildGateFromLintVerdict,
  LintGateVerdictSchema,
  type LintRunner,
} from './lint-gate.ts';
import { qaGateSchema } from '../../agents/shared/qa-gate-output.ts';

// A fake runner factory — no node:child_process, no module mocking.
const fakeRunner =
  (exitCode: number, stdout = '', stderr = ''): LintRunner =>
  async () => ({ exitCode, stdout, stderr });
const neverCalled: LintRunner = async () => {
  throw new Error('runner should not be invoked on SKIP');
};

describe('runLintGate — unit (fake runner)', () => {
  test('SKIP when lintCommand is undefined (runner not invoked)', async () => {
    const result = await runLintGate(neverCalled, undefined);
    LintGateVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('SKIP when lintCommand is empty array', async () => {
    const result = await runLintGate(neverCalled, []);
    LintGateVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('PASS when runner exits 0', async () => {
    const result = await runLintGate(fakeRunner(0, 'Checked 12 files, no fixes applied'), [
      'npm',
      'run',
      'lint',
    ]);
    LintGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    assert.equal(result.actionableFeedback, '');
  });

  test('FAIL with captured output when runner exits non-zero', async () => {
    const result = await runLintGate(
      fakeRunner(1, 'src/x.ts:3:1 lint/style/useConst', 'Found 1 error'),
      ['npm', 'run', 'lint'],
    );
    LintGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.ok(result.rawOutput?.includes('useConst'));
    assert.ok(result.rawOutput?.includes('Found 1 error'));
    assert.ok(result.actionableFeedback.includes('zero LLM tokens'));
  });

  test('FAIL output truncated to ~4000 chars', async () => {
    const result = await runLintGate(fakeRunner(1, 'x'.repeat(10_000)), ['npm', 'run', 'lint']);
    assert.equal(result.status, 'FAIL');
    assert.ok((result.rawOutput?.length ?? 0) <= 4100); // 4000 + truncation message
  });

  test('runner invoked with (cmd, args.slice(1))', async () => {
    let seen: [string, string[]] | null = null;
    const spy: LintRunner = async (cmd, args) => {
      seen = [cmd, args];
      return { exitCode: 0, stdout: 'ok', stderr: '' };
    };
    await runLintGate(spy, ['npm', 'run', 'lint:ci']);
    assert.deepEqual(seen, ['npm', ['run', 'lint:ci']]);
  });
});

describe('buildGateFromLintVerdict', () => {
  test('synthesizes a schema-valid FAIL QaGate carrying the literal lint output', async () => {
    const verdict = await runLintGate(
      fakeRunner(1, 'src/x.ts:3:1 lint/style/useConst', 'Found 1 error'),
      ['npm', 'run', 'lint'],
    );
    const gate = buildGateFromLintVerdict(verdict, 2, '14', '3');
    // Must satisfy qaGateSchema so writeGateFile→serializeGateYaml and prioritizeIssues work downstream.
    assert.doesNotThrow(
      () => qaGateSchema.parse(gate),
      'synthesized gate must satisfy qaGateSchema',
    );
    assert.equal(gate.gate, 'FAIL');
    assert.equal(gate.story, '14.3');
    assert.equal(gate.top_issues[0].id, 'MNT-2');
    assert.equal(gate.top_issues[0].severity, 'high');
    assert.equal(gate.top_issues[0].suggested_owner, 'dev');
    assert.equal(gate.nfr_validation.maintainability.status, 'FAIL');
    assert.ok(
      gate.top_issues[0].finding.includes('useConst') ||
        gate.top_issues[0].finding.includes('Found 1 error'),
      'finding must carry the literal lint output for qaFixAgent',
    );
  });
});
