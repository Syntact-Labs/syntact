/**
 * The shared `Finding` schema for the closed-loop eval framework's findings→task loop (task.67).
 *
 * A `Finding` is one structural regression emitted by `diffRunReport` (task.64): a `stable`-field (or
 * invariant / budget) mismatch between a committed baseline {@link RunReport} and a freshly-produced one.
 * task.67 lifts the shape out of `run-report-diff.ts` into this dedicated module as a zod schema so it can
 * be (a) VALIDATED when a runner persists `./.e2e/findings/<scenario>.json` and (b) READ BACK by the
 * advisory `findings-to-task-stub` generator — and ENRICHES it with two fields the inline 6-field shape
 * lacked:
 *   • `frameworkSha` — the framework commit under test that regressed (from `actual.meta.frameworkSha`,
 *     already on every `RunReport`), so a generated stub can name the exact SHA.
 *   • `stage?`       — optional routing-stage context for stage-scoped field regressions (the furthest
 *     stage the run reached when a terminal signal flipped); omitted when not stage-scoped.
 *
 * MUST stay **`@mastra/core`-free** (zod only) so this module + its `.spec.ts` load under
 * `node --experimental-strip-types --test` (`npm test`). [project memory — test-runner-strip-types-constraints]
 */
import { z } from 'zod';

/**
 * Regression severity — a changed acceptance/terminal signal is `high`; loop-shape / gate-verdict shifts
 * are `medium`; counters are `low`. (Mirrors the `FIELD_SEVERITY` ranking in `run-report-diff.ts`.)
 */
export const findingSeveritySchema = z
  .enum(['high', 'medium', 'low'])
  .describe('Regression severity: high (acceptance/terminal), medium (shape/gate), low (counter)');

export type FindingSeverity = z.infer<typeof findingSeveritySchema>;

/**
 * One structural regression: what changed, in which run/variant, from what, to what, how much it matters,
 * and on which framework SHA. `expected`/`actual` are `unknown` — a stable field can be a string, boolean,
 * number, or null. `stage` is present only for stage-scoped fields (see module header).
 */
export const findingSchema = z
  .object({
    scenario: z.string().describe('Scenario / work-item kind (from the actual report meta.kind)'),
    variant: z.string().describe('Runner variant ("file" | "live")'),
    field: z.string().describe('The stable / invariant / budget field that regressed'),
    stage: z
      .string()
      .optional()
      .describe(
        'Routing-stage context for stage-scoped regressions; omitted when not stage-scoped',
      ),
    expected: z.unknown().describe('Baseline (expected) value'),
    actual: z.unknown().describe('Actual (observed) value'),
    severity: findingSeveritySchema,
    frameworkSha: z
      .string()
      .describe('Framework commit under test that regressed (actual.meta.frameworkSha)'),
    // task.86 — run-level terminal gate reason (from actual.volatile.gateReason), attached to each
    // finding of a non-accepted run so the generated `.stub.md` names WHY the gate did not accept —
    // without a re-run. Optional/nullable: absent for pre-v6 reports and runs that parsed no gate.
    gateReason: z
      .object({
        verdict: z.string(),
        issueCount: z.number(),
        topFindings: z.array(z.string()),
        severities: z.record(z.string(), z.number()),
        cosmetic: z.boolean(),
      })
      .nullable()
      .optional()
      .describe(
        'task.86 — distilled terminal QA gate reason (run-level; from actual.volatile.gateReason). ' +
          'Names the cause of a non-acceptance in the generated stub. null when no gate was parsed.',
      ),
  })
  .describe('One structural regression — the unit of the findings→task loop');

export type Finding = z.infer<typeof findingSchema>;

/** An array of findings, as persisted to `./.e2e/findings/<scenario>.json`. */
export const findingsArraySchema = z.array(findingSchema);

/** Parse + validate a findings array from its JSON text. Throws on schema mismatch. */
export function parseFindings(json: string): Finding[] {
  return findingsArraySchema.parse(JSON.parse(json));
}

/**
 * Serialize findings to canonical pretty JSON (2-space, trailing newline) for persisting. VALIDATES before
 * writing — a builder that forgets an enriched field fails here rather than emitting a malformed artifact
 * the generator later chokes on. Mirrors `serializeRunReport`.
 */
export function serializeFindings(findings: Finding[]): string {
  return `${JSON.stringify(findingsArraySchema.parse(findings), null, 2)}\n`;
}
