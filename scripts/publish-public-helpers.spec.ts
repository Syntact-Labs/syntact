import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  deriveTagName,
  missingAllowlistEntries,
  unexpectedDivergence,
} from './publish-public-helpers.ts';

const CLI = fileURLToPath(new URL('./publish-public-helpers.ts', import.meta.url));

/** Run the CLI as `publish-public.sh` does. Returns { stdout, status }. */
function runCli(args: string[], stdin = ''): { stdout: string; status: number } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', CLI, ...args], {
      input: stdin,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { stdout, status: 0 };
  } catch (err) {
    const e = err as { stdout?: string; status?: number };
    return { stdout: e.stdout ?? '', status: e.status ?? 1 };
  }
}

/** Mirror of the bash-side extraction: filter by prefix, take the value column. */
function field(stdout: string, prefix: string): string[] {
  return stdout
    .split('\n')
    .filter((l) => l.startsWith(`${prefix}\t`))
    .map((l) => l.slice(prefix.length + 1));
}

// Unit coverage for the two pure functions `scripts/publish-public.sh` shells out to (task.133).
// The parts where the real risk lives — tag lifecycle vs `trap restore EXIT`, push ordering, and the
// collision aborts — are not extractable and are verified by the local-bare-repo integration script
// in the task's plan instead.

const WORKFLOWS = [
  '.github/workflows/harness.yml',
  '.github/workflows/e2e.yml',
  '.github/workflows/e2e-live.yml',
];

// --- deriveTagName -----------------------------------------------------------

test('deriveTagName: no explicit tag → snapshot-YYYY-MM-DD from the supplied date', () => {
  assert.equal(deriveTagName(undefined, '2026-07-18'), 'snapshot-2026-07-18');
});

test('deriveTagName: explicit tag wins over the derived default', () => {
  assert.equal(deriveTagName('v1.0.0', '2026-07-18'), 'v1.0.0');
});

test('deriveTagName: explicit tag is trimmed', () => {
  assert.equal(deriveTagName('  release-candidate  ', '2026-07-18'), 'release-candidate');
});

test('deriveTagName: empty --tag= throws rather than silently defaulting', () => {
  // Silently defaulting would hide an operator typo and quietly falsify the "publishing untagged is
  // impossible via any argument combination" success criterion. (review.2 I3)
  assert.throws(() => deriveTagName('', '2026-07-18'), /non-empty/);
});

test('deriveTagName: whitespace-only --tag= throws', () => {
  assert.throws(() => deriveTagName('   ', '2026-07-18'), /non-empty/);
});

test('deriveTagName: malformed date throws when deriving the default', () => {
  assert.throws(() => deriveTagName(undefined, '18-07-2026'), /YYYY-MM-DD/);
});

test('deriveTagName: malformed date is irrelevant when an explicit tag is given', () => {
  assert.equal(deriveTagName('milestone', 'not-a-date'), 'milestone');
});

// --- unexpectedDivergence ----------------------------------------------------

test('unexpectedDivergence: empty diff → nothing unexpected', () => {
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, []), []);
});

test('unexpectedDivergence: exactly the 3 private workflows → nothing unexpected', () => {
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, WORKFLOWS), []);
});

test('unexpectedDivergence: 3 workflows plus an extra path → the extra path is returned', () => {
  const actual = [...WORKFLOWS, 'coverage/lcov.info'];
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, actual), ['coverage/lcov.info']);
});

test('unexpectedDivergence: multiple extra paths are all returned, sorted', () => {
  const actual = [...WORKFLOWS, 'dist/bundle.js', 'coverage/lcov.info'];
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, actual), [
    'coverage/lcov.info',
    'dist/bundle.js',
  ]);
});

test('unexpectedDivergence: an unexpected SUBSET yields nothing unexpected', () => {
  // Only 2 of the 3 workflows diverged. Nothing private leaked, so this must not block —
  // it surfaces via missingAllowlistEntries as a warning instead. (review.2 Q1)
  const actual = WORKFLOWS.slice(0, 2);
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, actual), []);
});

test('unexpectedDivergence: blank lines and whitespace are ignored', () => {
  const actual = ['', '  ', ...WORKFLOWS, '   '];
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, actual), []);
});

test('unexpectedDivergence: duplicate paths are de-duplicated', () => {
  const actual = [...WORKFLOWS, 'dist/a.js', 'dist/a.js'];
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, actual), ['dist/a.js']);
});

test('unexpectedDivergence: an empty allowlist flags every diverging path', () => {
  // Guards the `grep -vxF -f` edge the plan warns about, where an empty pattern file matches nothing.
  assert.deepEqual(unexpectedDivergence([], ['a.txt', 'b.txt']), ['a.txt', 'b.txt']);
});

test('unexpectedDivergence: a path containing spaces survives intact', () => {
  assert.deepEqual(unexpectedDivergence(WORKFLOWS, [...WORKFLOWS, 'docs/my notes.md']), [
    'docs/my notes.md',
  ]);
});

// --- missingAllowlistEntries -------------------------------------------------

