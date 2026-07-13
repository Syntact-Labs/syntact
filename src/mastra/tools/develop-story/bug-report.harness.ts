/**
 * Verification harness for Task 3 — QA bug-report artifact parity (fixes F2).
 *
 * NOT a `.spec.ts` (it drives the PRODUCTION bug-report helpers against a REAL temp story dir on disk,
 * end-to-end and OFFLINE, rather than the injected-I/O unit specs). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/tools/develop-story/bug-report.harness.ts
 *
 * No QA-cycle *workflow* harness exists today (only resume-gate / resume-run / file-edit-tools), so this
 * focused harness exercises the exact production seam the QA loop wires in — `upsertBugReports` (create +
 * ID-keyed idempotent re-cycle) and `openBugReports` → the `qaFixAgent` prompt `bugBlock` — plus the
 * resume contract (`verifyArtifacts` surfaces the `bug` arm). It mirrors the step's own assembly so the
 * harness is a faithful proxy for the cycle without mocking the agents.
 *
 *   - IV1: a CONCERNS gate with HIGH+MEDIUM+LOW issues writes exactly two `.bug.N.*.md` files (LOW skipped),
 *          named per the CR6 canon, each carrying its `qa-issue-id` marker.
 *   - IV2: a second cycle re-surfacing the SAME ids updates in place — file count unchanged, content refreshed.
 *   - IV3: a new id in a later cycle allocates the next sequential number (no reuse).
 *   - IV4: openBugReports returns New/Reopened contents and excludes Closed; the assembled qaFix prompt
 *          contains the bug contents, and is byte-identical to HEAD when there are no open bugs.
 *   - IV5: verifyArtifacts reports the `bug` arm (count/latest/files) so a resume re-verifies them.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { upsertBugReports, openBugReports } from '../../tools/develop-story/bug-report';
import { verifyArtifacts } from '../../tools/develop-story/artifacts';
import type { QaGate } from '../../agents/shared/qa-gate-output';

type Issue = QaGate['top_issues'][number];

const EPIC = '11';
const STORY = '4';

const issue = (over: Partial<Issue> & Pick<Issue, 'id' | 'severity'>): Issue => ({
  finding: 'placeholder finding',
  suggested_action: 'placeholder action',
  suggested_owner: 'dev',
  ...over,
});

const bugFiles = (dir: string): string[] =>
  readdirSync(dir)
    .filter((n) => new RegExp(`^story\\.${EPIC}\\.${STORY}\\.bug\\.\\d+\\..+\\.md$`).test(n))
    .sort();

/** Replicate the qa-loop-body-step Step 8 bugBlock assembly (Phase 3) — keep in sync with the step. */
function assembleFixPrompt(storyDirAbs: string): string {
  const openBugs = openBugReports({ storyDirAbs, epic: EPIC, story: STORY });
  const bugBlock = openBugs.length
    ? `\n## Open Bug Reports\n${openBugs.join('\n\n---\n\n')}\n`
    : '';
  return `Apply fixes for the QA gate 'CONCERNS' (cycle 1).\n\n<story text>${bugBlock}`;
}

