import { z } from 'zod';

/**
 * Pure, `@mastra/core`-free QA-fix output core for `qaFixAgent`.
 *
 * Imports only `zod` so this module loads under the configured test runner
 * (`node --experimental-strip-types --test "src/**\/*.spec.ts"`). All unit-testable decision logic
 * lives here (`prioritizeIssues` + the schemas); the `Agent` wrapper (`qa-fix-agent.ts`) and the
 * `createTool` wrappers that import `@mastra/core` have no `.spec.ts` and are verified by
 * `tsc --noEmit` + a throwaway harness. [Source: project memory — test-runner-strip-types-constraints]
 */

export const SEVERITY = ['low', 'medium', 'high'] as const;
export const OWNER = ['dev', 'sm', 'po'] as const;
export const NFR_STATUS = ['PASS', 'CONCERNS', 'FAIL'] as const;

/**
 * Gate-issue shape — mirrors `qaGateSchema.top_issues[]` (the gate produced by `qaStoryAgent`, 9.3).
 * Defined locally to keep this module free of cross-agent runtime imports (same self-contained
 * precedent as `qa-gate-output.ts`). CONSOLIDATION (wiring epic): the gate contract is duplicated
 * across `qa-gate-output.ts` and here — fold into one shared gate-shape module when Epic 10 wires
 * qaStory → qaFix. [Source: src/mastra/agents/develop-story/qa-gate-output.ts — qaGateSchema]
 */
export interface GateIssue {
  id: string;
  severity: (typeof SEVERITY)[number];
  finding: string;
  suggested_action: string;
  suggested_owner: (typeof OWNER)[number];
}

export interface NfrStatus {
  status: (typeof NFR_STATUS)[number];
  notes: string;
}

export interface NfrValidation {
  security: NfrStatus;
  performance: NfrStatus;
  reliability: NfrStatus;
  maintainability: NfrStatus;
}

// Clarification contract is shared across the develop-story agents — defined once in
// ./clarification.ts and re-exported here so this module's public surface is unchanged.
// [Source: prd FR28; consolidated from 9.1/9.3/9.4 duplicates]
import {
  clarificationSchema,
  isValidClarificationBatching,
  type Clarification,
} from './clarification.ts';
export { clarificationSchema, isValidClarificationBatching, type Clarification };

/**
 * The agent's `structuredOutput` contract, read via `result.object` (synchronous — NOT a Promise).
 * [Source: architecture/concepts/coding-standards.md#schemas-zod; story.9.4 §Data Models]
 */
export const qaFixOutputSchema = z.object({
  filesModified: z
    .array(z.string())
    .describe('Clone-relative target-repo paths of files modified by the fix'),
  issuesAddressed: z
    .array(z.string())
    .describe('Issue IDs from gate.top_issues[] that were acted on'),
  testStatus: z.enum(['pass', 'fail', 'none']).describe('Result of the post-fix runTestsTool run'),
  fixApproach: z
    .object({
      chosen: z.string().describe('The approach chosen for any ambiguous fix decision (D1)'),
      rationale: z
        .string()
        .describe('Why this approach was chosen — D1 autonomous-decision recording'),
    })
    .describe(
      'D1 autonomous fix-approach decision; always populated (records the dominant approach even when unambiguous)',
    ),
  clarifications: z
    .array(clarificationSchema)
    .max(12)
    .describe(
      'Step-2a fix-approach ambiguity questions; ALWAYS produced — suspension is Epic 13’s concern',
    ),
  blocker: z
    .object({
      halted: z.boolean(),
      reason: z.string().nullable(),
    })
    .describe(
      'halted=false under normal operation (the autonomous default); halted=true only when a fix is structurally impossible',
    ),
});

export type QaFixOutput = z.infer<typeof qaFixOutputSchema>;

// --- Decision logic (the testable heart of AC1) ---

/**
 * Map a `top_issues[]` entry to its NFR domain via the standard id prefix
 * (SEC-/PERF-/REL-/MNT-, case-insensitive — the gate emits both `SEC-1` and `sec-1` forms).
 * Returns `null` for non-NFR prefixes (TEST-/ARCH-/DOC-/REQ-), which never align to an NFR tier.
 * [Source: .claude/skills/qa-gate/SKILL.md §Issue Classification; qa-fix/SKILL.md §Step 2 examples (`sec-1`, `perf-1`)]
 */
export function issueNfrDomain(id: string): keyof NfrValidation | null {
  const lower = id.toLowerCase();
  if (lower.startsWith('sec')) return 'security';
  if (lower.startsWith('perf')) return 'performance';
  if (lower.startsWith('rel')) return 'reliability';
  if (lower.startsWith('mnt') || lower.startsWith('maint')) return 'maintainability';
  return null;
}

/**
 * Deterministic priority sort for the fix pass.
 *
 * 1. Filters to `suggested_owner === 'dev'` only — sm/po items are not code-fixable by the dev agent.
 * 2. Sorts by the 5-band order (lower band = fixed first):
 *      band 0 — `high` severity
 *      band 1 — issue's NFR domain is `FAIL`
 *      band 2 — `medium` severity
 *      band 3 — issue's NFR domain is `CONCERNS`
 *      band 4 — everything else (`low`)
 *    (`high` outranks NFR alignment; NFR `FAIL` outranks plain `medium`; matches the source order
 *     "high → NFR FAIL → medium → NFR CONCERNS → low".)
 * 3. Stable within a band — preserves `top_issues[]` order (Array.prototype.sort is stable in V8/Node).
 *
 * [Source: .claude/skills/qa-fix/SKILL.md §Step 2 Priority Order; story.9.4 §Data Models]
 */
export function prioritizeIssues(
  topIssues: GateIssue[],
  nfrValidation: NfrValidation,
): GateIssue[] {
  const devIssues = topIssues.filter((i) => i.suggested_owner === 'dev');

  const band = (issue: GateIssue): number => {
    if (issue.severity === 'high') return 0;
    const domain = issueNfrDomain(issue.id);
    const nfrStatus = domain ? nfrValidation[domain].status : undefined;
    if (nfrStatus === 'FAIL') return 1;
    if (issue.severity === 'medium') return 2;
    if (nfrStatus === 'CONCERNS') return 3;
    return 4;
  };

  return [...devIssues].sort((a, b) => band(a) - band(b));
}
