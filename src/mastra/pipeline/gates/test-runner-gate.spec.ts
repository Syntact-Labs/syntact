import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { runTestRunnerGate, TestRunnerVerdictSchema, type TestRunner } from './test-runner-gate.ts';

// A fake runner factory — no node:child_process, no module mocking.
const fakeRunner =
  (exitCode: number, stdout = '', stderr = ''): TestRunner =>
  async () => ({ exitCode, stdout, stderr });
const neverCalled: TestRunner = async () => {
  throw new Error('runner should not be invoked on SKIP');
};

describe('runTestRunnerGate — unit (fake runner)', () => {
  test('SKIP when testCommand is undefined (runner not invoked)', async () => {
    const result = await runTestRunnerGate(neverCalled, undefined);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('SKIP when testCommand is empty array', async () => {
    const result = await runTestRunnerGate(neverCalled, []);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('SKIP when suite is empty (classifyTestRun → none)', async () => {
    const result = await runTestRunnerGate(fakeRunner(0, 'no test files found'), ['npm', 'test']);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('PASS when runner exits 0 with tests', async () => {
    const result = await runTestRunnerGate(fakeRunner(0, '12 passing'), ['npm', 'test']);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    assert.equal(result.actionableFeedback, '');
  });

  test('FAIL with captured output when runner exits non-zero', async () => {
    const result = await runTestRunnerGate(
      fakeRunner(1, 'FAIL: test-a failed', 'Error: assertion failed'),
      ['npm', 'test'],
    );
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.ok(result.rawOutput?.includes('FAIL: test-a failed'));
    assert.ok(result.rawOutput?.includes('assertion failed'));
    assert.ok(result.actionableFeedback.includes('zero LLM tokens'));
  });

  test('FAIL output truncated to ~4000 chars', async () => {
    const result = await runTestRunnerGate(fakeRunner(1, 'x'.repeat(10_000)), ['npm', 'test']);
    assert.equal(result.status, 'FAIL');
    assert.ok((result.rawOutput?.length ?? 0) <= 4100); // 4000 + truncation message
  });

  test('runner invoked with (cmd, args.slice(1))', async () => {
    let seen: [string, string[]] | null = null;
    const spy: TestRunner = async (cmd, args) => {
      seen = [cmd, args];
      return { exitCode: 0, stdout: 'ok', stderr: '' };
    };
    await runTestRunnerGate(spy, ['node', '--import', 'tsx', '--test']);
    assert.deepEqual(seen, ['node', ['--import', 'tsx', '--test']]);
  });
});
