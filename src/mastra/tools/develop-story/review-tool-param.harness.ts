import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { storyStatusTool } from './story-status-tool';
import { storyEditTool } from './story-edit-tool';
import { reviewTools } from '../../pipeline/agents/review-tools';

/**
 * task.44 — review-tool param guard. The two write/read review tools are `createTool` objects (they import
 * `@mastra/core`), so they can NOT load under the `node --experimental-strip-types` spec runner — this lives
 * as a `*.harness.ts` run via `npm run harness` (tsx). It pins the doc-neutral `documentFile` param the task
 * agent emits: with the old `storyFile` schema the task review call failed with
 * `Error converting tool call input to JSON`. Both tools are shared by reviewAgent + reviewTaskAgent via
 * `reviewTools`, so the param MUST be work-item-neutral on both.
 */

function shapeKeys(tool: { inputSchema?: unknown }): string[] {
  const schema = tool.inputSchema;
  if (schema instanceof z.ZodObject) return Object.keys(schema.shape);
  // Defensive: some Mastra versions wrap the schema — fall back to the raw `shape` if present.
  const maybe = (schema as { shape?: Record<string, unknown> } | undefined)?.shape;
  return maybe ? Object.keys(maybe) : [];
}

test('storyStatusTool input exposes documentFile, not storyFile', () => {
  const keys = shapeKeys(storyStatusTool);
  assert.ok(keys.includes('documentFile'), `expected documentFile in ${keys.join(',')}`);
  assert.ok(!keys.includes('storyFile'), `storyFile must be gone, got ${keys.join(',')}`);
});

test('storyEditTool input exposes documentFile, not storyFile', () => {
  const keys = shapeKeys(storyEditTool);
  assert.ok(keys.includes('documentFile'), `expected documentFile in ${keys.join(',')}`);
  assert.ok(!keys.includes('storyFile'), `storyFile must be gone, got ${keys.join(',')}`);
});

test('reviewTools shares the SAME documentFile-param tools with both review agents', () => {
  // Lockstep guard (review-tools.ts header): both review agents consume this single surface.
  assert.equal(reviewTools.storyStatusTool, storyStatusTool);
  assert.equal(reviewTools.storyEditTool, storyEditTool);
  for (const tool of [reviewTools.storyStatusTool, reviewTools.storyEditTool]) {
    const keys = shapeKeys(tool);
    assert.ok(keys.includes('documentFile') && !keys.includes('storyFile'));
  }
});
