import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
// Strip-types-safe: both are zod-only (developTaskStateSchema → workItemPipelineStateSchema → zod).
import { developTaskStateSchema } from './state.ts';
import { workItemPipelineStateSchema } from '../../pipeline/state/work-item-extension.ts';

const BASE_STATE = {
  repoUrl: 'https://github.com/org/repo.git',
  repoHost: 'github' as const,
  repoOwner: 'org',
  repoName: 'repo',
  credentialsRef: 'env:GITHUB_TOKEN',
};

describe('developTaskStateSchema — additive superset of the composed schema (Story 15.1 / CR2)', () => {
  test('(a) a composed-shaped payload parses against the task schema (no field rejected)', () => {
    const composedShaped = {
      ...BASE_STATE,
      provisioned: true,
      currentStage: 'develop',
      developIterCount: 2,
      qaCycleCount: 1,
      approvalGates: ['qa-clarifications' as const],
      // story-identity + mechanics fields inherited from the composed schema
      resolvedStoryFile: '/clone/story.x.md',
      epicId: '15',
      storyId: '1',
      acCount: 3,
      hasSuccessCriteriaTable: true,
    };
    assert.doesNotThrow(() => developTaskStateSchema.parse(composedShaped));
    const parsed = developTaskStateSchema.parse(composedShaped);
    // base + mechanics defaults survive the extend
    assert.equal(parsed.provisioned, true);
    assert.equal(parsed.pipelineMode, 'standard'); // base default
    assert.equal(parsed.acCount, 3); // mechanics field present
  });

  test('(b) a representative task run-state round-trips', () => {
    const parsed = developTaskStateSchema.parse({
      ...BASE_STATE,
      provisioned: true,
      currentStage: 'develop',
      developIterCount: 1,
      qaCycleCount: 0,
      taskId: '8',
      resolvedTaskFile: '/clone/docs/tasks/task.8.x/task.8.x.md',
      taskBranch: 'feature/task.8.x',
      taskDir: '/clone/docs/tasks/task.8.x',
    });
    assert.equal(parsed.taskId, '8');
    assert.equal(parsed.taskBranch, 'feature/task.8.x');
    assert.equal(parsed.taskDir, '/clone/docs/tasks/task.8.x');
    assert.equal(parsed.resolvedTaskFile, '/clone/docs/tasks/task.8.x/task.8.x.md');
  });

  test('(c) additive-delta canary — only the four task fields are added', () => {
    // Index the .shape via a string-keyed record view (the loop key is a plain string).
    const taskShape = developTaskStateSchema.shape as Record<string, unknown>;
    const composedShape = workItemPipelineStateSchema.shape as Record<string, unknown>;
    for (const f of ['taskId', 'resolvedTaskFile', 'taskBranch', 'taskDir']) {
      assert.ok(taskShape[f], `task schema has ${f}`);
      assert.equal(composedShape[f], undefined, `composed schema lacks ${f}`);
    }
    // a base/mechanics field still resolves through the extend (no accidental shadowing)
    assert.ok(developTaskStateSchema.shape.approvalGates);
    assert.ok(developTaskStateSchema.shape.acCount);
  });
});
