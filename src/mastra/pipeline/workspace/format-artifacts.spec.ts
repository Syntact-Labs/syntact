import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type ArtifactFormatRunner,
  type FormatterKind,
  formatGeneratedArtifacts,
  formatterArgv,
  isGeneratedArtifact,
} from './format-artifacts.ts';

// ── isGeneratedArtifact ──────────────────────────────────────────────────────────────────────

test('isGeneratedArtifact: matches the generated artifacts for BOTH task and story prefixes', () => {
  for (const name of [
    'task.1.implementation.1.md',
    'task.1.implementation.1.eslint-prettier-config.md',
    'task.1.gate.2.qa-task.yml',
    'task.1.review.1.eslint-prettier-config.md',
    'task.1.bug.1.test-001-something.md',
    'task.1.dod.1.eslint-prettier-config.md',
    'story.1.1.implementation.1.add-and-list.md',
    'story.1.1.gate.3.qa-story.yml',
    'story.1.1.qa.1.add-and-list.md',
  ]) {
    assert.equal(isGeneratedArtifact(name), true, `expected generated: ${name}`);
  }
});

test('isGeneratedArtifact: rejects consumer source docs and unrelated files', () => {
  for (const name of [
    'task.1.eslint-prettier-config.md', // the task's OWN source doc — not a generated artifact
    'story.1.1.add-and-list-tasks.md', // the story's OWN source doc
    'prd.todo-app.md',
    'epic.1.task-management.md',
    'task-registry.md',
    'README.md',
    'package.json',
    '.prettierignore',
    'App.tsx',
    'gate.yml', // no `.gate.{num}.` infix
    'task.1.gate.md', // gate must be YAML
    'task.1.review.1.notes.txt', // wrong extension
  ]) {
    assert.equal(isGeneratedArtifact(name), false, `expected NOT generated: ${name}`);
  }
});

// ── formatterArgv ────────────────────────────────────────────────────────────────────────────

test('formatterArgv: prettier vs biome argv shapes', () => {
  assert.deepEqual(formatterArgv('prettier', ['a.md', 'b.yml']), ['--write', 'a.md', 'b.yml']);
  assert.deepEqual(formatterArgv('biome', ['a.md']), ['format', '--write', 'a.md']);
});

// ── formatGeneratedArtifacts (best-effort, injected runner) ───────────────────────────────────

/**
 * Record-and-reply fake sandbox runner modelling the gate-aware detection probes (all via the runner):
 *   - `cat package.json`      → returns `packageJson` contents (exit 0), or exit 1 when unset.
 *   - `test -f <relPath>`     → exit 0 iff `<relPath>` ∈ `configFiles`, else exit 1.
 *   - `<bin> --version`       → exit 0 iff that formatter ∈ `present`, else exit 1 (binary presence).
 *   - format call             → throws (`throwOnFormat`) or returns `formatExit` (default 0).
 */
function fakeRunner(opts: {
  present?: FormatterKind[];
  formatExit?: number;
  throwOnFormat?: boolean;
  packageJson?: string;
  configFiles?: string[];
}): { run: ArtifactFormatRunner; calls: { command: string; args: string[] }[] } {
  const calls: { command: string; args: string[] }[] = [];
  const present = new Set(opts.present ?? []);
  const configFiles = new Set(opts.configFiles ?? []);
  const run: ArtifactFormatRunner = async (command, args) => {
    calls.push({ command, args });
    // Config probes — read through the injected runner (the sandbox seam), never the local filesystem.
    if (command === 'cat' && args[0] === 'package.json') {
      return opts.packageJson !== undefined
        ? { exitCode: 0, stdout: opts.packageJson }
        : { exitCode: 1 };
    }
    if (command === 'test' && args[0] === '-f') {
      return { exitCode: configFiles.has(args[1]) ? 0 : 1 };
    }
    const which: FormatterKind = command.endsWith('biome')
      ? 'biome'
      : command.endsWith('prettier')
        ? 'prettier'
        : 'none';
    if (args[0] === '--version') return { exitCode: present.has(which) ? 0 : 1 };
    if (opts.throwOnFormat) throw new Error('format boom');
    return { exitCode: opts.formatExit ?? 0 };
  };
  return { run, calls };
}

