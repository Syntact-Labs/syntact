// Pure terminal-side helpers for the interactive pipeline runner (task.32).
//
// The only unit-testable logic in the runner is `parseClarificationAnswers` — it turns one raw stdin
// line per batched question into the `ClarificationSelection[]` that task.30's `mapClarificationsToResume`
// expects (emitting `{ label }` for a numbered/label pick and `{ text }` for the free-text "Other" path).
// `printBatches` reuses task.30's `renderClarificationsComment` with the `'runner'` footer so the terminal
// render and the tracker-comment render stay byte-identical.
//
// Run/tested via:  npm test  (node --experimental-strip-types — strip-safe: imports only zod-backed
//   pure modules + type-only `Clarification`, no `@mastra/core` in the load path).
//
// Relative imports carry the `.ts` extension (Node's runtime ESM resolver needs it for value imports;
// `tsconfig.allowImportingTsExtensions` keeps `tsc --noEmit` happy) — the `scripts/lite-mode.ts` convention.
import type { Clarification } from '../src/mastra/agents/shared/clarification.ts';
import {
  renderClarificationsComment,
  type ClarificationSelection,
  type ClarificationsPayload,
} from '../src/mastra/pipeline/gates/clarification-surface.ts';

/** Matches the free-text "Other" path: `Other: <free text>` (case-insensitive, leading token only). */
const OTHER = /^other\s*:\s*(.*)$/i;

/**
 * Pure: map one raw line per batched question to a `ClarificationSelection`.
 *
 * Each line is one of:
 *   - an option number  (`"2"`)            → `{ label: <that option's label> }`
 *   - an option label   (`"write"`, any case) → `{ label: <canonical label> }`
 *   - the free-text path (`"Other: use the legacy scope"`) → `{ text: "use the legacy scope" }`
 *
 * One line per batch (read separately by the runner) so a free-text answer may itself contain commas.
 * Throws on a count mismatch, an empty free-text answer, an out-of-range option number, or an unknown
 * label — every failure names the offending batch's `header` so the operator can re-answer.
 */
export function parseClarificationAnswers(
  rawLines: string[],
  batches: Clarification[],
): ClarificationSelection[] {
  if (rawLines.length !== batches.length) {
    throw new Error(`expected ${batches.length} answers, got ${rawLines.length}`);
  }
  return batches.map((b, i) => {
    const tok = rawLines[i].trim();
    const other = OTHER.exec(tok);
    if (other) {
      const text = other[1].trim();
      if (!text) throw new Error(`empty free-text answer for "${b.header}"`);
      return { text };
    }
    // Integer pick — guard '' (Number('') === 0) and non-integers explicitly with a digits-only test.
    if (/^\d+$/.test(tok)) {
      const opt = b.options[Number(tok) - 1];
      if (!opt) throw new Error(`option ${tok} out of range for "${b.header}"`);
      return { label: opt.label };
    }
    const byLabel = b.options.find((o) => o.label.toLowerCase() === tok.toLowerCase());
    if (!byLabel) throw new Error(`no option "${tok}" for "${b.header}"`);
    return { label: byLabel.label };
  });
}

/**
 * Render a suspended clarifications payload for the terminal, reusing task.30's comment renderer with the
 * `'runner'` footer ("Pick an option for each question in your terminal."). Keeping a single renderer means
 * the numbered question/option layout the operator sees in the terminal matches the tracker comment exactly.
 */
export function printBatches(payload: ClarificationsPayload): string {
  return renderClarificationsComment(payload, { footer: 'runner' });
}
