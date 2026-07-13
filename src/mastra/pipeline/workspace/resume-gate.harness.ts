/**
 * Verification harness for Story 11.3 — resume-detector + artifact re-verification gate (IV1–IV4).
 *
 * NOT part of the spine and NOT a `.spec.ts` (it imports modules outside the strip-types-safe set and
 * drives real git/filesystem fixtures). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipeline/workspace/resume-gate.harness.ts
 *
 * It exercises the PRODUCTION gate-decision functions and the PRODUCTION commit-stage re-entry helpers
 * against REAL artifact directories and REAL git trees — the deterministic, model-free substance of the
 * story's harness-level Integration Verifications:
 *   - IV1: deleting a completed stage's proof artifact flips that stage to `verified:false` (→ re-run)
 *          while the surviving stages stay verified — `verifyArtifacts` + `verifyStages` on a real dir.
 *   - IV2: a preserved-halt snapshot (`terminalReason:'halt'`) is offered as resume-from-halt-step
 *          (`resolveResumeChoice`), and is NOT treated as a fresh run (`isFreshRun === false`).
 *   - IV3: an externally-edited completed-stage artifact changes on disk (the delta ground truth) yet
 *          does NOT enter the HALT decision — deltas are warnings, only agent blockers + earlier-stage
 *          failed proofs HALT (`earlierStageBlockers`).
 *   - IV4: commit-stage re-entry on a real tree — committed-but-unpushed → `pushExisting` pushes the
 *          existing HEAD (no new commit); committed-and-pushed → `resolveHead` no-op (same hash).
 *
 * The one path this harness does NOT drive is the live `resumeDetectorAgent.generate()` Gemini call
 * inside the real gate step (the agent is imported directly, not injectable) — that remains a manual
 * smoke check against a configured model env. Everything here is deterministic and offline.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, unlinkSync, statSync, utimesSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyArtifacts } from '../../tools/develop-story/artifacts';
import { readStoryStatus } from '../../tools/develop-story/story-status';
import {
  verifyStages,
  earlierStageBlockers,
  isFreshRun,
  resolveResumeChoice,
  resumedQaCycle,
} from '../gates/resume-gate-decision';
import {
  stageChanges,
  commitAndPush,
  hasUncommittedChanges,
  hasUnpushedCommits,
  pushExisting,
  resolveHead,
} from '../tools/commit';

const EPIC = '7';
const STORY = '3';
const BRANCH = 'feature/story.7.3.resume-gate-harness';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-resume-gate-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

/** Seed a real story directory with the CR6-named completion artifacts + a story file. */
function seedStoryDir(status: string): string {
  const dir = path.join(tmpRoot, 'story-dir');
  execFileSync('mkdir', ['-p', dir]);
  const write = (name: string, body: string) => writeFileSync(path.join(dir, name), body);
  write(`story.${EPIC}.${STORY}.resume-gate-harness.md`, `---\nstatus: ${status}\n---\n# Story\n`);
  write(`story.${EPIC}.${STORY}.review.1.x.md`, '# review\n');
  write(`story.${EPIC}.${STORY}.qa.2.x.md`, '# qa cycle 2\n');
  write(`story.${EPIC}.${STORY}.gate.2.x.yml`, 'gate: PASS\n');
  write(`story.${EPIC}.${STORY}.dod.1.x.md`, '# dod\n');
  return dir;
}

/** A real git repo with a bare `origin` remote and BRANCH checked out (mirrors commit.spec.ts). */
function seedGitTreeWithOrigin(): { dir: string; origin: string } {
  const origin = path.join(tmpRoot, 'origin.git');
  execFileSync('git', ['init', '-q', '--bare', origin]);
  const dir = path.join(tmpRoot, 'work-tree');
  execFileSync('git', ['init', '-q', '-b', BRANCH, dir]);
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  g(['commit', '-q', '--allow-empty', '-m', 'init']);
  g(['remote', 'add', 'origin', origin]);
  g(['push', '-q', 'origin', `HEAD:${BRANCH}`]);
  return { dir, origin };
}

const show = (dir: string, args: string[]) =>
  execFileSync('git', args, { cwd: dir }).toString().trim();