test('missingAllowlistEntries: exactly the 3 workflows → nothing missing', () => {
  assert.deepEqual(missingAllowlistEntries(WORKFLOWS, WORKFLOWS), []);
});

test('missingAllowlistEntries: a subset diff reports the absent allowlist entries', () => {
  const actual = WORKFLOWS.slice(0, 2);
  assert.deepEqual(missingAllowlistEntries(WORKFLOWS, actual), ['.github/workflows/e2e-live.yml']);
});

test('missingAllowlistEntries: an empty diff reports every allowlist entry, sorted', () => {
  assert.deepEqual(missingAllowlistEntries(WORKFLOWS, []), [
    '.github/workflows/e2e-live.yml',
    '.github/workflows/e2e.yml',
    '.github/workflows/harness.yml',
  ]);
});

test('missingAllowlistEntries: extra paths in the diff do not count as missing', () => {
  const actual = [...WORKFLOWS, 'dist/bundle.js'];
  assert.deepEqual(missingAllowlistEntries(WORKFLOWS, actual), []);
});

// --- CLI contract ------------------------------------------------------------
// This is the surface `scripts/publish-public.sh` actually consumes. It is covered by
// subprocess tests rather than by calling main() directly because the prefix-tagged
// output format is the whole point: a `node` shim can print banner text to stdout before
// the process runs (nvm's lazy loader does exactly this, ~8.7 KB), so the caller must be
// able to recover its values by prefix from a polluted stream. A test that bypassed the
// process boundary could not demonstrate that.

test('CLI derive-tag: emits a TAG-prefixed line, not a bare value', () => {
  const { stdout, status } = runCli(['derive-tag', '2026-07-18']);
  assert.equal(status, 0);
  assert.deepEqual(field(stdout, 'TAG'), ['snapshot-2026-07-18']);
});

test('CLI derive-tag: explicit tag wins', () => {
  const { stdout, status } = runCli(['derive-tag', '2026-07-18', 'v2.1.0']);
  assert.equal(status, 0);
  assert.deepEqual(field(stdout, 'TAG'), ['v2.1.0']);
});

test('CLI derive-tag: prefix extraction survives banner noise on stdout', () => {
  // Simulates the nvm-shim case: prepend junk and confirm the documented bash-side
  // extraction still recovers exactly the tag.
  const { stdout } = runCli(['derive-tag', '2026-07-18']);
  const polluted = `Node Version Manager (v0.40.0)\nUsage:\n  nvm --help\n${stdout}`;
  assert.deepEqual(field(polluted, 'TAG'), ['snapshot-2026-07-18']);
});

test('CLI derive-tag: empty --tag= value exits 2', () => {
  const { status } = runCli(['derive-tag', '2026-07-18', '']);
  assert.equal(status, 2);
});

test('CLI derive-tag: missing today argument exits 2', () => {
  const { status } = runCli(['derive-tag']);
  assert.equal(status, 2);
});

test('CLI divergence: clean snapshot emits no UNEXPECTED and no MISSING lines', () => {
  const { stdout, status } = runCli(
    ['divergence', WORKFLOWS.join(',')],
    `${WORKFLOWS.join('\n')}\n`,
  );
  assert.equal(status, 0);
  assert.deepEqual(field(stdout, 'UNEXPECTED'), []);
  assert.deepEqual(field(stdout, 'MISSING'), []);
});

test('CLI divergence: contamination is reported as UNEXPECTED', () => {
  const stdin = `${[...WORKFLOWS, 'coverage/lcov.info'].join('\n')}\n`;
  const { stdout, status } = runCli(['divergence', WORKFLOWS.join(',')], stdin);
  assert.equal(status, 0);
  assert.deepEqual(field(stdout, 'UNEXPECTED'), ['coverage/lcov.info']);
  assert.deepEqual(field(stdout, 'MISSING'), []);
});

test('CLI divergence: a stale allowlist entry is reported as MISSING, not UNEXPECTED', () => {
  const stdin = `${WORKFLOWS.slice(0, 2).join('\n')}\n`;
  const { stdout, status } = runCli(['divergence', WORKFLOWS.join(',')], stdin);
  assert.equal(status, 0);
  assert.deepEqual(field(stdout, 'UNEXPECTED'), []);
  assert.deepEqual(field(stdout, 'MISSING'), ['.github/workflows/e2e-live.yml']);
});

test('CLI divergence: empty stdin yields every allowlist entry as MISSING', () => {
  const { stdout, status } = runCli(['divergence', WORKFLOWS.join(',')], '');
  assert.equal(status, 0);
  assert.equal(field(stdout, 'MISSING').length, 3);
  assert.deepEqual(field(stdout, 'UNEXPECTED'), []);
});

test('CLI divergence: missing expected-csv argument exits 2', () => {
  const { status } = runCli(['divergence']);
  assert.equal(status, 2);
});

test('CLI: an unknown command exits 2', () => {
  const { status } = runCli(['frobnicate']);
  assert.equal(status, 2);
});

test('CLI: no command at all exits 2', () => {
  const { status } = runCli([]);
  assert.equal(status, 2);
});
