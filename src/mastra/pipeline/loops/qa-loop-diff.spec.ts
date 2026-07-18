import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
// `.ts` extension REQUIRED under the strip-types runner (`node --experimental-strip-types`): the native
// ESM resolver does not add extensions. Matches `qa-loop-check.spec.ts`. The pure module imports only
// `node:path`, so this spec loads without `@mastra/core` (task.19 strip-types constraint).
import { buildDiffPathspecs } from './qa-loop-diff.ts';

// ─────────────────────────── Pure unit tests — buildDiffPathspecs ───────────────────────────

test('default (no excludePaths) → ["."] — byte-equivalent to the original whole-tree diff (CR1)', () => {
  assert.deepEqual(buildDiffPathspecs('/repo'), ['.']);
  assert.deepEqual(buildDiffPathspecs('/repo', []), ['.']);
});

test('absolute exclude path inside workingDir → workingDir-relative :(exclude) pathspec', () => {
  assert.deepEqual(buildDiffPathspecs('/repo', ['/repo/docs/tasks/task.19/task.19.md']), [
    '.',
    ':(exclude)docs/tasks/task.19/task.19.md',
  ]);
});

test('relative exclude path is passed through unchanged', () => {
  assert.deepEqual(buildDiffPathspecs('/repo', ['docs/tasks/task.19/report.md']), [
    '.',
    ':(exclude)docs/tasks/task.19/report.md',
  ]);
});

test('multiple excludes (doc + report) both appear, order preserved', () => {
  assert.deepEqual(buildDiffPathspecs('/repo', ['/repo/doc.md', '/repo/report.md']), [
    '.',
    ':(exclude)doc.md',
    ':(exclude)report.md',
  ]);
});

test('undefined / empty-string excludes are dropped (handles optional reportPath)', () => {
  assert.deepEqual(buildDiffPathspecs('/repo', [undefined, '', '/repo/doc.md']), [
    '.',
    ':(exclude)doc.md',
  ]);
});

test('a path that escapes workingDir is dropped (pathspec outside `-- .` is meaningless)', () => {
  assert.deepEqual(buildDiffPathspecs('/repo', ['/other/doc.md']), ['.']);
});

test('a path equal to workingDir is dropped (relative form is empty)', () => {
  assert.deepEqual(buildDiffPathspecs('/repo', ['/repo']), ['.']);
});

test('a work-item DIRECTORY exclude produces a dir pathspec (excludes everything beneath it)', () => {
  // Step 8b excludes the whole work-item dir (storyDirAbs), not just the doc + report.
  assert.deepEqual(buildDiffPathspecs('/repo', ['/repo/docs/tasks/task.19']), [
    '.',
    ':(exclude)docs/tasks/task.19',
  ]);
});

// ───────────────── Real-git integration — proves the exclusion the QA loop relies on ─────────────────
// Replicates the exact command the step runs: `git diff HEAD -- <buildDiffPathspecs(...)>`. This is the
// ground-truth (NFR9) behaviour behind the post-qa-fix Step 8b "unfixable" check (task.19):
//   • qa-fix edited a source file  → excluded diff is NON-empty → loop proceeds (case a)
//   • qa-fix edited nothing (only the doc + report are dirty from Step 7 / report writes) → excluded diff
//     is EMPTY → "qa-fix produced no changes — unfixable" HALT fires (case b)

function git(repo: string, args: string[]): string {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
}

function makeRepo(): string {
  const repo = mkdtempSync(path.join(tmpdir(), 'qa-loop-diff-'));
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.email', 'test@example.com']);
  git(repo, ['config', 'user.name', 'Test']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
  mkdirSync(path.join(repo, 'docs'), { recursive: true });
  mkdirSync(path.join(repo, 'src'), { recursive: true });
  writeFileSync(path.join(repo, 'docs', 'task.md'), 'status: "Ready for Review"\n');
  writeFileSync(path.join(repo, 'docs', 'report.md'), '# report\n');
  writeFileSync(path.join(repo, 'src', 'feature.ts'), 'export const x = 1;\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-q', '-m', 'baseline']);
  return repo;
}

function excludedDiffIsEmpty(repo: string, docAbs: string, reportAbs: string): boolean {
  const out = git(repo, ['diff', 'HEAD', '--', ...buildDiffPathspecs(repo, [docAbs, reportAbs])]);
  return out.trim().length === 0;
}