async function main(): Promise<void> {
  // ── IV1: a deleted proof artifact forces that stage to re-run; others stay verified ──
  const storyDir = seedStoryDir('Ready for Review');
  const storyFile = path.join(storyDir, `story.${EPIC}.${STORY}.resume-gate-harness.md`);
  const status = readStoryStatus({ storyFileAbs: storyFile }).canonicalStatus;
  assert.equal(status, 'ready-for-review', `unexpected canonical status: ${status}`);

  const before = verifyArtifacts({ storyDirAbs: storyDir, epic: EPIC, story: STORY });
  const verdictsBefore = verifyStages({
    canonicalStatus: status,
    artifacts: before,
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: false,
  });
  const stage2Before = verdictsBefore.find((v) => v.stage === 2);
  assert.equal(
    stage2Before?.verified,
    true,
    'IV1: stage 2 should be verified before deletion (review present + status promoted)',
  );
  assert.equal(
    resumedQaCycle(before),
    2,
    'IV1: QA cycle should reconstruct to 2 from gate.2/qa.2 (CR6)',
  );

  // Delete the review report → stage 2 proof now fails → that idempotent stage must re-run.
  unlinkSync(path.join(storyDir, `story.${EPIC}.${STORY}.review.1.x.md`));
  const after = verifyArtifacts({ storyDirAbs: storyDir, epic: EPIC, story: STORY });
  const verdictsAfter = verifyStages({
    canonicalStatus: status,
    artifacts: after,
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: false,
  });
  assert.equal(after.review.exists, false, 'IV1: review artifact should be gone after deletion');
  assert.equal(
    verdictsAfter.find((v) => v.stage === 2)?.verified,
    false,
    'IV1: deleting the review proof must flip stage 2 to unverified (forces re-run)',
  );
  // The qa stage proof (qa.2 + gate.2) is untouched → still verified.
  assert.equal(
    verdictsAfter.find((v) => v.stage === 5)?.verified,
    true,
    'IV1: an unrelated stage must stay verified after the deletion',
  );
  console.log(
    '✅ IV1 — deleted review proof flips stage 2 → re-run; qa stage stays verified; QA cycle = 2 (CR6)',
  );

  // ── IV2: a preserved-halt snapshot is offered resume-from-halt and is NOT a fresh run ──
  assert.equal(
    resolveResumeChoice('halt', undefined),
    'from-halt',
    'IV2: a halt snapshot must default to the from-halt offer',
  );
  assert.equal(
    resolveResumeChoice('halt', 'fresh'),
    'fresh',
    'IV2: an operator start-fresh choice must be honoured',
  );
  assert.equal(
    resolveResumeChoice('completed', undefined),
    undefined,
    'IV2: a non-halt run makes no offer',
  );
  // A halt with work artifacts is never short-circuited as fresh → the gate re-verifies.
  assert.equal(
    isFreshRun({ canonicalStatus: status, artifacts: after, prOpenOrMerged: true }),
    false,
    'IV2: a halted/in-progress run with artifacts must NOT be treated as fresh (gate re-verifies)',
  );
  console.log(
    '✅ IV2 — preserved-halt → resume-from-halt offer (operator override honoured); not a fresh run',
  );

  // ── IV3: an external edit is a delta (ground truth changes) but never a HALT ──
  const qaPath = path.join(storyDir, `story.${EPIC}.${STORY}.qa.2.x.md`);
  const mtimeBefore = statSync(qaPath).mtimeMs;
  // Externally edit the completed-stage artifact (and bump its mtime deterministically).
  writeFileSync(qaPath, '# qa cycle 2 — externally edited after the stage completed\n');
  utimesSync(qaPath, new Date(mtimeBefore + 5000), new Date(mtimeBefore + 5000));
  const mtimeAfter = statSync(qaPath).mtimeMs;
  assert.ok(
    mtimeAfter > mtimeBefore,
    'IV3: the external edit must change the artifact mtime (the delta ground truth)',
  );
  // The HALT decision is built from agent blockers + earlier-stage failed proofs ONLY — deltas never
  // enter it. With every stage up to the resume point verified, there are no earlier-stage blockers,
  // so a surfaced delta is a warning and the gate proceeds.
  const verdictsAtQa = verifyStages({
    canonicalStatus: status,
    artifacts: after,
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: false,
  });
  const recommendedStage = 5; // resume at the qa stage
  const blockers = earlierStageBlockers(verdictsAtQa, recommendedStage);
  // stage 2 was deleted in IV1 and IS earlier than 5 → it is a genuine blocker (R3-16), independent of the delta.
  assert.deepEqual(
    blockers,
    [2],
    'IV3 control: the earlier-stage blocker set reflects failed proofs only (stage 2), never the delta',
  );
  // Re-seed stage 2 so the only signal left is the delta → now there are zero blockers despite the edit.
  writeFileSync(
    path.join(storyDir, `story.${EPIC}.${STORY}.review.1.x.md`),
    '# review (restored)\n',
  );
  const healed = verifyArtifacts({ storyDirAbs: storyDir, epic: EPIC, story: STORY });
  const verdictsHealed = verifyStages({
    canonicalStatus: status,
    artifacts: healed,
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: false,
  });
  assert.deepEqual(
    earlierStageBlockers(verdictsHealed, recommendedStage),
    [],
    'IV3: with all earlier proofs present, an externally-edited artifact yields zero blockers (delta is warning-only)',
  );
  console.log(
    '✅ IV3 — external edit changes the artifact on disk (delta) but never contributes a HALT; only failed proofs block',
  );

  // ── IV4: commit-stage re-entry on a real tree — push-existing, then no-op ──
  const { dir: tree, origin } = seedGitTreeWithOrigin();
  writeFileSync(path.join(tree, 'app.ts'), 'export const x = 1;\n');
  assert.equal(
    await hasUncommittedChanges({ workingDir: tree }),
    true,
    'IV4: a dirty tree must report uncommitted changes',
  );

  // Land a commit locally WITHOUT pushing (the crash-between-commit-and-push window).
  await stageChanges({ workingDir: tree });
  const committed = await commitAndPush({
    workingDir: tree,
    message: 'feat: land work',
    branch: BRANCH,
    dryRun: true,
  });
  assert.equal(
    await hasUncommittedChanges({ workingDir: tree }),
    false,
    'IV4: tree should be clean after commit',
  );
  assert.equal(
    await hasUnpushedCommits({ workingDir: tree, branch: BRANCH }),
    true,
    'IV4: HEAD should be ahead of origin (unpushed)',
  );

  // Re-entry #1 — committed-but-unpushed → push the EXISTING HEAD, no new commit.
  const countBefore = show(tree, ['rev-list', '--count', 'HEAD']);
  const pushed = await pushExisting({ workingDir: tree, branch: BRANCH });
  const countAfter = show(tree, ['rev-list', '--count', 'HEAD']);
  assert.equal(countBefore, countAfter, 'IV4: pushExisting must NOT create a new commit');
  assert.equal(
    pushed.commitHash,
    committed.commitHash,
    'IV4: pushExisting must report the existing HEAD hash',
  );
  assert.ok(
    show(origin, ['log', '--oneline', BRANCH]).includes(committed.commitHash.slice(0, 7)),
    'IV4: origin must now carry the existing commit',
  );
  assert.equal(
    await hasUnpushedCommits({ workingDir: tree, branch: BRANCH }),
    false,
    'IV4: nothing unpushed after pushExisting',
  );

  // Re-entry #2 — committed-and-pushed → no-op: resolveHead returns the existing hash, no mutation.
  assert.equal(
    await hasUncommittedChanges({ workingDir: tree }),
    false,
    'IV4: clean tree on the no-op path',
  );
  const head = await resolveHead({ workingDir: tree });
  assert.equal(
    head,
    committed.commitHash,
    'IV4: resolveHead must return the existing HEAD on the no-op path',
  );
  console.log(
    '✅ IV4 — committed-but-unpushed → pushExisting (no new commit); committed-and-pushed → resolveHead no-op',
  );

  console.log('\n✅ Story 11.3 resume-gate harness PASSED (IV1–IV4, deterministic/offline)');
  console.log(
    '   ℹ️  The live resumeDetectorAgent.generate() gate call remains a manual model-env smoke check.',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 11.3 resume-gate harness FAILED');
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const fn of cleanup) {
      try {
        fn();
      } catch {
        /* best-effort */
      }
    }
  });
