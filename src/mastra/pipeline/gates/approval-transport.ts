import type { ApprovalLogEntry, PendingApproval } from './approval-decision';

/**
 * Story 13.5 — the pure approval-transport rendering module.
 *
 * Turns the Story-13.2 `pendingApproval` into a Markdown tracker comment (the suspend-pass transport)
 * and the `approvalLog` entries into `## Approvals` report rows (the resume-pass audit surface). Imports
 * `zod`-free, type-only `./approval-decision` ONLY (no `@mastra/core`, no runtime sibling `.ts`
 * resolution) so it loads under `node --experimental-strip-types` and gets a co-located `.spec.ts`.
 * Named exports, no default. [Source: project memory — test-runner-strip-types-constraints;
 * approval-decision.ts:1 zod-only pattern; epic.13 §Story 13.5]
 *
 * NFR8: `renderApprovalRequestComment` renders the `pendingApproval.payload`, which is gate-context-only
 * by the 13.2 `buildPayload` contract — there is NO token channel here, so no resolved secret can leak
 * into the rendered comment.
 */

/**
 * The stable HTML-comment marker that keys the approval-request comment's marker-keyed upsert (Story
 * 8.1 adapter contract). Kept identical to `TRACKER_MARKERS.approvalRequested` (`tracker-hooks.ts`) — a
 * single stable literal so a resumed/re-entered suspend edits the same comment in place rather than
 * posting a duplicate (IV2). [Source: tracker-adapter.ts:83-88 marker-keyed upsert]
 */
export const APPROVAL_REQUEST_MARKER = '<!-- tracker:approval-requested -->';

export interface ApprovalCommentOpts {
  /** Surfaced as a blockquote under the heading — the gate's human-readable resume prompt. */
  resumeLabel?: string;
  /** "How to respond" footer; defaults to the MVP surface (Mastra Studio + `run.resume()`). */
  howToRespond?: string;
}

/**
 * Pure: render a `pendingApproval` into a Markdown comment body. Carries the gate name, the requested-at
 * timestamp, the resume label, and the gate-context payload (NFR8 — never a token). The marker itself is
 * passed separately to the tracker hook (the adapter keys the upsert on it), not embedded here.
 */
export function renderApprovalRequestComment(
  pending: PendingApproval,
  opts: ApprovalCommentOpts = {},
): string {
  const lines = [
    `### 🔔 Approval required — \`${pending.gate}\``,
    '',
    `Requested at: ${pending.requestedAt}`,
    ...(opts.resumeLabel ? ['', `> ${opts.resumeLabel}`] : []),
    '',
    '<details><summary>Request context</summary>',
    '',
    '```json',
    JSON.stringify(pending.payload, null, 2), // payload is gate-context-only by the 13.2 buildPayload contract
    '```',
    '',
    '</details>',
    '',
    opts.howToRespond ??
      'Respond in Mastra Studio (the suspended-run UI) or programmatically via ' +
        '`run.resume({ requestContext, resumeData: { decision, note? } })`.',
  ];
  return lines.join('\n');
}

/**
 * Pure: render `approvalLog` entries into `## Approvals` report bullet rows (`gate · decision · at · by?`).
 * `by` is appended only when the transport supplied an approver identity (absent for the MVP
 * Studio/`run.resume()` surface — `approvalResumeSchema` carries no identity channel). [Source:
 * approval-decision.ts:45-50 ApprovalLogEntry; AC3]
 */
export function renderApprovalDecisionRows(log: readonly ApprovalLogEntry[]): string[] {
  return log.map((e) => `- **${e.gate}** · ${e.decision} · ${e.at}${e.by ? ` · by ${e.by}` : ''}`);
}