const ARTIFACTS = ['task.1.implementation.1.md', 'task.1.gate.2.qa-task.yml', 'app.ts'];
const readArtifacts = () => ARTIFACTS;

test('formatGeneratedArtifacts: prettier present → formats ONLY the artifacts, clone-relative', async () => {
  const { run, calls } = fakeRunner({ present: ['prettier'] });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  const format = calls.find((c) => c.args[0] === '--write');
  assert.ok(format, 'no prettier --write call');
  assert.equal(format?.command, 'node_modules/.bin/prettier');
  // app.ts is NOT a generated artifact → excluded; paths are clone-relative.
  assert.deepEqual(format?.args, [
    '--write',
    'docs/tasks/task.1/task.1.implementation.1.md',
    'docs/tasks/task.1/task.1.gate.2.qa-task.yml',
  ]);
});

test('formatGeneratedArtifacts: prettier absent, biome present → biome format --write', async () => {
  const { run, calls } = fakeRunner({ present: ['biome'] });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  const format = calls.find((c) => c.args[0] === 'format');
  assert.equal(format?.command, 'node_modules/.bin/biome');
  assert.deepEqual(format?.args, [
    'format',
    '--write',
    'docs/tasks/task.1/task.1.implementation.1.md',
    'docs/tasks/task.1/task.1.gate.2.qa-task.yml',
  ]);
});

test('formatGeneratedArtifacts: no formatter detected → probes only, no format call', async () => {
  const { run, calls } = fakeRunner({ present: [] });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  assert.ok(
    !calls.some((c) => c.args.includes('--write')),
    'must not run a formatter when none is detected',
  );
});

test('formatGeneratedArtifacts: no sandbox (run=null) → complete no-op', async () => {
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run: null,
    readDir: readArtifacts,
  });
  // resolves without throwing; nothing to assert beyond no error.
});

test('formatGeneratedArtifacts: no artifacts in dir → no probe, no format', async () => {
  const { run, calls } = fakeRunner({ present: ['prettier'] });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: () => ['app.ts', 'package.json'], // nothing generated
  });
  assert.equal(calls.length, 0, 'should not even probe when there are no artifacts');
});

test('formatGeneratedArtifacts: runner throw on format is swallowed (never rejects)', async () => {
  const { run } = fakeRunner({ present: ['prettier'], throwOnFormat: true });
  let logged = '';
  await assert.doesNotReject(() =>
    formatGeneratedArtifacts({
      workItemDirAbs: '/clone/docs/tasks/task.1',
      workingDir: '/clone',
      run,
      readDir: readArtifacts,
      log: (m) => {
        logged = m;
      },
    }),
  );
  assert.match(logged, /artifact format skipped/);
});

test('formatGeneratedArtifacts: non-zero format exit is logged, not thrown', async () => {
  const { run } = fakeRunner({ present: ['prettier'], formatExit: 2 });
  let logged = '';
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
    log: (m) => {
      logged = m;
    },
  });
  assert.match(logged, /exited 2/);
});

// ── gate-aware detectFormatter (task.54): follow the gate, not the dependency tree ────────────────
//
// detectFormatter is internal — exercised through formatGeneratedArtifacts. Each case inspects `calls`
// to confirm BOTH the selected formatter AND that detection probed via the runner (not the local fs).

const fmtCall = (calls: { command: string; args: string[] }[]) =>
  calls.find((c) => c.args[0] === '--write' || c.args[0] === 'format');

