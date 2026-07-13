// Strip-types-safe imports only (no `@mastra/core`) — runs under `node --experimental-strip-types --test`.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  runFormatGate,
  buildGateFromFormatVerdict,
  extractFormatCommands,
  resolveFormatCommands,
  FormatGateVerdictSchema,
  type FormatRunner,
} from './format-gate.ts';
import { qaGateSchema } from '../../agents/shared/qa-gate-output.ts';

// A sequencing fake runner — returns the next programmed exit code per call (no node:child_process, no
// module mocking) and records the exact (cmd, args) sequence so the self-heal order can be asserted.
function seqRunner(
  exitCodes: number[],
  stdout = '',
  stderr = '',
): { runner: FormatRunner; calls: Array<[string, string[]]> } {
  const calls: Array<[string, string[]]> = [];
  let i = 0;
  const runner: FormatRunner = async (cmd, args) => {
    calls.push([cmd, args]);
    const exitCode = exitCodes[i] ?? 0;
    i += 1;
    return { exitCode, stdout, stderr };
  };
  return { runner, calls };
}

const neverCalled: FormatRunner = async () => {
  throw new Error('runner should not be invoked on SKIP');
};

const CHECK = ['npm', 'run', 'format:check'];
const WRITE = ['npm', 'run', 'format'];

