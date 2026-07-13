import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { runRepoCommand } from '../workspace/sandbox.ts';
import { extractTestCommand, classifyTestRun } from './run-tests.ts';

export const runTestsTool = createTool({
  id: 'run-tests',
  description:
    "Run the target repo's test command inside the per-run sandbox (NFR9). Reads the test command from package.json, routes execution through runRepoCommand (never host child_process), and classifies the result as pass/fail/none with an optional coverage gate from the repo's own config.",
  inputSchema: z.object({
    testCommandOverride: z
      .string()
      .optional()
      .describe(
        'Override auto-detected test command (e.g. "npm test"). Auto-detected from package.json when omitted.',
      ),
    coverageConfigPath: z
      .string()
      .optional()
      .describe(
        'Clone-relative path to coverage config (e.g. "jest.config.js"). Auto-detected when omitted.',
      ),
  }),
  outputSchema: z.object({
    testStatus: z.enum(['pass', 'fail', 'none']),
    coverage: z.object({
      source: z.enum(['repo-config', 'none']),
      threshold: z.number().nullable(),
      met: z.boolean().nullable(),
    }),
    rawOutput: z.string().describe('Concatenated stdout + stderr from the test run'),
    commandUsed: z
      .string()
      .nullable()
      .describe('The test command that was executed, or null when none was found'),
  }),
  execute: async ({ testCommandOverride, coverageConfigPath }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'runTestsTool: requestContext missing — cannot resolve the per-run sandbox (NFR9)',
      );
    }

    const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
    if (!sandbox) {
      throw new Error(
        'runTestsTool: sandbox not found in requestContext — bind-sandbox-step has not run',
      );
    }

    // Resolve test command: override → auto-detect from package.json
    let commandUsed: string | null = testCommandOverride ?? null;
    if (!commandUsed) {
      const pkgResult = await runRepoCommand(sandbox, 'cat', ['package.json']);
      // Use the extracted value only to detect presence (null = no/stub script); always run
      // via `npm test` so node_modules/.bin is on PATH (raw values like "vitest run" fail
      // when the binary isn't globally installed).
      commandUsed = extractTestCommand(pkgResult.stdout) ? 'npm test' : null;
    }

    if (!commandUsed) {
      return {
        testStatus: 'none' as const,
        coverage: { source: 'none' as const, threshold: null, met: null },
        rawOutput: '',
        commandUsed: null,
      };
    }

    // Read coverage config when a path is supplied or fall back to empty (no gate)
    let coverageConfigText = '';
    if (coverageConfigPath) {
      const cfgResult = await runRepoCommand(sandbox, 'cat', [coverageConfigPath]).catch(() => ({
        stdout: '',
        stderr: '',
        exitCode: 1,
      }));
      coverageConfigText = cfgResult.stdout;
    }

    // Split "npm test" → command="npm", args=["test"] for runRepoCommand
    const [cmd, ...args] = commandUsed.split(/\s+/);
    const result = await runRepoCommand(sandbox, cmd, args);

    const summary = classifyTestRun(
      { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr },
      coverageConfigText,
    );

    return {
      testStatus: summary.testStatus,
      coverage: summary.coverage,
      rawOutput: summary.rawOutput,
      commandUsed,
    };
  },
});
