import { z } from 'zod';

/**
 * Pure, `@mastra/core`-free develop-output core for `developAgent`.
 *
 * Imports only `zod` so it loads under the configured test runner
 * (`node --experimental-strip-types --test "src/**\/*.spec.ts"`). All unit-testable
 * decision logic lives here; the `Agent` wrapper in `develop-agent.ts` (which imports
 * `@mastra/core/agent`) is verified by `tsc --noEmit` + a throwaway harness.
 * [Source: project memory — test-runner-strip-types-constraints]
 */

/**
 * Allowlist of story sections the develop agent is permitted to write.
 * FR6 write surface: Tasks/Subtasks, Dev Agent Record (+ subsections), Change Log, Status.
 * The develop skill's "Authorized Story Updates" adds the Dev Agent Record subsections
 * (Debug Log References / Completion Notes / File List) and Change Log as sanctioned
 * housekeeping. Everything NOT in this set is read-only — including Acceptance Criteria,
 * Dev Notes, and Testing. [Source: prd FR6; .claude/skills/develop/SKILL.md §Authorized Story Updates]
 */
export const STORY_WRITABLE_SECTIONS: ReadonlySet<string> = new Set([
  'tasks / subtasks',
  'tasks/subtasks',
  'dev agent record',
  'debug log references',
  'completion notes',
  'completion notes list',
  'file list',
  'change log',
  'status',
]);

/**
 * Build a case-normalized comparison Set from a work item's `writableSections`. The descriptor's
 * `writableSections` (`storyWritableSections` / `taskWritableSections`) are Title-Case
 * ('Dev Agent Record', 'Status'); the guard compares lower-cased candidate headings, so the allowed-set
 * entries MUST be lower-cased+trimmed here too — otherwise a Title-Case set matches nothing and the
 * live write path breaks (Story 15.4 / Task 7 review finding). [Source: story.15.4 §Edge Cases — case mismatch]
 */
export function normalizeSections(entries: readonly string[]): ReadonlySet<string> {
  return new Set(entries.map((e) => e.toLowerCase().trim()));
}

/**
 * FR6 write-surface guard, generalized (Story 15.4 / FR9(b)): returns true only when `heading` names a
 * section in the `allowed` set. `allowed` defaults to `STORY_WRITABLE_SECTIONS` so the develop-story
 * write path is byte-equivalent; a task pipeline passes `normalizeSections(taskWritableSections)`.
 * Case-insensitive, trims surrounding whitespace. [Source: prd FR6; story.15.4 AC6]
 */
export function isWritableSection(
  heading: string,
  allowed: ReadonlySet<string> = STORY_WRITABLE_SECTIONS,
): boolean {
  return allowed.has(heading.toLowerCase().trim());
}

/**
 * Back-compat story guard — `isWritableSection` against the default story set. Retained so existing
 * develop-story call sites and specs stay byte-equivalent. [Source: prd FR6; .claude/skills/develop/SKILL.md]
 */
export function isWritableStorySection(heading: string): boolean {
  return isWritableSection(heading);
}

export interface CoverageGate {
  /** 'repo-config' when a threshold was parsed from config text; 'none' otherwise. */
  source: 'repo-config' | 'none';
  /** Parsed threshold percentage, or null when source === 'none'. Never a hard-coded constant. */
  threshold: number | null;
}

/**
 * Parse the cloned repo's test/CI config text for a line-coverage threshold.
 *
 * Supports jest, vitest, nyc, and c8 config formats (JSON and JS object literals).
 * Prefers "lines" over other metrics (branches, statements, functions) as the most
 * universal threshold signal.
 *
 * Returns `{ source: 'none', threshold: null }` when no threshold is found — NEVER falls
 * back to a hard-coded constant (80 / 95 are syntact-specific, not framework constants).
 * [Source: prd FR6]
 */
export function resolveCoverageGate(repoConfigText: string): CoverageGate {
  if (!repoConfigText || !repoConfigText.trim()) {
    return { source: 'none', threshold: null };
  }

  // Ordered by preference: lines > branches > statements > functions
  const patterns: RegExp[] = [
    /"lines"\s*:\s*(\d+(?:\.\d+)?)/,
    /\blines\s*:\s*(\d+(?:\.\d+)?)/,
    /"branches"\s*:\s*(\d+(?:\.\d+)?)/,
    /\bbranches\s*:\s*(\d+(?:\.\d+)?)/,
    /"statements"\s*:\s*(\d+(?:\.\d+)?)/,
    /\bstatements\s*:\s*(\d+(?:\.\d+)?)/,
    /"functions"\s*:\s*(\d+(?:\.\d+)?)/,
    /\bfunctions\s*:\s*(\d+(?:\.\d+)?)/,
  ];

  for (const pat of patterns) {
    const m = pat.exec(repoConfigText);
    if (m) {
      const threshold = parseFloat(m[1]);
      if (!isNaN(threshold) && threshold >= 0 && threshold <= 100) {
        return { source: 'repo-config', threshold };
      }
    }
  }

  return { source: 'none', threshold: null };
}

/**
 * The develop agent's `structuredOutput` contract. Read via `await result.object`.
 *
 * The deprecated `output`/`experimental_output` form is NOT used — `structuredOutput` is
 * a `.generate()`/`.stream()` execution option per `@mastra/core 1.38.0`, matching the
 * pattern established by `reviewAgent`. [Source: coding-standards.md#schemas-zod;
 * src/mastra/agents/develop-story/review-agent.ts]
 */
export const developOutputSchema = z.object({
  storyStatusWritten: z
    .string()
    .describe(
      'Verbatim status the agent set on the story doc (e.g. "In Progress" or "Ready for Review")',
    ),
  tasks: z
    .object({
      completed: z.number().int().min(0).describe('Number of tasks marked [x]'),
      total: z.number().int().min(0).describe('Total number of tasks in the story'),
    })
    .describe('Task checkbox counts after the agent ran this iteration'),
  testStatus: z
    .enum(['pass', 'fail', 'none'])
    .describe('"none" when no tests were run (e.g. no test command found in the clone)'),
  coverage: z
    .object({
      source: z
        .enum(['repo-config', 'none'])
        .describe(
          '"repo-config" when threshold was parsed from the clone\'s config; "none" when absent',
        ),
      threshold: z
        .number()
        .nullable()
        .describe(
          'Parsed threshold %, or null when source === "none". Never a hard-coded constant.',
        ),
      met: z
        .boolean()
        .nullable()
        .describe(
          'Whether the measured coverage met the threshold; null when source === "none" or not measurable',
        ),
    })
    .describe(
      'Coverage gate result — threshold always from repo config, never a hard-coded constant (FR6)',
    ),
  filesModified: z
    .array(z.string())
    .describe('Clone-relative target-repo paths modified by the agent in this iteration'),
  devAgentRecord: z
    .object({
      completionNotes: z.string().describe('Free-text summary of what the agent accomplished'),
      fileList: z
        .array(z.string())
        .describe('All files created / modified / deleted in the clone during this run'),
      debugLogRefs: z
        .array(z.string())
        .describe('References to debug log files or excerpts (empty when no debug info)'),
    })
    .describe('Dev Agent Record content to be written back to the story document'),
  blocker: z
    .object({
      halted: z.boolean().describe('True when the three-strikes cap was hit (FR7)'),
      reason: z
        .string()
        .nullable()
        .describe('Non-null explanation when halted === true; null on normal completion'),
    })
    .describe('FR7 three-strikes escalation signal; halted = false on normal completion'),
});

export type DevelopOutput = z.infer<typeof developOutputSchema>;
