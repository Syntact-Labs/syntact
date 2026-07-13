// NOTE: `.ts` extensions are REQUIRED here (not the usual extensionless style): this pure helper is
// loaded at runtime by `develop-loop-check.spec.ts` under `node --experimental-strip-types`, whose
// native ESM resolver does not add extensions (same constraint as `review-skip-check.ts`). tsc
// accepts the extensions (allowImportingTsExtensions). `normalizeStatus` is the pure export added to
// `story-status.ts` by Story 10.3 Task 2a (Story 10.2 did NOT export it). [story.10.3 §File Locations]
import { normalizeStatus } from '../../tools/develop-story/story-status.ts';

/** Outer develop-loop iteration cap (NFR1). Enforced inside develop-loop-body-step, NOT by .dountil. */
export const MAX_ITER = 5;

/**
 * Pure exit predicate for the `.dountil` develop loop (Story 10.3).
 *
 * Returns `true` (exit the loop) when:
 *   - the normalized develop status is `ready-for-review` (success) OR `accepted` (terminal — FR6), or
 *   - the loop body set `developHalted` (cap / stall / three-strikes / unexpected status — R3-1).
 * Returns `false` (continue) otherwise, including the initial state where both fields are unset.
 *
 * Called as the exit condition in:
 *   .dountil(developLoopBodyStep, (state) => shouldExitDevelopLoop(state))
 *
 * MUST remain side-effect-free — no state writes, no I/O. The iteration cap and all state mutations
 * live in develop-loop-body-step; this predicate only reads. [story.10.3 §.dountil Operator API]
 */
export function shouldExitDevelopLoop(state: {
  developStatus?: string;
  developHalted?: boolean;
}): boolean {
  const normalized = normalizeStatus(state.developStatus ?? null);
  if (normalized === 'ready-for-review' || normalized === 'accepted') return true;
  if (state.developHalted === true) return true;
  return false;
}
