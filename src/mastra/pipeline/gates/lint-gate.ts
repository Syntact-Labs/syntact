import { z } from 'zod';
import type { QaGate } from '../../agents/shared/qa-gate-output.ts';
import { classifyLintRun } from './run-lint.ts';

export const LintGateVerdictSchema = z.object({
  status: z.enum(['PASS', 'FAIL', 'SKIP']),
  actionableFeedback: z.string(),
  rawOutput: z.string().optional(),
});
export type LintGateVerdict = z.infer<typeof LintGateVerdictSchema>;

/**
 * Execution seam. Structurally compatible with `runRepoCommand`'s `CommandResult`, so the QA loop
 * injects `(cmd, args) => runRepoCommand(sandbox, cmd, args)` — the NFR9 sandbox seam. Unit tests
 * inject a fake. This file never touches `node:child_process` or `@mastra/core`. [mirrors `TestRunner`]
 */
export type LintRunner = (
  cmd: string,
  args: string[],
) => Promise<{ exitCode: number; stdout: string; stderr: string }>;

const MAX_OUTPUT_CHARS = 4000;

/**
 * Deterministic lint-execution gate run before the LLM QA judge (task.34) — the direct sibling of
 * `runTestRunnerGate`. Executes the target repo's OWN lint script through an injected async runner and
 * derives the verdict from `classifyLintRun()`. Returns SKIP when no command is configured, PASS when
 * the linter exits 0, and FAIL with literal (truncated) output otherwise. The runner owns
 * timeout/isolation; this gate spawns no host process. The rules are the repo's lint config — the gate
 * carries none (ADR 0003/0004: zero drift, broad coverage, no product strings in `pipeline/`).
 */
export async function runLintGate(
  runner: LintRunner,
  lintCommand: string[] | undefined,
): Promise<LintGateVerdict> {
  if (!lintCommand || lintCommand.length === 0) {
    return {
      status: 'SKIP',
      actionableFeedback: 'No lint command configured — Lint Gate skipped.',
    };
  }

  const result = await runner(lintCommand[0], lintCommand.slice(1));
  const summary = classifyLintRun({
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
  });

  if (summary.lintStatus === 'pass') {
    return { status: 'PASS', actionableFeedback: '' };
  }

  // summary.lintStatus === 'fail'
  const combined = summary.rawOutput;
  const truncated =
    combined.length > MAX_OUTPUT_CHARS
      ? `${combined.slice(0, MAX_OUTPUT_CHARS)}\n... (output truncated)`
      : combined;
  return {
    status: 'FAIL',
    actionableFeedback:
      'Lint failed (deterministic gate — zero LLM tokens spent on this check). ' +
      `Pass the following literal output to the fix step:\n\`\`\`\n${truncated}\n\`\`\``,
    rawOutput: truncated,
  };
}

/**
 * Synthesize a full, valid `QaGate` from a Lint Gate FAIL so a blocking lint failure can skip the LLM
 * judge (and traceability mapper) yet feed every downstream consumer (`writeGateFile` →
 * `serializeGateYaml`, `prioritizeIssues`, the per-cycle comment) a real gate — exactly as
 * `buildGateFromTestVerdict` does for tests. The literal (truncated) lint output rides in
 * `top_issues[0].finding` straight to `qaFixAgent`. Lint is a maintainability signal, so the issue uses
 * the `MNT-` prefix and the `maintainability` NFR carries the FAIL. Only consulted when `failOnLint` is
 * set (advisory FAILs are recorded, not synthesized). The type-only `QaGate` import erases under
 * strip-types, so this module stays loadable by the `.spec.ts` runner.
 */
export function buildGateFromLintVerdict(
  v: LintGateVerdict,
  cycleNum: number,
  epicId: string,
  storyId: string,
): QaGate {
  return {
    schema: 1,
    story: `${epicId}.${storyId}`,
    story_title: 'Lint Gate failure',
    gate: 'FAIL',
    status_reason:
      "Deterministic Lint Gate failed before the LLM judge (target repo's own linter).",
    reviewer: 'Lint Gate',
    updated: new Date().toISOString(),
    top_issues: [
      {
        id: `MNT-${cycleNum}`,
        severity: 'high',
        finding: v.actionableFeedback, // literal (truncated) lint output → reaches qa-fix
        suggested_action:
          "Fix the lint violations; see the literal output above (run the repo's lint script).",
        suggested_owner: 'dev',
      },
    ],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 0,
    evidence: { tests_reviewed: 0, risks_identified: 1, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS', notes: '' },
      performance: { status: 'PASS', notes: '' },
      reliability: { status: 'PASS', notes: '' },
      maintainability: { status: 'FAIL', notes: 'Lint violations present' },
    },
  } satisfies QaGate;
}
