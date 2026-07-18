import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
// Strip-types-safe imports only: state.ts (zod), resolve-story.ts (node:path), detect-lite-mode.ts (none).
// The workflow + step files import `@mastra/core` and are verified by `tsc --noEmit` instead.
// [Source: project memory — test-runner-strip-types-constraints]
// task.22 — state.ts and resolve-story.ts were consolidated into `pipelines/develop-story/`, so these two
// imports are now CO-LOCATED (`./state.ts`, `./resolve-story.ts`). detect-lite-mode.ts stays in the generic
// `pipeline/steps/` layer (unchanged). Assertions are unedited.
import { developStoryStateSchema } from './state.ts';
import { deriveStoryBranch } from './resolve-story.ts';
import { decideLiteMode } from '../../pipeline/steps/detect-lite-mode.ts';

const BASE_STATE = {
  repoUrl: 'https://github.com/org/repo.git',
  repoHost: 'github' as const,
  repoOwner: 'org',
  repoName: 'repo',
  credentialsRef: 'env:GITHUB_TOKEN',
  baseBranch: 'develop',
};

describe('developStoryStateSchema — Story 10.1 pipeline-progress fields', () => {
  test('parses valid state and defaults pipelineMode to "standard"', () => {
    const parsed = developStoryStateSchema.parse(BASE_STATE);
    assert.equal(parsed.pipelineMode, 'standard');
    assert.equal(parsed.resolvedStoryFile, undefined);
    assert.equal(parsed.epicBranch, undefined);
  });

  test('round-trips all new optional pipeline-progress fields', () => {
    const parsed = developStoryStateSchema.parse({
      ...BASE_STATE,
      resolvedStoryFile: '/clone/docs/prd/epic.10.x/stories/story.10.1.y/story.10.1.y.md',
      epicId: '10',
      storyId: '1',
      epicBranch: 'feature/epic.10.control-flow-and-loops',
      pipelineMode: 'lite',
      currentStage: 'create-branch',
    });
    assert.equal(parsed.pipelineMode, 'lite');
    assert.equal(parsed.epicId, '10');
    assert.equal(parsed.storyId, '1');
    assert.equal(parsed.epicBranch, 'feature/epic.10.control-flow-and-loops');
    assert.equal(parsed.currentStage, 'create-branch');
  });

  test('rejects an invalid pipelineMode enum value', () => {
    const r = developStoryStateSchema.safeParse({ ...BASE_STATE, pipelineMode: 'turbo' });
    assert.equal(r.success, false);
  });
});

// `resolveStoryRef` is now fully exercised — every ref form, every HALT guard, and the
// `Planned`-like-`Draft` route — by its dedicated co-located spec `steps/resolve-story.spec.ts`
// (Story 12.2). The former bare-path stub tests here are superseded by that suite.

describe('deriveStoryBranch', () => {
  test('derives the story branch from the resolved file basename', () => {
    assert.equal(
      deriveStoryBranch('/clone/.../story.10.1.linear-then-spine/story.10.1.linear-then-spine.md'),
      'feature/story.10.1.linear-then-spine',
    );
  });

  test('returns null for a non-story basename', () => {
    assert.equal(deriveStoryBranch('/clone/notes.md'), null);
  });
});

// The Story-10.1 approval-gates stub is replaced by the FR3 three-condition rule (Story 12.3, AC4).
// The full truth table + per-parser coverage lives in `steps/detect-lite-mode.spec.ts`; this is a
// smoke check that the new typed signature is wired here.
describe('decideLiteMode — FR3 rule (smoke; full table in detect-lite-mode.spec.ts)', () => {
  test('lite when risk low/absent AND <3 tasks AND single module', () => {
    assert.equal(decideLiteMode({ riskLevel: 'low', taskCount: 2, moduleCount: 1 }), 'lite');
    assert.equal(decideLiteMode({ taskCount: 0, moduleCount: 1 }), 'lite');
  });

  test('standard when any condition fails', () => {
    assert.equal(decideLiteMode({ riskLevel: 'high', taskCount: 1, moduleCount: 1 }), 'standard');
    assert.equal(decideLiteMode({ riskLevel: 'low', taskCount: 3, moduleCount: 1 }), 'standard');
    assert.equal(decideLiteMode({ riskLevel: 'low', taskCount: 2, moduleCount: 2 }), 'standard');
  });
});
