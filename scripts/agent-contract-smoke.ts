// Live agent-contract smoke for the develop-task agents (task.38).
//
// Calls each of the six develop-task ROLE agents (and, with --helpers, the five analysis-tier helpers)
// through the EXACT production wrapper — `generateStructured(() => agent.generate(prompt,
// { requestContext, structuredOutput: jsonStructuredOutput(schema) }), label, { schema })` — and asserts
// the returned `object` parses against that agent's real output schema on the *actually configured*
// model tier. It spends a small number of tokens, so it is GUARDED: a bare invocation prints usage and
// exits 0 (zero spend). It provisions NO repo/branch/PR/tracker — just a throwaway `mkdtempSync`
// working dir so the tool-bearing agents' `repoRoot(requestContext)` resolves instead of throwing.
//
// The single highest-likelihood blocker of a live dogfood run is structured-output FENCING — reasoning
// models wrapping JSON in prose / ```json fences Mastra can't parse (see project memory
// `deepseek-structured-output-fence`). This smoke isolates that risk per-agent/per-tier, distinguishing
// a first-shot success from a fence-fallback recovery so silent fragility is visible.
//
// Run:  npm run smoke:agents -- --run            (default Gemini tiers)
//       npm run smoke:agents -- --run --helpers  (+ analysis-tier helpers)
//       SMOKE=1 npm run smoke:agents             (env guard instead of the flag)
//   Re-run after switching MODEL_TIER_* (e.g. MODEL_TIER_CODE=openmodel/<id>) to confirm the gateway
//   path still parses — the check doubles as a tier-swap gate. (package.json wires
//   `node --env-file-if-exists=.env --import tsx scripts/agent-contract-smoke.ts`; `tsx` is required
//   because this pulls `@mastra/core` via the agent modules, which does not load under
//   `node --experimental-strip-types`. Relative imports carry `.ts` per the scripts/ convention.)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RequestContext } from '@mastra/core/request-context';
import {
  generateStructured,
  jsonStructuredOutput,
} from '../src/mastra/pipeline/agents/require-agent-object.ts';
import { WORKING_DIR_KEY } from '../src/mastra/pipeline/tools/repo-root.ts';
import {
  type ModelTier,
  configureOpenModelEnv,
  resolveTierModel,
} from '../src/mastra/agents/model-config.ts';
// One module per agent — each re-exports its own output schema, so a schema rename breaks the smoke at
// author time (these are the AGENT output schemas in agents/shared/*-output.ts, NOT the *StepOutputSchema
// envelopes in the *-step.ts files).
import {
  reviewTaskAgent,
  reviewOutputSchema,
} from '../src/mastra/agents/develop-task/review-task-agent.ts';
import {
  developTaskAgent,
  developOutputSchema,
} from '../src/mastra/agents/develop-task/develop-task-agent.ts';
import {
  qaTaskAgent,
  qaAgentOutputSchema,
} from '../src/mastra/agents/develop-task/qa-task-agent.ts';
import {
  qaFixTaskAgent,
  qaFixOutputSchema,
} from '../src/mastra/agents/develop-task/qa-fix-task-agent.ts';
import {
  finaliseTaskAgent,
  finaliseOutputSchema,
} from '../src/mastra/agents/develop-task/finalise-task-agent.ts';
import {
  commitTaskAgent,
  commitOutputSchema,
} from '../src/mastra/agents/develop-task/commit-task-agent.ts';
// Optional analysis-tier helpers (--helpers).
import {
  surfaceMapAgent,
  surfaceMapOutputSchema,
} from '../src/mastra/agents/shared/surface-map-agent.ts';
import {
  testTriageAgent,
  testTriageOutputSchema,
} from '../src/mastra/agents/shared/test-triage-agent.ts';
import {
  loopAuditAgent,
  loopAuditOutputSchema,
} from '../src/mastra/agents/shared/loop-audit-agent.ts';
import {
  traceabilityMapperAgent,
  traceabilityMapOutputSchema,
} from '../src/mastra/agents/shared/traceability-mapper-agent.ts';
import {
  prBodySummariserAgent,
  prBodyOutputSchema,
} from '../src/mastra/agents/shared/pr-body-summariser-agent.ts';