test('case (b) — only doc + report dirtied (no qa-fix edit) → excluded diff EMPTY → would HALT unfixable', () => {
  const repo = makeRepo();
  try {
    const docAbs = path.join(repo, 'docs', 'task.md');
    const reportAbs = path.join(repo, 'docs', 'report.md');
    // Simulate Step 7 (status backward-edge dirties the doc) + a report append — but NO qa-fix source edit.
    writeFileSync(docAbs, 'status: "In Progress"\n');
    writeFileSync(reportAbs, '# report\n- qa cycle 1\n');
    // Sanity: a WHOLE-TREE diff IS dirty here — this is exactly why the pre-fix / unscoped check was wrong.
    assert.ok(
      git(repo, ['diff', 'HEAD', '--', '.']).trim().length > 0,
      'whole-tree diff should be dirty',
    );
    // The doc+report-excluded diff is empty → the post-qa-fix check correctly sees "no fix produced".
    assert.equal(excludedDiffIsEmpty(repo, docAbs, reportAbs), true);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test('case (a) — qa-fix edits a source file → excluded diff NON-empty → loop proceeds', () => {
  const repo = makeRepo();
  try {
    const docAbs = path.join(repo, 'docs', 'task.md');
    const reportAbs = path.join(repo, 'docs', 'report.md');
    // Step 7 dirties the doc, report appended, AND qa-fix edits a tracked source file.
    writeFileSync(docAbs, 'status: "In Progress"\n');
    writeFileSync(reportAbs, '# report\n- qa cycle 1\n');
    writeFileSync(path.join(repo, 'src', 'feature.ts'), 'export const x = 2; // qa-fix\n');
    assert.equal(excludedDiffIsEmpty(repo, docAbs, reportAbs), false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test('relative exclude paths work against real git too (reportPath may arrive workingDir-relative)', () => {
  const repo = makeRepo();
  try {
    writeFileSync(path.join(repo, 'docs', 'task.md'), 'status: "In Progress"\n');
    // Pass the doc as a workingDir-relative path (not absolute) — git resolves it relative to cwd=repo.
    const out = git(repo, ['diff', 'HEAD', '--', ...buildDiffPathspecs(repo, ['docs/task.md'])]);
    assert.equal(out.trim().length, 0);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

// ── Later-cycle bug-report masking edge (task.19 follow-up) ──
// On cycle ≥2 the work-item dir holds a *tracked* bug report (committed in an earlier cycle's Step 9). If
// `upsertBugReports` rewrites it before qa-fix, a doc+report-only exclude would still see that diff and
// mask a no-op fix. Step 8b excludes the WHOLE work-item dir, so a tracked bug-report rewrite is ignored
// too — the no-op HALT still fires. `qaFixAgent` edits only source/test files OUTSIDE the dir, so a real
// fix is still detected.

function makeRepoWithWorkItemDir(): { repo: string; wiDirAbs: string } {
  const repo = mkdtempSync(path.join(tmpdir(), 'qa-loop-diff-wi-'));
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.email', 'test@example.com']);
  git(repo, ['config', 'user.name', 'Test']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
  const wiDirAbs = path.join(repo, 'docs', 'tasks', 'task.19');
  mkdirSync(wiDirAbs, { recursive: true });
  mkdirSync(path.join(repo, 'src'), { recursive: true });
  writeFileSync(path.join(wiDirAbs, 'task.19.md'), 'status: "Ready for Review"\n');
  writeFileSync(path.join(wiDirAbs, 'task.19.implementation.1.md'), '# report\n');
  // A bug report committed in an earlier cycle — now TRACKED.
  writeFileSync(path.join(wiDirAbs, 'task.19.bug.1.flaky.md'), '# bug 1\nstatus: New\n');
  writeFileSync(path.join(repo, 'src', 'feature.ts'), 'export const x = 1;\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-q', '-m', 'baseline + cycle-1 bug report']);
  return { repo, wiDirAbs };
}

function dirExcludedDiffIsEmpty(repo: string, wiDirAbs: string): boolean {
  const out = git(repo, ['diff', 'HEAD', '--', ...buildDiffPathspecs(repo, [wiDirAbs])]);
  return out.trim().length === 0;
}

test('later-cycle (b) — tracked bug report + doc rewritten, no qa-fix edit → dir-excluded diff EMPTY → HALT', () => {
  const { repo, wiDirAbs } = makeRepoWithWorkItemDir();
  try {
    // Step 7 dirties the doc AND upsertBugReports rewrites the tracked bug report — but NO source edit.
    writeFileSync(path.join(wiDirAbs, 'task.19.md'), 'status: "In Progress"\n');
    writeFileSync(path.join(wiDirAbs, 'task.19.bug.1.flaky.md'), '# bug 1\nstatus: Reopened\n');
    // Whole-tree diff is dirty (the bug-report rewrite) — a doc+report-only exclude would mask the no-op.
    assert.ok(
      git(repo, ['diff', 'HEAD', '--', '.']).trim().length > 0,
      'whole-tree diff should be dirty',
    );
    // Excluding the whole work-item dir correctly sees "no fix produced" → HALT fires.
    assert.equal(dirExcludedDiffIsEmpty(repo, wiDirAbs), true);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test('later-cycle (a) — qa-fix edits a source file → dir-excluded diff NON-empty → loop proceeds', () => {
  const { repo, wiDirAbs } = makeRepoWithWorkItemDir();
  try {
    writeFileSync(path.join(wiDirAbs, 'task.19.md'), 'status: "In Progress"\n');
    writeFileSync(path.join(wiDirAbs, 'task.19.bug.1.flaky.md'), '# bug 1\nstatus: Reopened\n');
    writeFileSync(path.join(repo, 'src', 'feature.ts'), 'export const x = 2; // qa-fix\n');
    assert.equal(dirExcludedDiffIsEmpty(repo, wiDirAbs), false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
