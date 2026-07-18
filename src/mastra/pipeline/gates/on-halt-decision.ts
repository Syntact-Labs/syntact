import { z } from 'zod';

/**
 * Story 13.4 — the pure, zod-only `on-halt` decision/escalation module.
 *
 * Holds the on-halt decision vocabulary (a closed `continue`/`override`/`abort` subset of the shared
 * Story-13.2 `approvalDecisionEnum`) and the escalation-payload builder. Imports `zod` ONLY (no
 * `@mastra/core`, no relative imports) so it loads under `node --experimental-strip-types` and gets a
 * co-located `.spec.ts`. Named exports, no default. [Source: story.13.4 AC1/AC2; epic.13 §Story 13.4;
 * approval-decision.ts:1 zod-only pattern; project memory — test-runner-strip-types-constraints]
 */

/**
 * The on-halt decision vocabulary. `continue`/`override` are proceed decisions (the operator resolved
 * the blocker out-of-band and wants the run to advance past the halt); `abort` is the teardown decision
 * (`terminalReason='abort'` → FR23 cleanup). This is a closed subset of the shared `approvalDecisionEnum`
 * — `approve`/`deny` are NOT valid on-halt decisions. [Source: approval-decision.ts approvalDecisionEnum,
 * isProceed; epic.13 §Story 13.4 AC1]
 */
export const onHaltResumeSchema = z.object({
  decision: z.enum(['continue', 'override', 'abort']),
  note: z.string().optional(),
});
export type OnHaltResume = z.infer<typeof onHaltResumeSchema>;

/**
 * Assemble the on-halt suspend payload from the escalation context — the same reason string the HALT
 * site writes to the implementation report. The escalation artifact "travels as the suspend payload's
 * context" (AC2) by carrying that reason string here.
 *
 * NFR8: escalation context ONLY (gate name, site, stage, reason) — NEVER a resolved secret/token.
 * [Source: epic.13 §Story 13.4 AC2; NFR8; qa-loop-body-step.ts appendToReport escalation strings]
 */
export function buildHaltPayload(args: {
  site: string;
  escalation: string;
  stage: string;
}): Record<string, unknown> {
  return { gate: 'on-halt', site: args.site, stage: args.stage, escalation: args.escalation };
}
