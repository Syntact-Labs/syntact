/**
 * Offline eval harness — replays the project's own historical QA/review artifacts through the live
 * `qaStoryAgent` / `reviewAgent` and reports how often the agent agrees with the recorded decision.
 *
 * Makes real LLM calls (needs `GOOGLE_API_KEY`) → run manually / nightly, NOT per-PR. Read-only:
 * it loads ground-truth labels, calls the agents, and prints metrics. It never writes artifacts or
 * mutates pipeline state (ADR 0001).
 *
 * Usage:
 *   npm run eval -- [--dataset gate|review|all] [--limit N]
 *
 * `--limit N` bounds cost (the full corpus is ~82 gate + ~127 review artifacts). The gate dataset
 * excludes WAIVED records (human overrides have no reproducible decision).
 */
import { RequestContext } from '@mastra/core/request-context';
import { qaAgentOutputSchema } from '../agents/shared/qa-gate-output';
import { reviewOutputSchema } from '../agents/shared/review-output';
import { mastra } from '../index';
import { extractJsonObject, jsonStructuredOutput } from '../pipeline/agents/require-agent-object';
import {
  type GateDecision,
  loadGateDataset,
  loadReviewDataset,
  type ReviewVerdict,
} from './dataset-loaders';

interface Args {
  dataset: 'gate' | 'review' | 'all';
  limit: number | null;
}

function parseArgs(argv: string[]): Args {
  let dataset: Args['dataset'] = 'all';
  let limit: number | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dataset') dataset = argv[++i] as Args['dataset'];
    else if (a === '--limit') limit = Number.parseInt(argv[++i], 10);
  }
  if (!['gate', 'review', 'all'].includes(dataset)) dataset = 'all';
  return { dataset, limit: Number.isFinite(limit as number) ? limit : null };
}

function buildRequestContext(): RequestContext {
  const rc = new RequestContext();
  // The agents' tools resolve repo paths through requestContext.workingDir (FR21). For an offline
  // replay we point it at the current checkout — tools that miss an artifact degrade gracefully and
  // the model still produces a judgment from the supplied context.
  rc.set('workingDir', process.cwd());
  return rc;
}

interface GateResult {
  total: number;
  scored: number;
  agreed: number;
  confusion: Record<string, number>;
}

async function evalGate(limit: number | null): Promise<GateResult> {
  const agent = mastra.getAgent('qaStoryAgent');
  const records = loadGateDataset(['docs']).filter((r) => r.expected.decision !== 'WAIVED');
  const slice = limit ? records.slice(0, limit) : records;
  const rc = buildRequestContext();
  const res: GateResult = { total: slice.length, scored: 0, agreed: 0, confusion: {} };

  for (const r of slice) {
    try {
      const out = await agent.generate(
        `Re-derive the QA gate decision (PASS / CONCERNS / FAIL) for the following recorded context. ${r.context}`,
        {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(qaAgentOutputSchema),
        },
      );
      // Recover a reasoning model's prose/fence-wrapped JSON (errorStrategy:'warn' keeps result.text).
      let obj = out.object;
      if (!obj) {
        const parsed = qaAgentOutputSchema.safeParse(extractJsonObject(out.text));
        if (parsed.success) obj = parsed.data;
      }
      const predicted = obj?.gate?.gate as GateDecision | undefined;
      if (!predicted) continue;
      res.scored++;
      const key = `${r.expected.decision}→${predicted}`;
      res.confusion[key] = (res.confusion[key] ?? 0) + 1;
      if (predicted === r.expected.decision) res.agreed++;
    } catch (err) {
      console.warn(`  ⚠️ gate eval failed for ${r.id}: ${(err as Error).message}`);
    }
  }
  return res;
}

interface ReviewResult {
  total: number;
  scored: number;
  agreed: number;
  confusion: Record<string, number>;
}

async function evalReview(limit: number | null): Promise<ReviewResult> {
  const agent = mastra.getAgent('reviewAgent');
  const records = loadReviewDataset(['docs']);
  const slice = limit ? records.slice(0, limit) : records;
  const rc = buildRequestContext();
  const res: ReviewResult = { total: slice.length, scored: 0, agreed: 0, confusion: {} };

  for (const r of slice) {
    try {
      const out = await agent.generate(
        `Re-derive the readiness verdict (GO / NO-GO) for the following recorded review context. ${r.context}`,
        {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(reviewOutputSchema),
        },
      );
      // Recover a reasoning model's prose/fence-wrapped JSON (errorStrategy:'warn' keeps result.text).
      let obj = out.object;
      if (!obj) {
        const parsed = reviewOutputSchema.safeParse(extractJsonObject(out.text));
        if (parsed.success) obj = parsed.data;
      }
      const predicted = obj?.verdict as ReviewVerdict | undefined;
      if (!predicted) continue;
      res.scored++;
      const key = `${r.expected.verdict}→${predicted}`;
      res.confusion[key] = (res.confusion[key] ?? 0) + 1;
      if (predicted === r.expected.verdict) res.agreed++;
    } catch (err) {
      console.warn(`  ⚠️ review eval failed for ${r.id}: ${(err as Error).message}`);
    }
  }
  return res;
}

function pct(n: number, d: number): string {
  return d === 0 ? 'n/a' : `${((100 * n) / d).toFixed(1)}%`;
}

async function main() {
  const { dataset, limit } = parseArgs(process.argv.slice(2));
  if (!process.env.GOOGLE_API_KEY) {
    console.error('❌ GOOGLE_API_KEY is not set — the eval makes real LLM calls. Aborting.');
    process.exit(1);
  }

  const summary: Record<string, unknown> = {};
  console.log(`\n=== Offline eval — dataset: ${dataset}${limit ? `, limit: ${limit}` : ''} ===\n`);

  if (dataset === 'gate' || dataset === 'all') {
    console.log('Replaying gate dataset through qaStoryAgent…');
    const g = await evalGate(limit);
    summary.gate = { ...g, agreement: pct(g.agreed, g.scored) };
    console.log(
      `  gate agreement: ${g.agreed}/${g.scored} (${pct(g.agreed, g.scored)}) over ${g.total} records`,
    );
    console.log(`  confusion (expected→predicted): ${JSON.stringify(g.confusion)}\n`);
  }
  if (dataset === 'review' || dataset === 'all') {
    console.log('Replaying review dataset through reviewAgent…');
    const r = await evalReview(limit);
    summary.review = { ...r, agreement: pct(r.agreed, r.scored) };
    console.log(
      `  review agreement: ${r.agreed}/${r.scored} (${pct(r.agreed, r.scored)}) over ${r.total} records`,
    );
    console.log(`  confusion (expected→predicted): ${JSON.stringify(r.confusion)}\n`);
  }

  console.log('=== JSON summary ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
