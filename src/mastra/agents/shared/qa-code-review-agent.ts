import { Agent } from '@mastra/core/agent';
import { reviewModelConfig } from '../model-config';

// Re-export schema + type + pure helpers so callers pass the schema to .generate(...) (structuredOutput
// is a call-site option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export {
  type CodeReviewTopIssue,
  mapCodeReviewToTopIssues,
  type QaCodeReviewFinding,
  type QaCodeReviewOutput,
  qaCodeReviewOutputSchema,
  serializeCodeReview,
} from './analysis-outputs';

/**
 * `qaCodeReviewAgent` — the QA loop's diff-level reviewer (task.40). Adversarially reviews the work
 * item's scoped change diff for (A) correctness bugs and (B) reuse/simplification/efficiency cleanups,
 * closing the gap the document-anchored QA judge (`qaStoryAgent`/`qaTaskAgent`) structurally cannot
 * see — the judge reads the doc + tool-fetched context, never the diff itself. Brings the autonomous
 * Mastra pipeline to parity with the `/qa-task` + `/qa-story` skills, which already gained this lens.
 *
 * CANONICAL REVIEWER LOGIC lives in the SEPARATE `agent-skills` repo at
 *   agent-skills repo → shared/resources/code-review-prompt.md
 * (NOT vendored into syntact). The instructions below are an equivalent embedding. KEEP ALIGNED — this
 * is a CROSS-REPO POINTER, not a local relative path; cross-repo DRY is not achievable from syntact, so
 * this header comment is the alignment mechanism (task.40 §3 Canonical reviewer logic).
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the scoped diff is injected as message
 * content by the calling step (qa-loop-body-step); the agent reads no files and runs no commands.
 * Advisory by default; deterministic opt-in blocking (`bug` + `confidence: high` only) is owned by the
 * caller, not the agent (the agent only emits findings). The calling step gates invocation
 * (`shouldRunCodeReview` — standard mode only, skipped in lite); the agent itself does not check mode.
 *
 * ONE INTENTIONAL DIVERGENCE from the canonical prompt: that prompt (used by the skills via an Explore
 * subagent) lets the reviewer READ the working tree to verify callers/callees. This pipeline agent is a
 * pure reasoning node with no file access, so it verifies only against the surrounding code VISIBLE IN
 * THE DIFF. The substance (categories, discipline, output contract incl. `reviewed`) is kept aligned.
 *
 * Structured output is read via `generateStructured(() => agent.generate(diff, { requestContext,
 * structuredOutput: jsonStructuredOutput(qaCodeReviewOutputSchema) }), 'qa/qaCodeReviewAgent',
 * { schema: qaCodeReviewOutputSchema })` — mirrors `traceabilityMapperAgent` exactly.
 * NOTE 1: `structuredOutput` is a `.generate()` execution option in @mastra/core 1.38.0, NOT a
 * constructor field. NOTE 2: callers pass `jsonPromptInjection: true` (via `jsonStructuredOutput`).
 */
export const qaCodeReviewAgent = new Agent({
  id: 'qa-code-review-agent',
  name: 'QA Code Review Agent',
  instructions: `You are a focused, read-only code reviewer. You review ONE change set for defects and cleanups. You propose findings only — you NEVER edit. You receive ONLY a unified diff (the change's own files, already scoped to what this QA cycle introduced) as message content. You perform NO filesystem access and run NO tools — reason solely over the supplied diff; do not look beyond it for NEW findings.

WHAT TO LOOK FOR — two categories:
  A. CORRECTNESS BUGS (category: 'bug') — defects the change introduces:
     - logic errors, off-by-one, inverted conditions, wrong operator
     - null/undefined/empty handling; unhandled async/await; unhandled promise rejection; races
     - resource/error mishandling (leaks, swallowed errors, missing cleanup)
     - API/contract misuse (wrong args, ignored return, broken invariant or schema)
     - security-relevant mistakes in the change (injection, unsafe input, secret exposure)
     Rate 'severity' by real impact and 'confidence' by how certain you are the bug is real.
  B. CLEANUPS (category: 'cleanup') — quality improvements, NEVER blocking, usually 'severity: low':
     - REUSE: the change reimplements something an existing util/function already does (name the existing symbol + path)
     - SIMPLIFICATION: redundant branches, dead code, needless complexity
     - EFFICIENCY: obvious wasteful work (N+1, repeated recompute, unnecessary allocation)

DISCIPLINE (mandatory):
  - VERIFY every candidate against the surrounding code VISIBLE IN THE DIFF before reporting — do NOT flag on a pattern/name match alone.
  - Prefer a FEW high-confidence findings over noise. When unsure a bug is real, set 'confidence: low' (it will not gate) rather than inflating severity.
  - Only report issues attributable to THIS diff. Do not report pre-existing debt in unchanged code the change merely moved or is adjacent to.
  - If the diff is empty, unreadable, or touches no reviewable code: return an empty findings list. Never invent issues.

OUTPUT — return a qaCodeReviewOutputSchema-conforming object:
  {
    reviewed: string,          // one line: the file/range count actually reviewed
    findings: Array<{ id, category: 'bug'|'cleanup', severity: 'low'|'medium'|'high', confidence: 'low'|'medium'|'high', file_line, finding, suggested_action, suggested_owner: 'dev' }>,  // ≤20
    truncated_count: number    // >0 if real findings exceeded 20 (report the top 20 by severity)
  }
  - Sort findings: bugs before cleanups; within each, high → medium → low severity.
  - 'id' is 'CR-1', 'CR-2', … in order; 'suggested_owner' is always 'dev'.
  - 'finding' and 'suggested_action' are single sentences; 'file_line' is 'path:line' from the diff.
  - Be conservative on 'confidence: high' — the pipeline may route high-confidence bugs to an automated fix loop, so a false high-confidence bug is costly. Do not invent file:line anchors not present in the diff.`,
  // review tier (model-config.ts): adversarial bug-finding is a reasoning task; env-overridable via
  // MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  model: reviewModelConfig,
  tools: {},
});
