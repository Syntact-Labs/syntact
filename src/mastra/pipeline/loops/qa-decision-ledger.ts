// Pure, `@mastra/core`-free QA decision-ledger helpers (task.98).
//
// Imports nothing — safe to load directly in `qa-decision-ledger.spec.ts` under
// `node --experimental-strip-types --test`. Mirrors the `qa-loop-check.ts` pure-helper pattern: all
// state mutation lives in `qa-loop-body-step`; these helpers only build/append/render. The ledger is a
// bounded per-cycle record of the judge's verdict + issues + fix disposition, persisted in pipeline
// state and rendered into the cycle-≥2 judge preamble with an anti-relitigation instruction — the
// input-contract change that stops the trigger-run relitigation ping-pong (dogfood 2026-07-10 run3).
// [Source: task.98 Phase 3]

/** Hard caps applied at WRITE time so prompt growth stays O(cycles) and state stays small (≤~2KB). */
export const LEDGER_FINDING_MAX = 240;
export const LEDGER_ACTION_MAX = 160;
export const LEDGER_DISPOSITION_MAX = 200;
export const LEDGER_MAX_ISSUES = 8;

/** One persisted ledger entry — structurally matches `pipeline-state.ts` `qaDecisionLedger[]`. */
export interface QaLedgerEntry {
  cycle: number;
  gate: string;
  issues: { id: string; severity: string; finding: string; suggested_action: string }[];
  fixDisposition: string;
}

/**
 * Build a bounded ledger entry from this cycle's gate. Issues are capped at {@link LEDGER_MAX_ISSUES}
 * and each `finding`/`suggested_action` truncated — never store unbounded judge prose in state. Missing
 * fields degrade to empty strings (the entry always satisfies the state schema's required-string shape).
 */
export function buildQaLedgerEntry(
  cycle: number,
  gate: {
    gate: string;
    top_issues: readonly {
      id?: string;
      severity?: string;
      finding?: string;
      suggested_action?: string | null;
    }[];
  },
  fixDisposition: string,
): QaLedgerEntry {
  return {
    cycle,
    gate: gate.gate,
    issues: gate.top_issues.slice(0, LEDGER_MAX_ISSUES).map((i) => ({
      id: i.id ?? '',
      severity: i.severity ?? '',
      finding: (i.finding ?? '').slice(0, LEDGER_FINDING_MAX),
      suggested_action: (i.suggested_action ?? '').slice(0, LEDGER_ACTION_MAX),
    })),
    fixDisposition: fixDisposition.slice(0, LEDGER_DISPOSITION_MAX),
  };
}

/** Append an entry to the prior ledger (immutable — returns a new array; `undefined` prior ⇒ single-entry array). */
export function appendQaLedgerEntry(
  prior: QaLedgerEntry[] | undefined,
  entry: QaLedgerEntry,
): QaLedgerEntry[] {
  return [...(prior ?? []), entry];
}

/**
 * Render the decision ledger into a compact judge-preamble block with the anti-relitigation instruction.
 * The instruction is the core deliverable (task.98 Phase 3) and encodes three rules:
 *   (a) SETTLED-unless-touched — do not re-open an aspect a prior cycle adjudicated unless the LATEST
 *       qa-fix diff touched it;
 *   (b) reversal ⇒ conflict-not-directive — a belief that a prior directive was wrong is reported as a
 *       single advisory `conflict` finding naming the contradicted cycle, NOT a reversing dev directive;
 *   (c) latest-diff-in-scope — NEW defects introduced by the most recent fix are reported normally
 *       (prevents the R2 rubber-stamping risk).
 * Returns '' for an absent/empty ledger (the caller then renders no ledger block). Side-effect-free.
 */
export function renderDecisionLedger(ledger: QaLedgerEntry[] | undefined): string {
  if (!ledger || ledger.length === 0) return '';
  const rows = ledger.map((e) => {
    const issues = e.issues.length
      ? e.issues
          .map(
            (i) =>
              `${i.id || '?'} (${i.severity || '?'}) "${i.finding}"` +
              (i.suggested_action ? ` → action "${i.suggested_action}"` : ''),
          )
          .join(' | ')
      : 'no issues';
    return `Cycle ${e.cycle} — ${e.gate}: ${issues} | fix: ${e.fixDisposition}`;
  });
  return [
    `## Prior QA adjudications (decision ledger — cycles 1..${ledger.length})`,
    'You have adjudicated this work item before. The entries below are SETTLED decisions:',
    '- Do NOT re-open an aspect a prior cycle adjudicated UNLESS the LATEST qa-fix diff touched it.',
    "- If you believe a prior cycle's directive was wrong, report it as a SINGLE advisory `conflict`" +
      ' finding naming the contradicted cycle — do NOT issue a reversing dev-actionable directive.',
    '- The latest diff IS fully in scope: NEW defects introduced by the most recent fix must be reported' +
      ' exactly as normal (severity per evidence).',
    '',
    ...rows,
  ].join('\n');
}
