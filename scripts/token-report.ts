/**
 * CLI: render the durable token report (task.113, Phase 5) from the committed universal ledger
 * (`docs/testing/token-ledger.jsonl`) — per-run + per-stage aggregates that no longer depend on the
 * gitignored `.e2e/archive`. Usage: `npm run token-report` (optional `-- <ledger-path>` override).
 *
 * Thin shell over the pure `buildTokenReport` in `src/mastra/evals/token-report.ts`.
 */
import { buildTokenReport } from '../src/mastra/evals/token-report.ts';

const ledgerPath = process.argv[2];
console.log(buildTokenReport(ledgerPath));