/** Minimal structural view of the value `agent.generate(...)` resolves to — all this smoke reads. */
interface RawGen {
  object?: unknown;
  text?: string;
}

/** Minimal structural view of a zod schema — only what {@link contractRun} needs (no `zod` import). */
interface SmokeSchema<O> {
  safeParse(value: unknown): { success: true; data: O } | { success: false };
  parse(value: unknown): O;
}

interface CaseResult {
  name: string;
  tier: ModelTier;
  model: string;
  pass: boolean;
  attemptsUsed: number;
  /** True when the first raw call returned no `object` and the value was recovered (fence/prose fallback
   * or a retry) — a yellow flag worth recording even on PASS. */
  fallbackUsed: boolean;
  error?: string;
}

const USAGE = `agent-contract-smoke (task.38) — live structured-output contract check for the develop-task agents.

This SPENDS TOKENS. Re-run with --run (or SMOKE=1) to execute.

Usage:
  npm run smoke:agents -- --run [--helpers]

Flags:
  --run        Required to spend tokens. Without it (and without SMOKE=1) this prints usage and exits 0.
  --helpers    Also exercise the five analysis-tier helper agents (surfaceMap/testTriage/loopAudit/
               traceabilityMapper/prBodySummariser), not just the six core role agents.

Tier swap:
  Set MODEL_TIER_CODE / MODEL_TIER_REVIEW / MODEL_TIER_ANALYSIS (e.g. =openmodel/<id>) before running to
  validate a different model tier — the check then doubles as a tier-swap gate.`;

/** Human-readable model id for the report (a tier's resolved primary may be a custom-provider object). */
function tierModelLabel(tier: ModelTier): string {
  try {
    const primary = resolveTierModel(tier)[0]?.model;
    if (typeof primary === 'string') return primary;
    if (primary && typeof primary === 'object') {
      const o = primary as { providerId?: string; modelId?: string };
      return `${o.providerId ?? 'custom'}/${o.modelId ?? '?'}`;
    }
    return String(primary);
  } catch (err) {
    return `<unresolved: ${err instanceof Error ? err.message : String(err)}>`;
  }
}

/**
 * Run one agent through the production wrapper and classify the outcome. Generic over the schema's
 * concrete output type `O` so `generateStructured`'s `schema` stays precisely typed (a widened
 * `ZodTypeAny` would make its `safeParse` return `unknown`, which is not assignable to the wrapper's
 * inferred `SafeParseable` bound). `generate` is a CONCRETE thunk built at the call site, so each
 * `agent.generate(...)` keeps its real overload typing (no heterogeneous `Agent` array to widen).
 */
async function contractRun<O extends object>(
  name: string,
  tier: ModelTier,
  schema: SmokeSchema<O>,
  attempts: number,
  generate: () => Promise<RawGen>,
): Promise<CaseResult> {
  const model = tierModelLabel(tier);
  process.stdout.write(`  • ${name} (${tier}) … `);
  const raws: RawGen[] = [];
  try {
    const obj = await generateStructured(
      async () => {
        const r = await generate();
        raws.push(r);
        return r;
      },
      `smoke/${name}`,
      { schema, attempts },
    );
    schema.parse(obj); // belt-and-braces: re-validate the returned object
    // First raw call produced no object ⇒ the value was recovered via fence/prose fallback or a retry.
    const fallbackUsed = raws.length > 0 && raws[0]?.object == null;
    console.log(fallbackUsed ? 'PASS (recovered)' : 'PASS');
    return { name, tier, model, pass: true, attemptsUsed: raws.length, fallbackUsed };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.log(`FAIL — ${error}`);
    return {
      name,
      tier,
      model,
      pass: false,
      attemptsUsed: raws.length,
      fallbackUsed: raws.length > 0 && raws[0]?.object == null,
      error,
    };
  }
}