test('detect (script-first): biome-gated repo with TRANSITIVE prettier → biome, probed via the runner', async () => {
  // The regression task.54 fixes: `format:check` runs biome, yet node_modules/.bin/prettier also resolves.
  const { run, calls } = fakeRunner({
    present: ['prettier', 'biome'], // both binaries resolve; prettier is only a transitive dep
    packageJson: JSON.stringify({
      scripts: { 'format:check': 'biome format --error-on-warnings .' },
    }),
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  assert.equal(
    fmtCall(calls)?.command,
    'node_modules/.bin/biome',
    'biome gate must win over transitive prettier',
  );
  // Detection read the gate (package.json) through the INJECTED RUNNER — not the local filesystem.
  assert.ok(
    calls.some((c) => c.command === 'cat' && c.args[0] === 'package.json'),
    'detection must read package.json via the runner, not local fs',
  );
  // prettier must never be invoked for a biome-gated repo, despite its binary being present.
  assert.ok(
    !calls.some((c) => c.command === 'node_modules/.bin/prettier' && c.args[0] === '--write'),
    'prettier must not format a biome-gated repo',
  );
});

test('detect (conflict case): script runs biome but a STRAY .prettierrc exists → biome (script overrides config)', async () => {
  const { run, calls } = fakeRunner({
    present: ['prettier', 'biome'],
    packageJson: JSON.stringify({ scripts: { format: 'biome format --write .' } }),
    configFiles: ['.prettierrc'], // stray prettier config that must NOT win over the script gate
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  assert.equal(
    fmtCall(calls)?.command,
    'node_modules/.bin/biome',
    'script-first precedence must beat config-file presence',
  );
});

test('detect (script names both): first-invoked formatter wins (prettier format + biome lint → prettier)', async () => {
  // A single script that formats with prettier then lints with biome must select prettier (it runs first),
  // not biome — the earliest-in-string match is the formatter actually applied to the tree.
  const prettierFirst = fakeRunner({
    present: ['prettier', 'biome'],
    packageJson: JSON.stringify({
      scripts: { 'format:check': 'prettier --check . && npm run lint:biome' },
    }),
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run: prettierFirst.run,
    readDir: readArtifacts,
  });
  assert.equal(fmtCall(prettierFirst.calls)?.command, 'node_modules/.bin/prettier');

  // Symmetric: biome named first → biome.
  const biomeFirst = fakeRunner({
    present: ['prettier', 'biome'],
    packageJson: JSON.stringify({
      scripts: { 'format:check': 'biome format . && prettier --check docs' },
    }),
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run: biomeFirst.run,
    readDir: readArtifacts,
  });
  assert.equal(fmtCall(biomeFirst.calls)?.command, 'node_modules/.bin/biome');
});

test('detect (script-first): prettier-gated repo → prettier', async () => {
  const { run, calls } = fakeRunner({
    present: ['prettier'],
    packageJson: JSON.stringify({ scripts: { format: 'prettier --write .' } }),
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  assert.equal(fmtCall(calls)?.command, 'node_modules/.bin/prettier');
});

test('detect (config-file fallback): no format script, biome.json present (+transitive prettier) → biome', async () => {
  const { run, calls } = fakeRunner({
    present: ['prettier', 'biome'],
    packageJson: JSON.stringify({ scripts: { test: 'node --test' } }), // no format/format:check signal
    configFiles: ['biome.json'],
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  assert.equal(fmtCall(calls)?.command, 'node_modules/.bin/biome');
  assert.ok(
    calls.some((c) => c.command === 'test' && c.args[1] === 'biome.json'),
    'config-file fallback must probe biome.json via the runner',
  );
});

test('detect (binary fallback): no script, no config → prettier binary presence (no regression)', async () => {
  // Mirrors the original "prettier present" case once script + config signals are both absent.
  const { run, calls } = fakeRunner({
    present: ['prettier'],
    packageJson: JSON.stringify({ name: 'consumer' }),
  });
  await formatGeneratedArtifacts({
    workItemDirAbs: '/clone/docs/tasks/task.1',
    workingDir: '/clone',
    run,
    readDir: readArtifacts,
  });
  assert.equal(fmtCall(calls)?.command, 'node_modules/.bin/prettier');
  // It actually reached the binary probe (the final fallback signal).
  assert.ok(
    calls.some((c) => c.command === 'node_modules/.bin/prettier' && c.args[0] === '--version'),
    'binary-presence fallback must run the --version probe',
  );
});
