import type { WorkItemPipelineState } from '../../state/work-item-extension';

/**
 * Story 13.3 — the pure `pre-finalise` suspend-payload builder.
 *
 * Imports `zod`-free type-only `./state` (NO `@mastra/core`) so it loads under
 * `node --experimental-strip-types` and gets a co-located `.spec.ts`. Named export, no default.
 * [Source: project memory — test-runner-strip-types-constraints; approval-decision.ts:1 zod-only pattern]
 *
 * Build the `pre-finalise` suspend payload from already-resolved State — NO agent run (this is invoked
 * BEFORE the `finaliseAgent` accept-write). The agent's computed `dodBody` is deliberately NOT used: it
 * is produced by the same `.generate()` call that writes `status: accepted` (the "accept"), so computing
 * it here would violate "suspend BEFORE accept". The DoD summary is assembled from the QA gate verdict +
 * story metadata the QA loop already persisted to State.
 *
 * NFR8: the returned payload carries gate context only (gate name, story ids, PR URL, QA gate, a
 * human-readable summary) — NEVER a resolved secret/token. Tolerates `undefined` optional State fields
 * (`prUrl`/`lastQaGate`/`epicId`/`storyId`) and never throws. [Source: state.ts:142-156 lastQaGate/prUrl;
 * epic.13 §Story 13.3 AC1; NFR8]
 */
export function buildPreFinalisePayload(state: WorkItemPipelineState): Record<string, unknown> {
  const qaGate = state.lastQaGate ?? 'NONE';
  // `workItemId` is the work-item-agnostic id (story OR task); `?? storyId` covers a pre-genericization
  // snapshot (CR2). The payload key stays `storyId` for the gate-UI contract.
  const workItemId = state.workItemId ?? state.storyId;
  const storyRef = [state.epicId, workItemId].filter(Boolean).join('.') || 'story';
  return {
    gate: 'pre-finalise',
    epicId: state.epicId,
    storyId: workItemId,
    prUrl: state.prUrl,
    qaGate,
    dodSummary: `Story ${storyRef} — QA gate: ${qaGate}. Approve to accept the story, comment the DoD on the PR, and close the tracker issue.`,
  };
}