// ── Representative prompts ───────────────────────────────────────────────────────────────────────────
// Short but structurally faithful echoes of what each shared step builds (develop-loop-body-step.ts,
// the review/qa step factories, create-pr-step.ts, finalise-step.ts, commit-step.ts). The injected
// schema (jsonStructuredOutput) drives the output shape; a small inline task doc lets the agent answer
// WITHOUT tool calls, so the smoke stays cheap and tests the structured-output contract — not tool IO.

const SAMPLE_TASK = `task.99 — Add validation to the user-settings endpoint
## Overview
Reject malformed PATCH /user/settings payloads with a 400 and a typed error.
## Success Criteria
- [ ] Invalid payloads return 400 with a structured error body
- [ ] A unit test covers the validator
## Implementation Plan
### Phase 1 — Validator (Risk: Low)
- [ ] Add a zod schema for the settings payload
- [ ] Wire it into the controller`;

const NO_TOOLS =
  'This is a CONTRACT SMOKE TEST: do not call any tools or read/write any files — respond directly with the structured output object only.';

const makeReviewPrompt = () =>
  `${NO_TOOLS}\n\nReview this task document for implementation-readiness and emit your structured review.\n\n${SAMPLE_TASK}`;
const makeDevelopPrompt = () =>
  `${NO_TOOLS}\n\nYou are implementing the first phase of this task. Summarise the change you would make and emit your structured develop output (no blocker).\n\n${SAMPLE_TASK}`;
const makeQaPrompt = () =>
  `${NO_TOOLS}\n\nQA-review the (assume-implemented) task against its Success Criteria and emit your structured QA assessment.\n\n${SAMPLE_TASK}`;
const makeQaFixPrompt = () =>
  `${NO_TOOLS}\n\nA QA pass raised a missing-validator-test concern. Describe the fix and emit your structured qa-fix output.\n\n${SAMPLE_TASK}`;
const makeFinalisePrompt = () =>
  `${NO_TOOLS}\n\nVerify the Definition of Done for this task and emit your structured finalise output.\n\n${SAMPLE_TASK}`;
const makeCommitPrompt = () =>
  `${NO_TOOLS}\n\nProduce a Conventional Commit for adding the settings validator and its test, and emit your structured commit output.`;
const makeSurfaceMapPrompt = () =>
  `${NO_TOOLS}\n\nMap the files this task would touch and emit your structured surface map.\n\n${SAMPLE_TASK}`;
const makeTestTriagePrompt = () =>
  `${NO_TOOLS}\n\nTriage this test failure and emit your structured triage:\n\nFAIL src/settings/validator.spec.ts\n  ● rejects invalid payload\n    expected 400, received 200`;
const makeLoopAuditPrompt = () =>
  `${NO_TOOLS}\n\nAudit develop-loop progress for this task and emit your structured audit (status, completed/total, last commit).\n\n${SAMPLE_TASK}`;
const makeTraceabilityPrompt = () =>
  `${NO_TOOLS}\n\nMap each Success Criterion to covering tests and emit your structured traceability map.\n\n${SAMPLE_TASK}`;
const makePrBodyPrompt = () =>
  `${NO_TOOLS}\n\nSummarise the change into a PR body and emit your structured PR-body output.\n\n${SAMPLE_TASK}`;

/**
 * The six core role-agent contract checks, as already-bound thunks (uniform `() => Promise<CaseResult>`
 * so the run loop stays monomorphic). Each `agent.generate(...)` mirrors the matching real step's
 * options: code-tier (`develop`, `qaFix`) AND tool-bearing review-tier `finalise` carry `maxSteps: 50`
 * — without it the tool loop exhausts the engine's ~5-step default before the structured turn, yielding
 * an undefined `object` (documented at develop-loop-body-step.ts). The workspace-mutating agents cap
 * `attempts` at 2 to bound retry latency.
 */