function main() {
  const storyDirAbs = mkdtempSync(path.join(os.tmpdir(), 'task3-bugreport-'));

  // ── IV1: cycle 1 — HIGH+MEDIUM created, LOW skipped, named per canon, marker present ──
  const cycle1 = upsertBugReports({
    storyDirAbs,
    epic: EPIC,
    story: STORY,
    issues: [
      issue({ id: 'SEC-1', severity: 'high', finding: 'JWT signature not verified' }),
      issue({ id: 'PERF-2', severity: 'medium', finding: 'N+1 query in the loop' }),
      issue({ id: 'DOC-3', severity: 'low', finding: 'missing jsdoc' }),
    ],
  });
  assert.equal(cycle1.created.length, 2, 'IV1: two bug files created (HIGH+MEDIUM)');
  assert.equal(cycle1.updated.length, 0, 'IV1: nothing updated on first cycle');
  const files = bugFiles(storyDirAbs);
  assert.equal(files.length, 2, 'IV1: exactly two .bug files on disk; LOW skipped');
  assert.ok(files[0].startsWith(`story.${EPIC}.${STORY}.bug.1.`), 'IV1: first bug is .bug.1');
  assert.ok(files[1].startsWith(`story.${EPIC}.${STORY}.bug.2.`), 'IV1: second bug is .bug.2');
  for (const f of files) {
    assert.match(
      readFileSync(path.join(storyDirAbs, f), 'utf8'),
      /<!-- qa-issue-id: \S+ -->/,
      'IV1: marker present',
    );
  }

  // ── IV2: cycle 2 — SAME ids re-surface → update in place, count unchanged, content refreshed ──
  const cycle2 = upsertBugReports({
    storyDirAbs,
    epic: EPIC,
    story: STORY,
    issues: [
      issue({
        id: 'SEC-1',
        severity: 'high',
        finding: 'JWT signature STILL not verified (cycle 2)',
      }),
      issue({ id: 'PERF-2', severity: 'medium', finding: 'N+1 query in the loop' }),
    ],
  });
  assert.equal(cycle2.created.length, 0, 'IV2: no new files on re-surface');
  assert.equal(cycle2.updated.length, 2, 'IV2: both existing files updated in place');
  assert.equal(bugFiles(storyDirAbs).length, 2, 'IV2: file count unchanged (no duplicates)');
  const sec1File = bugFiles(storyDirAbs).find((f) =>
    readFileSync(path.join(storyDirAbs, f), 'utf8').includes('qa-issue-id: SEC-1'),
  )!;
  assert.match(
    readFileSync(path.join(storyDirAbs, sec1File), 'utf8'),
    /cycle 2/,
    'IV2: SEC-1 content refreshed',
  );

  // ── IV3: cycle 3 — a NEW id allocates the next sequential number (no reuse) ──
  const cycle3 = upsertBugReports({
    storyDirAbs,
    epic: EPIC,
    story: STORY,
    issues: [issue({ id: 'REL-4', severity: 'high', finding: 'flaky retry path' })],
  });
  assert.equal(cycle3.created.length, 1, 'IV3: one new file for the new id');
  assert.ok(cycle3.created[0].startsWith(`story.${EPIC}.${STORY}.bug.3.`), 'IV3: next number is 3');
  assert.equal(bugFiles(storyDirAbs).length, 3, 'IV3: three bug files total');

  // ── IV4: injection — open bugs land in the fix prompt; Closed excluded; empty ⇒ HEAD-identical ──
  const promptWithBugs = assembleFixPrompt(storyDirAbs);
  assert.match(promptWithBugs, /## Open Bug Reports/, 'IV4: bugBlock header injected');
  assert.match(promptWithBugs, /qa-issue-id: SEC-1/, 'IV4: open bug contents present in prompt');
  assert.match(promptWithBugs, /qa-issue-id: REL-4/, 'IV4: all open bugs present');

  // Close one bug on disk → openBugReports must exclude it.
  const closed = readFileSync(path.join(storyDirAbs, sec1File), 'utf8').replace(
    '**Status**: 🆕 New',
    '**Status**: ✅ Closed',
  );
  writeFileSync(path.join(storyDirAbs, sec1File), closed);
  const openAfterClose = openBugReports({ storyDirAbs, epic: EPIC, story: STORY });
  assert.equal(openAfterClose.length, 2, 'IV4: Closed bug excluded from open set');
  assert.ok(
    !openAfterClose.some((c) => c.includes('qa-issue-id: SEC-1')),
    'IV4: SEC-1 (Closed) not injected',
  );

  // Empty story dir ⇒ no bugBlock ⇒ prompt byte-identical to the no-bug HEAD path.
  const emptyDir = mkdtempSync(path.join(os.tmpdir(), 'task3-empty-'));
  const headPrompt = assembleFixPrompt(emptyDir);
  assert.equal(
    headPrompt,
    `Apply fixes for the QA gate 'CONCERNS' (cycle 1).\n\n<story text>`,
    'IV4: no open bugs ⇒ HEAD-identical prompt',
  );
  rmSync(emptyDir, { recursive: true, force: true });

  // ── IV5: resume contract — verifyArtifacts surfaces the bug arm ──
  const report = verifyArtifacts({ storyDirAbs, epic: EPIC, story: STORY });
  assert.ok(report.bug.exists, 'IV5: bug artifact reported as existing');
  assert.equal(report.bug.count, 3, 'IV5: bug count matches disk');
  assert.equal(report.bug.latestNum, 3, 'IV5: latest bug number is 3');
  assert.equal(report.bug.files.length, 3, 'IV5: all three bug files enumerated');

  rmSync(storyDirAbs, { recursive: true, force: true });
  console.log('✅ Task 3 bug-report harness: IV1–IV5 passed (real fs, offline)');
}

// This harness lives under `src/mastra/tools/**`, which `mastra dev` globs for tool auto-discovery
// and EVALUATES at server startup — which would self-run this harness on every dev boot. Only execute
// when actually invoked as a harness: run directly via `tsx <file>.harness.ts` (argv[1] is this file)
// or via `npm run harness` (node --test runs each file in its own process with --test-* execArgv).
// When the Mastra bundler imports the module, neither holds, so `main()` is skipped. [harness convention]
const isHarnessRun =
  process.argv[1]?.endsWith('.harness.ts') === true ||
  process.execArgv.some((a) => a.startsWith('--test'));
if (isHarnessRun) {
  try {
    main();
  } catch (err) {
    console.error('❌ Task 3 bug-report harness FAILED:', err);
    process.exitCode = 1;
  }
}
