import { z } from 'zod';

/**
 * Pure, `@mastra/core`-free module holding the seven structured-output schemas for the Story 9.7
 * analysis agents (surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll,
 * resume-detector, pr-body-summariser).
 *
 * Loads under `node --experimental-strip-types` (project test-runner constraint) — imports only
 * `zod`. The seven Agent files themselves require `@mastra/core` and therefore have no `.spec.ts`;
 * all schema-level testing lives in `analysis-outputs.spec.ts`.
 *
 * Each agent reads its validated object via `result.object` after a `.generate()` call that passes
 * `structuredOutput: { schema, jsonPromptInjection: true }` (call-site option in @mastra/core 1.38.0,
 * NOT a constructor field — see each agent's NOTE 1/NOTE 2).
 * [Source: project memory — test-runner-strip-types-constraints; story.9.7 §Dev Notes §Data Models]
 */

// ---------------------------------------------------------------------------
// surface-map: codebase relevance scan capped at 20 files
// ---------------------------------------------------------------------------

export const surfaceMapOutputSchema = z.object({
  files: z
    .array(
      z.object({
        path: z.string().describe('Repo-relative file path'),
        relevance: z.string().describe("Why this file is relevant to the story's ACs"),
      }),
    )
    .max(20)
    .describe('Relevant files (≤20; truncated=true if more exist)'),
  planFile: z.string().nullable().describe('Repo-relative path to the story plan file, or null'),
  truncated: z.boolean().describe('True if more than 20 relevant files were found'),
});

export type SurfaceMapOutput = z.infer<typeof surfaceMapOutputSchema>;

// ---------------------------------------------------------------------------
// loop-audit: development loop progress check
// ---------------------------------------------------------------------------

export const loopAuditOutputSchema = z.object({
  status: z
    .enum(['progressing', 'stalled', 'complete'])
    .describe(
      'Loop status: complete=all checkboxes checked; stalled=no progress since last audit; progressing=otherwise',
    ),
  completed: z.number().int().describe('Count of checked [x] Task/Subtask checkboxes'),
  total: z.number().int().describe('Total Task/Subtask checkboxes'),
  lastCommitHash: z.string().nullable().describe('SHA of most recent story-branch commit, or null'),
});

export type LoopAuditOutput = z.infer<typeof loopAuditOutputSchema>;

// ---------------------------------------------------------------------------
// test-triage: classify test failures, cap at 10, bias to real
// ---------------------------------------------------------------------------

export const testTriageOutputSchema = z.object({
  counts: z.object({
    real: z.number().int().describe('Failures caused by the story changes'),
    flaky: z.number().int().describe('Pre-existing flaky failures'),
    unrelated: z.number().int().describe('Failures unrelated to the story'),
  }),
  failures: z
    .array(
      z.object({
        classification: z.enum(['real', 'flaky', 'unrelated']),
        file: z.string().describe('Test file path'),
        line: z.number().int().nullable().describe('Failing line number, null if unknown'),
        reason: z.string().describe('Explanation for the classification'),
      }),
    )
    .max(10)
    .describe('Per-failure breakdown (≤10; overflow in truncated_count)'),
  truncated_count: z.number().int().describe('Failures beyond the 10-item cap'),
  next_file: z
    .string()
    .nullable()
    .describe('Next file for three-strikes escalation (FR7), null if none'),
});

export type TestTriageOutput = z.infer<typeof testTriageOutputSchema>;

// ---------------------------------------------------------------------------
// traceability-mapper: AC coverage map
// ---------------------------------------------------------------------------

export const traceabilityMapOutputSchema = z.object({
  mappings: z
    .array(
      z.object({
        ac: z.number().int().describe('AC number (1-based)'),
        evidence: z.array(z.string()).describe('File:line citations or test names'),
        covered: z.boolean().describe('True if the AC has adequate coverage'),
      }),
    )
    .describe('One entry per acceptance criterion'),
  uncoveredCount: z.number().int().describe('ACs with covered=false'),
});

export type TraceabilityMapOutput = z.infer<typeof traceabilityMapOutputSchema>;

// ---------------------------------------------------------------------------
// tracker-poll: verify tracker post-condition
// ---------------------------------------------------------------------------

export const trackerPollOutputSchema = z.object({
  verified: z.boolean().describe('True when observed state matches expected post-condition'),
  currentStatus: z.string().describe('Current issue status from the tracker'),
  currentBoardColumn: z.string().nullable().describe('Current board column, null if unavailable'),
  discrepancy: z
    .string()
    .nullable()
    .describe('Mismatch description if verified=false, null if verified'),
});

export type TrackerPollOutput = z.infer<typeof trackerPollOutputSchema>;

// ---------------------------------------------------------------------------
// resume-detector: stage recommendation + blocking issues
// ---------------------------------------------------------------------------

export const resumeDetectorOutputSchema = z.object({
  recommendedStage: z
    .number()
    .int()
    .describe(
      'Stage ordinal (0-based, pipeline stage enumeration from global Epic 12) to resume from',
    ),
  blockingIssues: z
    .array(z.string())
    .describe('Issues preventing safe resume; non-empty array HALTS resume (FR13)'),
  deltasSincePause: z
    .array(z.string())
    .describe(
      'Artifact paths modified since owning stage completed (R3-15); non-empty is a warning, not a halt',
    ),
});

export type ResumeDetectorOutput = z.infer<typeof resumeDetectorOutputSchema>;