function coreCases(rc: RequestContext): Array<() => Promise<CaseResult>> {
  return [
    () =>
      contractRun('review', 'review', reviewOutputSchema, 3, () =>
        reviewTaskAgent.generate(makeReviewPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(reviewOutputSchema),
        }),
      ),
    () =>
      contractRun('develop', 'code', developOutputSchema, 2, () =>
        developTaskAgent.generate(makeDevelopPrompt(), {
          requestContext: rc,
          maxSteps: 50,
          structuredOutput: jsonStructuredOutput(developOutputSchema),
        }),
      ),
    () =>
      contractRun('qa', 'review', qaAgentOutputSchema, 3, () =>
        qaTaskAgent.generate(makeQaPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(qaAgentOutputSchema),
        }),
      ),
    () =>
      contractRun('qaFix', 'code', qaFixOutputSchema, 2, () =>
        qaFixTaskAgent.generate(makeQaFixPrompt(), {
          requestContext: rc,
          maxSteps: 50,
          structuredOutput: jsonStructuredOutput(qaFixOutputSchema),
        }),
      ),
    () =>
      contractRun('finalise', 'review', finaliseOutputSchema, 3, () =>
        finaliseTaskAgent.generate(makeFinalisePrompt(), {
          requestContext: rc,
          // finalise is review-tier but tool-bearing — the real finalise-step also sets maxSteps: 50.
          maxSteps: 50,
          structuredOutput: jsonStructuredOutput(finaliseOutputSchema),
        }),
      ),
    () =>
      contractRun('commit', 'analysis', commitOutputSchema, 3, () =>
        commitTaskAgent.generate(makeCommitPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(commitOutputSchema),
        }),
      ),
  ];
}

/**
 * Optional analysis-tier helpers (--helpers). NOTE: qaCodeReviewAgent (task.40) is review-tier and a
 * CORE check, NOT part of this analysis-helper bucket — when task.40 lands it is added to {@link coreCases}.
 */
function helperCases(rc: RequestContext): Array<() => Promise<CaseResult>> {
  return [
    () =>
      contractRun('surfaceMap', 'analysis', surfaceMapOutputSchema, 3, () =>
        surfaceMapAgent.generate(makeSurfaceMapPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(surfaceMapOutputSchema),
        }),
      ),
    () =>
      contractRun('testTriage', 'analysis', testTriageOutputSchema, 3, () =>
        testTriageAgent.generate(makeTestTriagePrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(testTriageOutputSchema),
        }),
      ),
    () =>
      contractRun('loopAudit', 'analysis', loopAuditOutputSchema, 3, () =>
        loopAuditAgent.generate(makeLoopAuditPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(loopAuditOutputSchema),
        }),
      ),
    () =>
      contractRun('traceabilityMapper', 'analysis', traceabilityMapOutputSchema, 3, () =>
        traceabilityMapperAgent.generate(makeTraceabilityPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(traceabilityMapOutputSchema),
        }),
      ),
    () =>
      contractRun('prBodySummariser', 'analysis', prBodyOutputSchema, 3, () =>
        prBodySummariserAgent.generate(makePrBodyPrompt(), {
          requestContext: rc,
          structuredOutput: jsonStructuredOutput(prBodyOutputSchema),
        }),
      ),
  ];
}

/**
 * Pre-flight: resolve each distinct tier's primary model and confirm its credential is present, so a
 * missing key reports as CONFIG ERROR (and exits 2) BEFORE any token spend — never as a contract FAIL.
 * `resolveTierModel` already THROWS for a gateway id without its key (OpenModel/OpenRouter/DeepSeek); for
 * a native `google/*` primary we additionally require GOOGLE_API_KEY (the Mastra google router's key).
 */