describe('runFormatGate — unit (fake runner)', () => {
  test('SKIP when checkCommand is undefined (runner not invoked)', async () => {
    const result = await runFormatGate(neverCalled, undefined, WRITE);
    FormatGateVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('SKIP when checkCommand is empty array', async () => {
    const result = await runFormatGate(neverCalled, [], WRITE);
    FormatGateVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('PASS when check exits 0 (writer never invoked)', async () => {
    const { runner, calls } = seqRunner([0]);
    const result = await runFormatGate(runner, CHECK, WRITE);
    FormatGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    assert.equal(result.actionableFeedback, '');
    assert.equal(calls.length, 1, 'only the check runs on PASS');
    assert.deepEqual(calls[0], ['npm', ['run', 'format:check']]);
  });

  test('HEALED when check fails → write → re-check passes (asserts [check, write, check] sequence)', async () => {
    const { runner, calls } = seqRunner([1, 0, 0]);
    const result = await runFormatGate(runner, CHECK, WRITE);
    FormatGateVerdictSchema.parse(result);
    assert.equal(result.status, 'HEALED');
    assert.deepEqual(calls, [
      ['npm', ['run', 'format:check']],
      ['npm', ['run', 'format']],
      ['npm', ['run', 'format:check']],
    ]);
  });

  test('FAIL when check fails → write → re-check still fails (literal output, bounded — no loop)', async () => {
    const { runner, calls } = seqRunner(
      [1, 0, 1],
      'src/x.ts needs formatting',
      'Code style issues found',
    );
    const result = await runFormatGate(runner, CHECK, WRITE);
    FormatGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.equal(calls.length, 3, 'single write + single re-check, never a loop');
    assert.ok(result.rawOutput?.includes('needs formatting'));
    assert.ok(result.rawOutput?.includes('Code style issues found'));
    assert.ok(result.actionableFeedback.includes('zero LLM tokens'));
  });

  test('FAIL immediately when check fails and no writer is configured (no self-heal possible)', async () => {
    const { runner, calls } = seqRunner([1], 'unformatted');
    const result = await runFormatGate(runner, CHECK, undefined);
    FormatGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.equal(calls.length, 1, 'only the check runs when there is no writer');
  });

  test('FAIL output truncated to ~4000 chars', async () => {
    const { runner } = seqRunner([1, 0, 1], 'x'.repeat(10_000));
    const result = await runFormatGate(runner, CHECK, WRITE);
    assert.equal(result.status, 'FAIL');
    assert.ok((result.rawOutput?.length ?? 0) <= 4100); // 4000 + truncation message
  });
});

describe('extractFormatCommands — resolution order', () => {
  test('script-first: format:check + format scripts win over the detector', () => {
    const pkg = JSON.stringify({
      scripts: { 'format:check': 'prettier --check .', format: 'prettier --write .' },
    });
    const cmds = extractFormatCommands(pkg, 'biome'); // detector disagrees — script must win
    assert.deepEqual(cmds.check, ['npm', 'run', 'format:check']);
    assert.deepEqual(cmds.write, ['npm', 'run', 'format']);
  });

  test('script-first: alternate script names (check:format / format:write)', () => {
    const pkg = JSON.stringify({ scripts: { 'check:format': 'x', 'format:write': 'y' } });
    const cmds = extractFormatCommands(pkg, 'none');
    assert.deepEqual(cmds.check, ['npm', 'run', 'check:format']);
    assert.deepEqual(cmds.write, ['npm', 'run', 'format:write']);
  });

  test('check script present but no writer script → check only, write undefined', () => {
    const pkg = JSON.stringify({ scripts: { 'format:check': 'prettier --check .' } });
    const cmds = extractFormatCommands(pkg, 'none');
    assert.deepEqual(cmds.check, ['npm', 'run', 'format:check']);
    assert.equal(cmds.write, undefined);
  });

  test('detector fallback: prettier (no scripts)', () => {
    const cmds = extractFormatCommands('{}', 'prettier');
    assert.deepEqual(cmds.check, ['npx', 'prettier', '--check', '.']);
    assert.deepEqual(cmds.write, ['npx', 'prettier', '--write', '.']);
  });

  test('detector fallback: biome (no scripts)', () => {
    const cmds = extractFormatCommands('{}', 'biome');
    assert.deepEqual(cmds.check, ['npx', 'biome', 'format', '.']);
    assert.deepEqual(cmds.write, ['npx', 'biome', 'format', '--write', '.']);
  });

  test("detected 'none' and no scripts → {} (→ SKIP)", () => {
    assert.deepEqual(extractFormatCommands('{}', 'none'), {});
  });

  test('malformed package.json degrades to the detector fallback (never throws)', () => {
    const cmds = extractFormatCommands('not json at all', 'prettier');
    assert.deepEqual(cmds.check, ['npx', 'prettier', '--check', '.']);
  });
});

describe('resolveFormatCommands — lazy detector (MNT-1)', () => {
  test('does NOT invoke the runner (detectFormatter) when a format:check script resolves', async () => {
    const pkg = JSON.stringify({
      scripts: { 'format:check': 'prettier --check .', format: 'prettier --write .' },
    });
    // neverCalled throws if the detector path runs — proves the script hot path skips all probing.
    const cmds = await resolveFormatCommands(neverCalled, pkg);
    assert.deepEqual(cmds.check, ['npm', 'run', 'format:check']);
    assert.deepEqual(cmds.write, ['npm', 'run', 'format']);
  });

  test('falls back to the detector (invokes the runner) only when no script resolves', async () => {
    let probed = false;
    // Minimal detectFormatter-compatible fake: report no package.json scripts, prettier config present.
    const runner: FormatRunner = async (cmd, args) => {
      probed = true;
      if (cmd === 'cat') return { exitCode: 0, stdout: '{}', stderr: '' }; // no scripts
      if (cmd === 'test' && args[1] === '.prettierrc')
        return { exitCode: 0, stdout: '', stderr: '' };
      return { exitCode: 1, stdout: '', stderr: '' };
    };
    const cmds = await resolveFormatCommands(runner, '{}');
    assert.equal(probed, true, 'detector path runs the runner when no script resolves');
    assert.deepEqual(cmds.check, ['npx', 'prettier', '--check', '.']);
  });
});

describe('buildGateFromFormatVerdict', () => {
  test('synthesizes a schema-valid FAIL QaGate carrying the literal format output', async () => {
    const { runner } = seqRunner([1, 0, 1], 'src/x.ts needs formatting', 'Code style issues found');
    const verdict = await runFormatGate(runner, CHECK, WRITE);
    const gate = buildGateFromFormatVerdict(verdict, 2, '14', '3');
    // Must satisfy qaGateSchema so writeGateFile→serializeGateYaml and prioritizeIssues work downstream.
    assert.doesNotThrow(
      () => qaGateSchema.parse(gate),
      'synthesized gate must satisfy qaGateSchema',
    );
    assert.equal(gate.gate, 'FAIL');
    assert.equal(gate.story, '14.3');
    assert.equal(gate.top_issues[0].id, 'STY-2');
    assert.equal(gate.top_issues[0].severity, 'high');
    assert.equal(gate.top_issues[0].suggested_owner, 'dev');
    assert.equal(gate.nfr_validation.maintainability.status, 'FAIL');
    assert.ok(
      gate.top_issues[0].finding.includes('needs formatting') ||
        gate.top_issues[0].finding.includes('Code style issues found'),
      'finding must carry the literal format output for qaFixAgent',
    );
  });
});
