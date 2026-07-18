import { z } from 'zod';

/**
 * Canonical names of the four v1 supervised-execution gates. Single source of truth for the registry;
 * `state.ts` / `input-schema.ts` keep their own literal enums (Epic 12, not reshaped here) and the
 * co-located parity spec keeps all three in lockstep. [story.13.1 AC1-AC3]
 */
export const APPROVAL_GATE_NAMES = [
  'review-clarifications',
  'qa-clarifications',
  'pre-finalise',
  'on-halt',
] as const;

export type ApprovalGate = (typeof APPROVAL_GATE_NAMES)[number];

/** Zod enum mirror of the canonical tuple (parity-checked against state/input schemas in the spec). */
export const approvalGateEnum = z.enum(APPROVAL_GATE_NAMES);

export interface GateRegistryEntry {
  /** Owning step `id` (== the `currentStage` label where a step writes one), or '*' for a
   *  cross-cutting gate (on-halt) that owns no single stage. */
  stage: string;
  /** True ⇒ the gate is not bound to a single stage (fires at any matching site, e.g. HALT). */
  crossCutting: boolean;
  /** Human-readable role; surfaced in audit/Studio context by later stories. */
  description: string;
}

/**
 * Gate name → the stage that owns its suspend site. Behaviour (suspend/resume, deny→bail, waiver) is
 * layered by Stories 13.2-13.8; this story only declares the wiring map + pure guards. [story.13.1 AC3]
 */
export const GATE_REGISTRY: Record<ApprovalGate, GateRegistryEntry> = {
  'review-clarifications': {
    stage: 'review-story',
    crossCutting: false,
    description: 'Restores the review interview (QP1-QP3) on the FR5 review stage (Story 13.7).',
  },
  'qa-clarifications': {
    stage: 'qa-loop-body',
    crossCutting: false,
    description:
      'Restores the QA interview + attributable waiver inside the FR9 QA loop (Story 13.8).',
  },
  'pre-finalise': {
    stage: 'finalise',
    crossCutting: false,
    description: 'Suspends before the irreversible FR10 finalise side-effects (Story 13.3).',
  },
  'on-halt': {
    stage: '*',
    crossCutting: true,
    description:
      'Turns a terminal HALT into an awaited continue/abort/override decision (Story 13.4).',
  },
};

/**
 * Pure no-op guard: is `gate` opted-in for this run? Returns false for an empty/absent list — the
 * autonomous-baseline guarantee (FR19/FR24). Every concrete gate step (13.2+) calls this first.
 */
export function isGateActive(gates: readonly string[] | undefined, gate: ApprovalGate): boolean {
  return Array.isArray(gates) && gates.includes(gate);
}

/**
 * Active gates owned by `stage`: those whose registry `stage` matches, plus any active cross-cutting
 * gate (which owns no single stage). Pure — used by later gate steps to decide whether to suspend.
 */
export function gatesForStage(stage: string, gates: readonly string[] | undefined): ApprovalGate[] {
  if (!Array.isArray(gates) || gates.length === 0) return [];
  return APPROVAL_GATE_NAMES.filter((g) => {
    if (!gates.includes(g)) return false;
    const entry = GATE_REGISTRY[g];
    return entry.crossCutting || entry.stage === stage;
  });
}
