import { z } from 'zod';

/**
 * Story 13.2 — the pure, zod-only approval-decision module.
 *
 * Holds the decision vocabulary, the canonical `{ decision, note? }` resume schema, the pure classifiers
 * (`isProceed`, `decisionToTerminalReason`), the immutable `approvalLog`/`pendingApproval` reducers, and
 * `resolveApprovalOutcome`. Imports `zod` ONLY (no `@mastra/core`) so it loads under
 * `node --experimental-strip-types` and gets a co-located `.spec.ts`. Named exports, no default;
 * relative-import-free. [story.13.2 AC1/AC2/AC3; project memory — test-runner-strip-types-constraints]
 */

/**
 * The decision vocabulary shared by the four shipped gates. approve/deny serve pre-finalise (13.3);
 * continue/abort/override serve on-halt (13.4); the clarifications gates (13.7/13.8) reuse approve/deny
 * and EXTEND the resume payload with answers (out of scope here). [story.13.2 AC1/AC2; epic.13 §13.3/13.4]
 */
export const approvalDecisionEnum = z.enum(['approve', 'continue', 'override', 'deny', 'abort']);
export type ApprovalDecision = z.infer<typeof approvalDecisionEnum>;

/** The canonical `{ decision, note? }` step resumeSchema (AC1). 13.7/13.8 extend, not replace, this. */
export const approvalResumeSchema = z.object({
  decision: approvalDecisionEnum,
  note: z.string().optional(),
});
export type ApprovalResume = z.infer<typeof approvalResumeSchema>;

const PROCEED_DECISIONS: ReadonlySet<ApprovalDecision> = new Set([
  'approve',
  'continue',
  'override',
]);

/** True ⇒ the run proceeds past the gate; false ⇒ teardown (deny/abort). Pure. */
export function isProceed(decision: ApprovalDecision): boolean {
  return PROCEED_DECISIONS.has(decision);
}

/**
 * Map a teardown decision onto the cleanup.ts TerminalReason deny/abort union — the discriminator
 * `classifyCleanup` reads to choose CLEANUP (rm working dir + sandbox, FR23). 'abort' → 'abort',
 * everything else that is not a proceed → 'deny'. NEVER returns 'halt' (that would PRESERVE the dir).
 * [story.13.2 AC2; cleanup.ts:20,31-41]
 */
export function decisionToTerminalReason(decision: ApprovalDecision): 'deny' | 'abort' {
  return decision === 'abort' ? 'abort' : 'deny';
}

export interface ApprovalLogEntry {
  gate: string;
  decision: string;
  at: string;
  by?: string;
}

/** Immutable append to state.approvalLog (FR24). Returns a NEW array; never mutates the input. */
export function appendApprovalLog(
  log: ApprovalLogEntry[] | undefined,
  entry: ApprovalLogEntry,
): ApprovalLogEntry[] {
  return [...(log ?? []), entry];
}

export interface PendingApproval {
  gate: string;
  payload: unknown;
  requestedAt: string;
}

/** Build the state.pendingApproval object (state.ts:247-254). payload carries gate context only — NFR8. */
export function buildPendingApproval(
  gate: string,
  payload: unknown,
  requestedAt: string,
): PendingApproval {
  return { gate, payload, requestedAt };
}

export type ApprovalOutcome =
  | { kind: 'proceed'; decision: ApprovalDecision; note?: string; logEntry: ApprovalLogEntry }
  | {
      kind: 'teardown';
      decision: ApprovalDecision;
      note?: string;
      terminalReason: 'deny' | 'abort';
      logEntry: ApprovalLogEntry;
    };

/**
 * Validate the resumeData against approvalResumeSchema (THROWS on a bogus/empty decision — a gate must
 * never proceed on garbage), then classify into proceed vs teardown and build the approvalLog row.
 * Pure — the step wrapper threads state mutations around it. [story.13.2 AC1/AC2/AC3]
 */
export function resolveApprovalOutcome(args: {
  gate: string;
  resumeData: unknown;
  at: string;
  by?: string;
}): ApprovalOutcome {
  const { decision, note } = approvalResumeSchema.parse(args.resumeData); // throws → caller stays suspended
  const logEntry: ApprovalLogEntry = {
    gate: args.gate,
    decision,
    at: args.at,
    ...(args.by ? { by: args.by } : {}),
  };
  if (isProceed(decision)) {
    return { kind: 'proceed', decision, note, logEntry };
  }
  return {
    kind: 'teardown',
    decision,
    note,
    terminalReason: decisionToTerminalReason(decision),
    logEntry,
  };
}