function preflightConfig(tiers: ModelTier[]): string[] {
  const problems: string[] = [];
  for (const tier of tiers) {
    let primary: ReturnType<typeof resolveTierModel>[number]['model'];
    try {
      primary = resolveTierModel(tier)[0]?.model;
    } catch (err) {
      problems.push(`${tier}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (
      typeof primary === 'string' &&
      primary.startsWith('google/') &&
      !process.env.GOOGLE_API_KEY?.trim()
    ) {
      problems.push(`${tier}: primary model "${primary}" needs GOOGLE_API_KEY, which is not set.`);
    }
  }
  return problems;
}

function printReport(results: CaseResult[]): void {
  const pad = (s: string, n: number) => s.padEnd(n);
  console.log(
    `\n${pad('agent', 20)}${pad('tier', 10)}${pad('model', 32)}${pad('result', 8)}fallback`,
  );
  console.log('─'.repeat(78));
  for (const r of results) {
    const result = r.pass ? 'PASS' : 'FAIL';
    const fallback = r.pass
      ? r.fallbackUsed
        ? `yes (recovered, ${r.attemptsUsed} call(s))`
        : 'no'
      : '—';
    console.log(
      `${pad(r.name, 20)}${pad(r.tier, 10)}${pad(r.model, 32)}${pad(result, 8)}${fallback}`,
    );
    if (!r.pass && r.error) console.log(`  └─ ${r.error}`);
  }
  const failed = results.filter((r) => !r.pass);
  const recovered = results.filter((r) => r.pass && r.fallbackUsed);
  console.log('─'.repeat(78));
  console.log(
    `${results.length} agent(s): ${results.length - failed.length} PASS, ${failed.length} FAIL${
      recovered.length
        ? ` — ${recovered.length} recovered via fence/retry fallback (yellow flag)`
        : ''
    }`,
  );
}

async function main(): Promise<number> {
  const args = new Set(process.argv.slice(2));
  if (args.has('--help') || args.has('-h')) {
    console.log(USAGE);
    return 0;
  }
  // Guard FIRST — the binding cost-safety check. A bare invocation spends nothing.
  if (!args.has('--run') && process.env.SMOKE !== '1') {
    console.log(USAGE);
    return 0;
  }

  // Bootstrap the OpenModel gateway when MODEL_TIER_*=openmodel/* + OPENMODEL_API_KEY are set (no-op
  // otherwise) — mirrors src/mastra/index.ts so the tier-swap matrix resolves the same way as production.
  configureOpenModelEnv();

  const includeHelpers = args.has('--helpers');
  // The three tiers the cases draw on (core: review/code/analysis; helpers add only analysis).
  const tiers: ModelTier[] = ['code', 'review', 'analysis'];
  const configProblems = preflightConfig(tiers);
  if (configProblems.length) {
    console.error(
      '✖ CONFIG ERROR — model tier credentials/endpoints not resolvable (no tokens spent):',
    );
    for (const p of configProblems) console.error(`  - ${p}`);
    console.error(
      '\nFix the tier credentials (.env) and re-run. This is a configuration problem, not a contract FAIL.',
    );
    return 2;
  }

  // Throwaway working dir so the tool-bearing agents' repoRoot(requestContext) resolves to a real dir
  // instead of throwing (it returns the string as-is — no git repo needed). Torn down in `finally`.
  const requestContext = new RequestContext();
  const workingDir = mkdtempSync(join(tmpdir(), 'agent-smoke-'));
  requestContext.set(WORKING_DIR_KEY, workingDir);

  try {
    const runs = [
      ...coreCases(requestContext),
      ...(includeHelpers ? helperCases(requestContext) : []),
    ];
    console.log(
      `▶ agent-contract-smoke: ${runs.length} agent(s) (${includeHelpers ? 'core + helpers' : 'core only'}); working dir ${workingDir}`,
    );

    const results: CaseResult[] = [];
    for (const run of runs) results.push(await run());

    printReport(results);
    return results.some((r) => !r.pass) ? 1 : 0;
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
