import { z } from 'zod';
import type { Clarification } from '../../agents/shared/clarification';

/**
 * Task 30 — the pure clarification-surface module: the shared reuse seam for tasks 31–33.
 *
 * Turns a review/QA `clarifications` payload (stored on `pendingApproval.payload` when the opt-in
 * `review-clarifications` / `qa-clarifications` gate suspends) into (a) a legible Markdown comment for a
 * human (`renderClarificationsComment`) and (b) the gate's validated resume shape from a human's picks
 * (`mapClarificationsToResume`). Sibling in spirit to `approval-transport.ts`, but it renders the
 * batched questions+options legibly rather than JSON-dumping the payload.
 *
 * Imports only `zod` (value) and the type-only `Clarification` (erased at runtime) — no `@mastra/core`,
 * no runtime sibling `.ts` resolution — so it loads under `node --experimental-strip-types` and gets a
 * co-located `.spec.ts`. Named exports, no default. The resume schema is passed IN to the mapper as a
 * generic param, so this module never imports the gate payload/resume modules (keeping it dependency-
 * light and avoiding a cycle). [Source: project memory — test-runner-strip-types-constraints;
 * approval-transport.ts zod-free pattern; task.30 plan]
 */

/**
 * The stable HTML-comment marker that keys the clarification-request comment's marker-keyed upsert
 * (Story 8.1 adapter contract). Kept identical to `TRACKER_MARKERS.clarificationRequested`
 * (`tracker-hooks.ts`) — a single stable literal, duplicated rather than cross-imported so this pure
 * module keeps its strip-types-safe import discipline (mirrors how `APPROVAL_REQUEST_MARKER` duplicates
 * `TRACKER_MARKERS.approvalRequested`). A resumed/re-entered clarifications suspend edits the same
 * comment in place rather than posting a duplicate.
 */
export const CLARIFICATION_REQUEST_MARKER = '<!-- tracker:clarification-requested -->';

/**
 * A clarifications payload as stored on `pendingApproval.payload`. The review and QA gates share the
 * subset `{ gate, questionCount, batches }`; the QA builder additionally carries `point` (always) and
 * `gateVerdict` (optional). Both are surfaced under the heading when present.
 */
export type ClarificationsPayload = {
  gate: string;
  questionCount: number;
  batches: Clarification[];
  /** QA-only: which QA point raised the questions. */
  point?: 'qa-gate' | 'qa-fix';
  /** QA-only, optional: the agent's gate verdict at the time the questions were raised. */
  gateVerdict?: string;
};

/** Which surface the "how to answer" footer is written for. */
export type ClarificationFooter = 'runner' | 'comment' | 'skill';

/**
 * One human answer to one batched question: either a chosen option `label` OR a free-text `text`
 * (AskUserQuestion's always-available "Other" path). At least one must be present; free text wins when
 * supplied.
 */
export type ClarificationSelection = { label?: string; text?: string };

/** Runtime-validate the `unknown` payload subset (plus optional QA fields) before rendering. */
const clarificationsPayloadSchema = z.object({
  gate: z.string(),
  questionCount: z.number(),
  batches: z.array(
    z.object({
      question: z.string(),
      header: z.string(),
      options: z.array(z.object({ label: z.string(), description: z.string() })),
    }),
  ),
  point: z.enum(['qa-gate', 'qa-fix']).optional(),
  gateVerdict: z.string().optional(),
});

/** "How to answer" footer text per surface; `comment` is the default when none is supplied. */
const FOOTERS: Record<ClarificationFooter, string> = {
  comment: 'Reply with `N: <label>` per question, then resume the run.',
  runner: 'Pick an option for each question in your terminal.',
  skill: 'Answer the AskUserQuestion prompts above.',
};

function footerFor(footer: ClarificationFooter): string {
  return FOOTERS[footer];
}

/**
 * Pure: render a clarifications payload into a Markdown comment body. Marker first (so the adapter's
 * marker-keyed upsert converges), then the gate heading, an optional QA context line (`point` /
 * `gateVerdict`), an optional resume-label blockquote, then one numbered block per question with its
 * options, and a surface-specific footer. The payload arrives as `unknown` from `pendingApproval.payload`,
 * so it is parsed/validated here rather than trusted as a cast.
 */
export function renderClarificationsComment(
  payload: ClarificationsPayload,
  opts: { footer?: ClarificationFooter; resumeLabel?: string } = {},
): string {
  const parsed = clarificationsPayloadSchema.parse(payload);

  const lines = [
    CLARIFICATION_REQUEST_MARKER,
    `### ❓ Clarifications needed — \`${parsed.gate}\` (${parsed.questionCount})`,
    ...(parsed.point
      ? [
          `> Source: \`${parsed.point}\`${parsed.gateVerdict ? ` · verdict: ${parsed.gateVerdict}` : ''}`,
        ]
      : []),
    ...(opts.resumeLabel ? ['', `> ${opts.resumeLabel}`] : []),
  ];

  parsed.batches.forEach((b, i) => {
    lines.push('', `#### ${i + 1}. ${b.header}`, '', b.question, '');
    b.options.forEach((o, j) => {
      lines.push(`${j + 1}. **${o.label}** — ${o.description}`);
    });
  });

  lines.push('', footerFor(opts.footer ?? 'comment'));
  return lines.join('\n');
}

/**
 * Pure: map a human's per-question selections back into a gate resume object. Zips `batches` with
 * `selections` (a length mismatch throws); for each, free text wins when supplied (the "Other" path),
 * otherwise the chosen option `label` is resolved against the batch's options (an unknown label that is
 * not free text throws). The assembled `{ decision: 'approve', answers }` is parsed through the supplied
 * gate resume schema (review or QA), so the return value is already gate-correct.
 */
export function mapClarificationsToResume<S extends z.ZodTypeAny>(
  batches: Clarification[],
  selections: ClarificationSelection[],
  resumeSchema: S,
): z.infer<S> {
  if (batches.length !== selections.length) {
    throw new Error(
      `clarification map: ${batches.length} questions but ${selections.length} answers`,
    );
  }

  const answers = batches.map((b, i) => {
    const sel = selections[i];
    // Free-text wins when supplied (the "Other" path); otherwise resolve the chosen option label.
    if (sel.text != null && sel.text !== '') {
      return { question: b.question, answer: sel.text };
    }
    const picked = b.options.find((o) => o.label === sel.label);
    if (!picked) {
      throw new Error(
        `clarification map: "${sel.label ?? ''}" is neither a known option nor free-text for "${b.header}"`,
      );
    }
    return { question: b.question, answer: picked.label };
  });

  return resumeSchema.parse({ decision: 'approve', answers });
}