// ---------------------------------------------------------------------------
// pr-body-summariser: PR description markdown
// ---------------------------------------------------------------------------

export const prBodyOutputSchema = z.object({
  prBody: z
    .string()
    .describe(
      'Complete PR description markdown per git-strategy.md §PR Requirements, including Closes #N footer',
    ),
});

export type PrBodyOutput = z.infer<typeof prBodyOutputSchema>;

// ---------------------------------------------------------------------------
// qa-code-review: diff-level correctness-bug + cleanup review (task.40)
// ---------------------------------------------------------------------------

/**
 * Output of `qaCodeReviewAgent` (task.40) — the QA loop's diff-level reviewer. Mirrors the analysis-
 * helper schemas above (zod-only, strip-types-safe). `findings` is capped at 20 with overflow in
 * `truncated_count`, matching the `testTriageOutputSchema` cap idiom.
 *
 * A `bug` finding rates the real impact of a correctness defect introduced by the diff; a `cleanup`
 * is a reuse/simplification/efficiency suggestion (usually `severity: low`). `confidence` lets the
 * deterministic blocking append (qa-loop-body-step) gate on `bug` + `confidence: high` only, so
 * uncertain or stylistic findings never block — only advisory. `suggested_owner` is always `dev`.
 *
 * Field shape mirrors the canonical `code-review-prompt.md` `code_review:` contract (agent-skills
 * repo) — including the `reviewed` one-liner — so the autonomous pipeline and the /qa-task + /qa-story
 * skills stay aligned. [task.40]
 */
export const qaCodeReviewOutputSchema = z.object({
  reviewed: z
    .string()
    .describe(
      'One line: the file/range count actually reviewed (matches the canonical `reviewed:`)',
    ),
  findings: z
    .array(
      z.object({
        id: z.string().describe("Finding id (e.g. 'CR-1')"),
        category: z
          .enum(['bug', 'cleanup'])
          .describe('bug = correctness defect; cleanup = reuse/simplify/efficiency'),
        severity: z.enum(['low', 'medium', 'high']).describe('Impact of the finding'),
        confidence: z
          .enum(['low', 'medium', 'high'])
          .describe('Reviewer confidence the finding is real'),
        file_line: z.string().describe("'path:line' anchor in the diff"),
        finding: z.string().describe('What is wrong / what to improve'),
        suggested_action: z.string().describe('Concrete fix or cleanup'),
        suggested_owner: z.literal('dev'),
      }),
    )
    .max(20)
    .describe('Findings (≤20; overflow in truncated_count). Prefer few high-confidence findings.'),
  truncated_count: z.number().int().describe('Findings beyond the 20-item cap'),
});

export type QaCodeReviewOutput = z.infer<typeof qaCodeReviewOutputSchema>;
export type QaCodeReviewFinding = QaCodeReviewOutput['findings'][number];

/**
 * Top-issue entry shape produced from a code-review finding — structurally a `qaGateSchema.top_issues`
 * entry (`suggested_owner` narrowed to the `'dev'` literal, which is assignable to the gate's
 * dev/sm/po union). Kept local so this module stays zod-only (no `qa-gate-output` import) and
 * strip-types-safe. [task.40]
 */
export interface CodeReviewTopIssue {
  id: string;
  severity: 'low' | 'medium' | 'high';
  finding: string;
  suggested_action: string;
  suggested_owner: 'dev';
}

/**
 * Pure mapping: select the gate-blocking subset of code-review findings (`bug` + `confidence: high`
 * ONLY — cleanups and non-high-confidence findings stay advisory, never block) and shape each as a
 * `CodeReviewTopIssue` keyed `CR-{cycle}-{n}` (1-based). Mirrors `buildGateFromLintVerdict`'s
 * top-issue synthesis. Exported for `analysis-outputs.spec.ts`; consumed by `qa-loop-body-step` when
 * the doc opts into `codeReviewBlocking`. [task.40]
 */
export function mapCodeReviewToTopIssues(
  findings: readonly QaCodeReviewFinding[],
  cycle: number,
): CodeReviewTopIssue[] {
  return findings
    .filter((f) => f.category === 'bug' && f.confidence === 'high')
    .map((f, i) => ({
      id: `CR-${cycle}-${i + 1}`,
      severity: f.severity,
      finding: f.finding,
      suggested_action: f.suggested_action,
      suggested_owner: 'dev' as const,
    }));
}

/**
 * Pure one-line-per-finding summary of a code-review result, persisted to `state.codeReviewContext`
 * (reused on cycles ≥2) and injected into the QA judge preamble + posted as the advisory comment.
 * Empty findings → a single "no findings" line so the judge preamble + comment are still meaningful.
 * [task.40]
 */
export function serializeCodeReview(out: QaCodeReviewOutput): string {
  const reviewed = out.reviewed ? ` (reviewed: ${out.reviewed})` : '';
  if (out.findings.length === 0) {
    return `[Code Review — no findings in the change diff${reviewed}]`;
  }
  const lines = out.findings.map(
    (f) => `- [${f.category}/${f.severity}/conf:${f.confidence}] ${f.file_line} — ${f.finding}`,
  );
  const overflow = out.truncated_count > 0 ? `\n(+${out.truncated_count} more, truncated)` : '';
  return `[Code Review — ${out.findings.length} finding(s)${reviewed}]\n${lines.join('\n')}${overflow}`;
}
