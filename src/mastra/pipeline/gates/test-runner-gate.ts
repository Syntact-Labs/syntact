import { z } from 'zod';
import { classifyTestRun } from '../tools/run-tests.ts';

export const TestRunnerVerdictSchema = z.object({
  status: z.enum(['PASS', 'FAIL', 'SKIP']),
  actionableFeedback: z.string(),
  rawOutput: z.string().optional(),
});
export type TestRunnerVerdict = z.infer<typeof TestRunnerVerdictSchema>;

/**
 * Execution seam. Structurally compatible with `runRepoCommand`'s `CommandResult`, so Task 26
 * injects `(cmd, args) => runRepoCommand(sandbox, cmd, args)` — the NFR9 sandbox seam. Unit tests
 * inject a fake. This file never touches `node:child_process` or `@mastra/core`.
 */
export type TestRunner = (
  cmd: string,
  args: string[],
) => Promise<{ exitCode: number; stdout: string; stderr: string }>;

const MAX_OUTPUT_CHARS = 4000;

/**
 * Deterministic test-execution gate run before the LLM QA judge. Executes the repo test suite
 * through an injected async runner and derives the verdict by composing `classifyTestRun()` — the
 * single source of truth for pass/fail/none. Returns SKIP when no command is configured or the
 * suite is empty, PASS when green, and FAIL with literal (truncated) output otherwise. The runner
 * owns timeout/isolation; this gate spawns no host process.
 */
export async function runTestRunnerGate(
  runner: TestRunner,
  testCommand: string[] | undefined,
): Promise<TestRunnerVerdict> {
  if (!testCommand || testCommand.length === 0) {
    return {
      status: 'SKIP',
      actionableFeedback: 'No test command configured — Test Runner Gate skipped.',
    };
  }

  const result = await runner(testCommand[0], testCommand.slice(1));
  const summary = classifyTestRun({
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
  });

  if (summary.testStatus === 'none') {
    return {
      status: 'SKIP',
      actionableFeedback: 'No tests found in suite — Test Runner Gate skipped.',
    };
  }
  if (summary.testStatus === 'pass') {
    return { status: 'PASS', actionableFeedback: '' };
  }

  // summary.testStatus === 'fail'
  const combined = summary.rawOutput;
  const truncated =
    combined.length > MAX_OUTPUT_CHARS
      ? `${combined.slice(0, MAX_OUTPUT_CHARS)}\n... (output truncated)`
      : combined;
  return {
    status: 'FAIL',
    actionableFeedback:
      'Tests failed (deterministic gate — zero LLM tokens spent on this check). ' +
      `Pass the following literal output to the fix step:\n\`\`\`\n${truncated}\n\`\`\``,
    rawOutput: truncated,
  };
}
