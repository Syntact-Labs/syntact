import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bootstrapReport,
  appendGitLedgerRow,
  appendExcludedUntracked,
  finaliseReport,
  assertReportFinalised,
} from './implementation-report.ts';

// task.20 — Git Ledger + Out-of-Scope append helpers. The module is relative-import-free and all I/O is
// injectable, so this spec runs under `node --experimental-strip-types --test` (project memory:
// test-runner-strip-types-constraints) via the in-memory filesystem seam below.

/** In-memory filesystem seam so the spec runs without touching disk. */
function memFs(initial: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(initial));
  return {
    files,
    read: (f: string) => {
      const v = files.get(f);
      if (v === undefined) throw new Error(`memFs: no such file ${f}`);
      return v;
    },
    write: (f: string, c: string) => {
      files.set(f, c);
    },
    exists: (f: string) => files.has(f),
  };
}

/** Bootstrap a fresh report into the seam and return [path, fs]. */
function freshReport() {
  const fs = memFs();
  const path = bootstrapReport({
    storyDirAbs: '/clone/task.20',
    epicId: '20',
    storyId: '0',
    reportStem: 'task.20',
    startedAt: '2026-06-20T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
  });
  return { path, fs };
}

// ── appendGitLedgerRow ───────────────────────────────────────────────────────────────────────

test('appendGitLedgerRow bootstraps `## Git Ledger` on first write and the row IS present', () => {
  const { path, fs } = freshReport();
  assert.doesNotMatch(fs.files.get(path)!, /## Git Ledger/); // skeleton has no ledger section

  appendGitLedgerRow({
    reportPath: path,
    stage: 'create-pr',
    commitHash: 'abc123def456',
    pushed: true,
    read: fs.read,
    write: fs.write,
  });

  const content = fs.files.get(path)!;
  // Guards the silently-empty-ledger failure mode: both the heading AND the row must be present.
  assert.match(content, /## Git Ledger/);
  assert.match(content, /- create-pr — `abc123def` — pushed/);
});

test('appendGitLedgerRow renders the cycle label and the no-op push wording', () => {
  const { path, fs } = freshReport();
  appendGitLedgerRow({
    reportPath: path,
    stage: 'qa-fix',
    cycle: 2,
    commitHash: 'deadbeefcafe',
    pushed: false,
    read: fs.read,
    write: fs.write,
  });
  assert.match(
    fs.files.get(path)!,
    /- qa-fix \(cycle 2\) — `deadbeefc` — no-op \(already pushed\)/,
  );
});

test('appendGitLedgerRow appends subsequent rows under the single bootstrapped heading', () => {
  const { path, fs } = freshReport();
  appendGitLedgerRow({
    reportPath: path,
    stage: 'create-pr',
    commitHash: 'aaaaaaaaaaaa',
    pushed: true,
    read: fs.read,
    write: fs.write,
  });
  appendGitLedgerRow({
    reportPath: path,
    stage: 'qa-fix',
    cycle: 1,
    commitHash: 'bbbbbbbbbbbb',
    pushed: true,
    read: fs.read,
    write: fs.write,
  });
  const content = fs.files.get(path)!;
  assert.equal((content.match(/## Git Ledger/g) ?? []).length, 1); // one heading, not two
  assert.match(content, /- create-pr — `aaaaaaaaa` — pushed/);
  assert.match(content, /- qa-fix \(cycle 1\) — `bbbbbbbbb` — pushed/);
});

test('appendGitLedgerRow is idempotent on re-append (resume re-running a stage)', () => {
  const { path, fs } = freshReport();
  const args = {
    reportPath: path,
    stage: 'create-pr',
    commitHash: 'abc123def456',
    pushed: true,
    read: fs.read,
    write: fs.write,
  };
  appendGitLedgerRow(args);
  appendGitLedgerRow(args); // resume — identical row
  const rows = (fs.files.get(path)!.match(/- create-pr — `abc123def` — pushed/g) ?? []).length;
  assert.equal(rows, 1); // not duplicated
});

// ── appendExcludedUntracked ──────────────────────────────────────────────────────────────────

test('appendExcludedUntracked is a no-op on empty paths (section never materialises)', () => {
  const { path, fs } = freshReport();
  const before = fs.files.get(path)!;
  appendExcludedUntracked({
    reportPath: path,
    stage: 'commit',
    paths: [],
    read: fs.read,
    write: fs.write,
  });
  assert.equal(fs.files.get(path)!, before); // untouched — no `## Out-of-Scope` section
  assert.doesNotMatch(fs.files.get(path)!, /## Out-of-Scope/);
});

test('appendExcludedUntracked bootstraps the section and lists each path with its stage', () => {
  const { path, fs } = freshReport();
  appendExcludedUntracked({
    reportPath: path,
    stage: 'create-pr',
    paths: ['tmp/scratch.log', 'notes/extra.md'],
    read: fs.read,
    write: fs.write,
  });
  const content = fs.files.get(path)!;
  assert.match(content, /## Out-of-Scope \(not committed\)/);
  assert.match(content, /- \[create-pr\] `tmp\/scratch\.log`/);
  assert.match(content, /- \[create-pr\] `notes\/extra\.md`/);
});

test('appendExcludedUntracked does not duplicate rows already recorded (resume)', () => {
  const { path, fs } = freshReport();
  const args = {
    reportPath: path,
    stage: 'commit',
    paths: ['tmp/scratch.log'],
    read: fs.read,
    write: fs.write,
  };
  appendExcludedUntracked(args);
  appendExcludedUntracked(args);
  const rows = (fs.files.get(path)!.match(/- \[commit\] `tmp\/scratch\.log`/g) ?? []).length;
  assert.equal(rows, 1);
});

// ── byte-equivalence / completion-gate invisibility ───────────────────────────────────────────

test('a Git Ledger is invisible to assertReportFinalised (completion gate still passes)', () => {
  const { path, fs } = freshReport();
  finaliseReport({
    reportPath: path,
    finalStatus: 'Completed',
    finishedAt: '2026-06-20T01:00:00Z',
    read: fs.read,
    write: fs.write,
  });
  assert.deepEqual(assertReportFinalised(fs.files.get(path)!), []); // clean finalisation

  appendGitLedgerRow({
    reportPath: path,
    stage: 'create-pr',
    commitHash: 'abc123def456',
    pushed: true,
    read: fs.read,
    write: fs.write,
  });
  // The new section keys on none of Finished / Final Status / Pipeline Progress — gate still passes.
  assert.deepEqual(assertReportFinalised(fs.files.get(path)!), []);
});

test('a clean run writes neither section — report stays byte-equivalent to the skeleton', () => {
  const { path, fs } = freshReport();
  const skeleton = fs.files.get(path)!;
  // No push captured, no exclusions → the only "write" is an empty-paths exclusion no-op.
  appendExcludedUntracked({
    reportPath: path,
    stage: 'commit',
    paths: [],
    read: fs.read,
    write: fs.write,
  });
  assert.equal(fs.files.get(path)!, skeleton); // sections only appear when written
  assert.doesNotMatch(fs.files.get(path)!, /## Git Ledger|## Out-of-Scope/);
});
