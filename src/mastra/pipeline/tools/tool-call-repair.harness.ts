/**
 * Verification harness for Task 57 — central tool-call repair seam + skill-seam adoption.
 *
 * NOT a `.spec.ts`: it imports the REAL `@mastra/core` `Agent` instances (outside the strip-types-safe
 * set) to assert the production wiring, rather than re-testing the pure util (covered by
 * `tool-call-repair.spec.ts` / `../steps/finalise-ac.spec.ts`). Run it via:
 *
 *     npm run harness                                  # node --import tsx --test "src/**\/*.harness.ts"
 *     node --import tsx --test src/mastra/pipeline/tools/tool-call-repair.harness.ts
 *
 * Coverage:
 *   - IV1 (Phase 1): the options object the pipeline call sites build via `withToolCallRepair({...})`
 *     carries an `experimental_repairToolCall` that repairs the canonical DeepSeek `\|` malformed-args
 *     fixture into a tool call the SDK can parse — i.e. the tool call would fire instead of being dropped.
 *   - IV2 (Phase 1 off-switch): with `PIPELINE_TOOLCALL_REPAIR=0` the options are an untouched
 *     pass-through (documented rollback).
 *   - IV3 (Phase 4): the develop-task / qa-task / qa-fix-task agents AND the story qa-story agent now
 *     expose the workspace skill-discovery tools (`workspace-skill`, `workspace-skill-read`) — the skill
 *     seam is reachable in a representative run (the e2e "≥1 invocation" proof is the Phase 5 dogfood run).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withToolCallRepair } from './tool-call-repair';
import { developTaskAgent } from '../../agents/develop-task/develop-task-agent';
import { qaTaskAgent } from '../../agents/develop-task/qa-task-agent';
import { qaFixTaskAgent } from '../../agents/develop-task/qa-fix-task-agent';
import { qaStoryAgent } from '../../agents/develop-story/qa-story-agent';

// The canonical task.57 failure: DeepSeek serialises a grep regex `a\|b` with a single backslash before
// `|`, which is an illegal JSON escape — `@mastra/core` throws `Error converting tool call input to JSON`
// and drops the tool call.
const DEEPSEEK_MALFORMED_ARGS = '{"command":"bash","args":["-c","grep -n \'a\\|b\' x"]}';

test('IV1 (Phase 1): withToolCallRepair threads a repair callback that fixes the DeepSeek malformed-args fixture', async () => {
  // Confirm the raw fixture genuinely fails to parse (the real failure mode).
  assert.throws(() => JSON.parse(DEEPSEEK_MALFORMED_ARGS));

  // Build options exactly as the pipeline call sites do.
  const options = withToolCallRepair({ requestContext: {}, structuredOutput: { schema: {} } });
  const repair = options.experimental_repairToolCall;
  assert.equal(typeof repair, 'function', 'repair callback must be present when enabled');

  // Simulate the AI-SDK invoking the repair callback on the failed tool call.
  const repaired = await repair!({
    toolCall: {
      type: 'tool-call',
      toolCallId: 'tc-1',
      toolName: 'bash',
      input: DEEPSEEK_MALFORMED_ARGS,
    },
  });
  assert.notEqual(repaired, null, 'repair must return a corrected tool call, not null');
  // The corrected input now parses → the tool call would fire instead of being dropped.
  const parsed = JSON.parse(repaired!.input);
  assert.deepEqual(parsed, { command: 'bash', args: ['-c', "grep -n 'a\\|b' x"] });
});

test('IV2 (Phase 1 off-switch): PIPELINE_TOOLCALL_REPAIR=0 is an untouched pass-through', () => {
  const base = { requestContext: {}, structuredOutput: { schema: {} } };
  const options = withToolCallRepair(base, { PIPELINE_TOOLCALL_REPAIR: '0' });
  assert.equal(options, base);
  assert.equal('experimental_repairToolCall' in options, false);
});

test('IV3 (Phase 4): task-variant + qa-story agents expose the workspace skill-discovery tools', async () => {
  const expected = ['workspace-skill', 'workspace-skill-read'];
  for (const agent of [developTaskAgent, qaTaskAgent, qaFixTaskAgent, qaStoryAgent]) {
    const tools = await agent.listTools();
    // listTools() may key by tool id or by the registration name — collect both views.
    const ids = new Set<string>([
      ...Object.keys(tools ?? {}),
      ...Object.values(tools ?? {}).map((t) => (t as { id?: string })?.id ?? ''),
    ]);
    for (const want of expected) {
      assert.ok(
        ids.has(want),
        `${agent.id} must expose the '${want}' tool (task.57 skill-seam adoption); saw: ${[...ids].join(', ')}`,
      );
    }
  }
});
