/**
 * Full-spine deterministic harness for the develop-STORY Mastra workflow (task.68).
 *
 * The zero-token, CI-safe integration proof that the REAL assembled STORY spine
 * (`createDevelopPipeline(storyDescriptor)`) composes and routes correctly end-to-end —
 * provision → resolve → Stage-1 epic→story branch → develop loop → PR(→epic branch) → QA gates →
 * finalise → commit — against a local `file://` origin, with EVERY agent call neutralised so no
 * model/API traffic escapes. Story-path sibling of `develop-task-fullspine.harness.ts` (task.37/64).
 *
 * The seed/stub/run machinery lives in the reusable fixture `develop-story-fullspine-fixture.ts`
 * (mirroring the task fixture so `scripts/e2e/run-e2e-file.ts` can reuse it for the `story-happy`
 * RunReport). This file is purely the `node:test` ASSERTION suite over that fixture.
 *
 * The story-specific proof (what the task fullspine never exercises): the Stage-1 EPIC→STORY branch
 * path and the story-PR-targets-EPIC-branch base. Both are asserted via run STATE — `state.epicBranch`
 * is written by `resolve-story` (the parent-epic branch, cut from develop in `create-branch`) and is
 * EXACTLY the PR base (`create-pr-step`: `base = state.epicBranch ?? state.baseBranch`); `state.storyBranch`
 * is the branch `create-branch` cut FROM the epic branch and the PR head. The epic branch is created
 * LOCALLY in the per-run clone (`git branch <epic> <base>`) and, since task.90, is PUSHED to origin by
 * `create-pr-step` (via `pushBranch`) BEFORE openPR so the story PR's `base=<epicBranch>` exists on the
 * remote — asserted below against the bare origin (`git rev-parse <epicBranch>` in origin succeeds).
 *
 * Integration findings (same as the task fixture): `mock.module` REQUIRES `--experimental-test-module-mocks`
 * (`npm run harness` passes it); the `file://` URL has no host so the run supplies `repoHost: 'github'`,
 * the tracker no-ops via the NULL-TOKEN fallback, and `openPR` → `{ url: '' }`.
 *
 * NOT a `.spec.ts` (the fixture imports `@mastra/core`, which does not load under
 * `node --experimental-strip-types`). Run via the harness runner:
 *
 *     npm run harness   # passes --experimental-test-module-mocks; runs the whole *.harness.ts suite
 *     # this file alone:
 *     node --import tsx --experimental-test-module-mocks --test \
 *       src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { after, test } from 'node:test';
import {
  buildStoryStubDescriptor,
  calls,
  git,
  LOOP_AUDIT,
  resetCalls,
  runCleanup,
  runStoryPipeline,
  STORY_BRANCH,
  STORY_EPIC_BRANCH,
  STORY_EPIC_ID,
  STORY_ID,
  STORY_REL,
  type StubGenerate,
  seedStoryOrigin,
  tmpRoot,
} from './develop-story-fullspine-fixture';

after(() => {
  runCleanup();
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 0 — mock.module feasibility spike: prove ESM mock timing works under tsx (story fixture load).
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Phase 0 spike — mock.module neutralizes a helper agent under tsx (zero live calls)', async () => {
  resetCalls();
  // Import the helper THROUGH the same specifier the consumer uses — must resolve to the mocked module.
  const mod = await import('../../agents/shared/loop-audit-agent');
  // The real co-exported schema must survive (the consumer passes it to generateStructured).
  assert.ok(
    mod.loopAuditOutputSchema,
    'spike: real loopAuditOutputSchema not re-exported by the mock',
  );
  const out = await (mod.loopAuditAgent as unknown as { generate: StubGenerate }).generate(
    'ignored',
  );
  assert.equal(
    calls.loopAudit,
    1,
    'spike: the STUB generate did not run (mock.module not applied)',
  );
  assert.deepEqual(out.object, LOOP_AUDIT, 'spike: stub returned an unexpected object');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Happy path — the REAL story spine runs provision → epic→story branch → … → commit and reaches
//  accepted, all at zero model cost. This is the first whole-spine proof of develop-story.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('happy path — real story spine drives provision → epic→story branch → … → commit at zero model cost', async () => {
  resetCalls();
  const repoUrl = seedStoryOrigin({ label: 'story-happy' });
  const res = await runStoryPipeline('story-happy', repoUrl, buildStoryStubDescriptor());

  assert.equal(
    res.status,
    'success',
    `story-happy: expected success, got ${res.status} (${JSON.stringify(res.result)})`,
  );
  assert.deepEqual(
    res.result,
    { ok: true, commitHash: (res.result as { commitHash?: string })?.commitHash },
    'story-happy: terminal result is not the { ok:true, commitHash } shape',
  );
  assert.equal((res.result as { ok: boolean }).ok, true, 'story-happy: terminal ok !== true');
  assert.match(
    String((res.result as { commitHash?: string }).commitHash ?? ''),
    /^[0-9a-f]{7,40}$/,
    'story-happy: commitHash is not a git SHA',
  );

  const state = res.state ?? {};
  // ── Identity: resolve-story wrote the epic/story IDs + kind onto state ──
  assert.equal(state.epicId, STORY_EPIC_ID, 'story-happy: epicId not resolved onto state');
  assert.equal(state.storyId, STORY_ID, 'story-happy: storyId not resolved onto state');
  assert.equal(state.workItemKind, 'story', 'story-happy: workItemKind not written as story');

  // ── Stage-1 EPIC→STORY branch path (the develop-task fullspine never exercises this) ──
  // `state.epicBranch` proves the parent-epic branch was resolved + cut from develop in create-branch,
  // and it is EXACTLY the PR base (`create-pr-step`: base = state.epicBranch ?? state.baseBranch).
  assert.equal(
    state.epicBranch,
    STORY_EPIC_BRANCH,
    'story-happy: epic branch (Stage-1 parent + PR base) not the expected feature/epic.{e}.{name}',
  );
  // `state.storyBranch` is the branch create-branch cut FROM the epic branch — the PR head.
  assert.equal(
    state.storyBranch,
    STORY_BRANCH,
    'story-happy: story branch (Stage-1 child + PR head) not the expected feature/story.{e}.{s}.{name}',
  );
  // The PR step no-ops openPR for the file:// (noTracker) origin, so prUrl is the empty string — but the
  // base/head above prove the PR would target the epic branch. (A live PR base is not observable here.)
  assert.equal(
    state.prUrl,
    '',
    'story-happy: PR step did not no-op for the file:// (noTracker) origin',
  );

  // ── Terminal contract: success implies acceptance. finalise promoted status + commit pushed it. ──
  assert.equal(state.terminalReason, 'completed', 'story-happy: terminalReason is not completed');
  // Assert the promotion against the PUSHED STORY branch in the bare origin (the per-run clone is torn
  // down after a successful run). create-pr pushes the story (head) branch; commit pushes the promotion.
  const originDir = path.join(tmpRoot, 'origin-story-happy.git');
  const pushedDoc = git(['show', `${STORY_BRANCH}:${STORY_REL}`], originDir).toString();
  assert.match(
    pushedDoc,
    /^status:\s*accepted\s*$/m,
    'story-happy: story doc not promoted to status: accepted on the pushed story branch',
  );

  // task.90 — the parent epic branch (the story PR's base) must be PUSHED to origin before the PR.
  // create-pr-step publishes it via pushBranch; here it proves the base ref exists on the bare origin
  // (git rev-parse throws when the ref is absent). Regression guard for the openPR 422 base:invalid bug.
  assert.doesNotThrow(
    () => git(['rev-parse', '--verify', `refs/heads/${STORY_EPIC_BRANCH}`], originDir),
    'story-happy: epic branch (PR base) not pushed to origin before the PR — task.90 regression',
  );
  // The pushed epic ref must be a proper ancestor base of the story branch (not the story HEAD itself):
  // merge-base --is-ancestor exits 0 when the epic ref is reachable from the story branch on origin.
  assert.doesNotThrow(
    () => git(['merge-base', '--is-ancestor', STORY_EPIC_BRANCH, STORY_BRANCH], originDir),
    'story-happy: pushed epic ref is not an ancestor of the story branch on origin (wrong base ref)',
  );

  // task.73 — stage telemetry: the per-stage event log accumulates in routing order with monotonic
  // timestamps. resolve-story is the first stage to write an event; commit is the terminal one.
  const stageEvents = (state.stageEvents ?? []) as Array<{ stage: string; at: string }>;
  assert.ok(stageEvents.length > 0, 'story-happy: stageEvents did not accumulate on state');
  const stageSeq = stageEvents.map((e) => e.stage);
  assert.equal(
    stageSeq[0],
    'resolve-story',
    `story-happy: first stage event is not resolve-story (${stageSeq.join(' → ')})`,
  );
  assert.equal(
    stageSeq[stageSeq.length - 1],
    'commit',
    `story-happy: last stage event is not commit (${stageSeq.join(' → ')})`,
  );
  let lastSeen = -1;
  for (const stage of [
    'resolve-story',
    'develop-loop-body',
    'create-pr',
    'qa-loop-body',
    'finalise',
    'commit',
  ]) {
    const idx = stageSeq.indexOf(stage);
    assert.ok(
      idx > lastSeen,
      `story-happy: stage '${stage}' missing or out of routing order (${stageSeq.join(' → ')})`,
    );
    lastSeen = idx;
  }
  for (let i = 1; i < stageEvents.length; i++) {
    assert.ok(
      Date.parse(stageEvents[i].at) >= Date.parse(stageEvents[i - 1].at),
      `story-happy: stageEvents timestamps not monotonic at index ${i} (${stageSeq.join(' → ')})`,
    );
  }

  // ── Zero-token proof: every agent invocation went through a stub. The analysis helpers fired (mocks
  // applied) and the role agents fired; a missed mock would have made a live `agent.generate` call. ──
  assert.ok((calls.surfaceMap ?? 0) >= 1, 'story-happy: surfaceMap helper mock never fired');
  assert.ok((calls.loopAudit ?? 0) >= 1, 'story-happy: loopAudit helper mock never fired');
  assert.ok((calls.qa ?? 0) >= 1, 'story-happy: qa role stub never fired');
  assert.ok((calls.finalise ?? 0) >= 1, 'story-happy: finalise role stub never fired');
  assert.ok((calls.commit ?? 0) >= 1, 'story-happy: commit role stub never fired');
  // The default fixture is risk_level:low ⇒ LITE mode, so the code-review agent must NOT fire
  // (shouldRunCodeReview gates on standard mode). The lite-skip determinism proof (mirrors task-happy).
  assert.equal(
    calls.codeReview ?? 0,
    0,
    'story-happy: code-review agent fired in LITE mode — shouldRunCodeReview should have skipped it',
  );
});
