import { z } from 'zod';
// Value import carries the `.ts` extension so this pure module resolves under the strip-types test
// runner (`node --experimental-strip-types`) — Node's runtime ESM resolver needs the extension for a
// relative value import, and `tsconfig.allowImportingTsExtensions` keeps `tsc --noEmit` happy. The
// `QaGate`/`Clarification` imports below are type-only (erased at runtime), so they need no extension.
import { approvalResumeSchema } from '../approval-decision.ts';
import type { QaGate } from '../../../agents/shared/qa-gate-output';
import type { Clarification } from '../../../agents/shared/clarification';

/**
 * Story 13.8 — pure helpers for the qa-clarifications gate (FR28).
 *
 * Imports `zod` + the zod-only `approval-decision` + the `QaGate`/`Clarification` TYPES only (no
 * `@mastra/core`), so it loads under `node --experimental-strip-types` and gets a co-located `.spec.ts`.
 * Named exports, no default. The qa-clarifications gate is a question/answer pause whose resume payload
 * is a documented SUPERSET of the canonical `{ decision, note? }` shape — the operator's per-question
 * answers ride alongside the proceed decision — PLUS an optional attributable `waiver: { approver,
 * reason }` that (only when both are present) converts the gate to WAIVED.
 * [Source: story.13.8 AC1/AC2; approval-decision.ts:21 "13.7/13.8 extend, not replace, this"; NFR8]
 */

/**
 * Build the suspend payload for either source point (qa-gate severity/waiver/priority, or qa-fix
 * approach) from the agent's already-produced `clarifications`. Gate context only — NFR8: the payload
 * carries the questions (and the agent's gate verdict), never a resolved secret/token.
 * [Source: story.13.8 AC1; NFR8]
 */
export function buildQaClarificationsPayload(
  point: 'qa-gate' | 'qa-fix',
  clarifications: Clarification[],
  context?: { gateVerdict?: string },
): Record<string, unknown> {
  return {
    gate: 'qa-clarifications',
    point,
    questionCount: clarifications.length,
    batches: clarifications,
    ...(context?.gateVerdict ? { gateVerdict: context.gateVerdict } : {}),
  };
}

/**
 * Superset of the canonical `{ decision, note? }` resume schema — adds the per-question answers (AC1)
 * and the optional attributable waiver (AC2). The primitive's resume leg `.parse`s with the BASE
 * `approvalResumeSchema` (non-strict — it ignores the extra `answers`/`waiver` keys), so it still logs
 * the proceed decision while this gate step separately extracts the answers and resolves the waiver.
 * The `.min(1)` on `approver`/`reason` is the AC2 guard: an empty-string waiver fails the schema.
 * [Source: approval-decision.ts:21-26; story.13.8 AC1/AC2]
 */
export const qaClarificationsResumeSchema = approvalResumeSchema.extend({
  answers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .default([])
    .describe('Operator answers to the batched QA clarifications (FR28).'),
  waiver: z
    .object({ approver: z.string().min(1), reason: z.string().min(1) })
    .optional()
    .describe('Attributable waiver — both fields required; converts the gate to WAIVED (FR28).'),
});
export type QaClarificationsResume = z.infer<typeof qaClarificationsResumeSchema>;

/**
 * Parse `resumeData` → answers; returns `[]` when absent/empty. Pure and defensive: the engine-level
 * `resumeSchema` already validated the resume on the way in (it throws there on a bad `decision`), so
 * `extractAnswers` uses `safeParse` and returns `[]` rather than throwing if handed a partial payload.
 * [Source: story.13.8 AC1/AC5]
 */
export function extractAnswers(resumeData: unknown): { question: string; answer: string }[] {
  const parsed = qaClarificationsResumeSchema.safeParse(resumeData);
  return parsed.success ? parsed.data.answers : [];
}

/**
 * Apply an attributable waiver to the gate (FR28) — the testable heart of AC2. Returns a NEW gate;
 * never mutates the input. WAIVED only when `resumeData.waiver` carries a non-empty approver AND reason
 * — otherwise the gate is returned UNCHANGED (the waiver is rejected and the gate stands). The existing
 * `isQaGateExit` (qa-loop-check.ts:43-49) then enforces the WAIVED+attribution exit, so this is the
 * single place the operator's approver is stamped in. [Source: story.13.8 AC2/IV1; qa-loop-check.ts:37-52]
 */
export function applyWaiverDecision(gate: QaGate, resumeData: unknown): QaGate {
  const parsed = qaClarificationsResumeSchema.safeParse(resumeData);
  const waiver = parsed.success ? parsed.data.waiver : undefined;
  if (!waiver) return gate; // no (or invalid) waiver requested — the gate stands at its agent verdict
  return {
    ...gate,
    gate: 'WAIVED',
    waiver: { active: true, reason: waiver.reason, approved_by: waiver.approver },
  };
}
