import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { runRepoCommand } from '../workspace/sandbox.ts';

/**
 * `runCommandTool` — execute an ARBITRARY command inside the per-run sandbox (NFR9).
 *
 * `runTestsTool` only runs the repo's test command; the QA-fix agent additionally needs to MODIFY
 * source files in the clone (apply patches, rewrite files, run codemods). This tool is the general
 * sandbox-bound command seam for that: every invocation routes through `runRepoCommand(sandbox, …)`
 * — which calls `sandbox.executeCommand` and NEVER host `node:child_process`/`execSync` (NFR9:
 * untrusted repo code never runs in the Mastra host process).
 *
 * The sandbox handle is read off `requestContext` (stashed by the Phase-1 bind-sandbox step); the
 * tool throws if it is absent. Used by `qaFixAgent` to drive file edits (e.g. `node -e`, `sed`,
 * `tee`, `patch`, `git apply`) and any auxiliary command in the clone.
 * [Source: src/mastra/pipeline/workspace/sandbox.ts §runRepoCommand; story.9.4 §Task 2 (Option A)]
 */
export const runCommandTool = createTool({
  id: 'run-sandbox-command',
  description:
    'Execute an arbitrary command inside the per-run sandbox (NFR9 — never the host process). Use to modify source files in the clone (patch/sed/node -e/tee), run codemods, or any auxiliary repo command. Routes through runRepoCommand → sandbox.executeCommand.',
  inputSchema: z.object({
    command: z.string().describe('Command binary, e.g. "node", "sed", "git", "tee"'),
    args: z.array(z.string()).default([]).describe('Command arguments'),
  }),
  outputSchema: z.object({
    success: z.boolean().describe('exitCode === 0'),
    exitCode: z.number(),
    stdout: z.string(),
    stderr: z.string(),
  }),
  execute: async ({ command, args }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'runCommandTool: requestContext missing — cannot resolve the per-run sandbox (NFR9)',
      );
    }

    const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
    if (!sandbox) {
      throw new Error(
        'runCommandTool: sandbox not found in requestContext — bind-sandbox-step has not run',
      );
    }

    const result = await runRepoCommand(sandbox, command, args);
    return {
      success: result.success,
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  },
});
