/**
 * Live smoke test for routing an agent tier through a multi-model GATEWAY (OpenModel and/or OpenRouter)
 * or a direct OpenAI-compatible provider (DeepSeek).
 *
 * The pipeline leans on two model capabilities a bare text round-trip does NOT exercise, and which are
 * exactly where a gateway's protocol translation could bite:
 *   1. tool-calling — develop / qa agents drive tools in a multi-step loop;
 *   2. structured output — every gate reads `result.object` from
 *      `agent.generate(..., { structuredOutput: { schema, jsonPromptInjection: true } })`.
 *
 * For each gateway whose key is set it drives that model through both, ISOLATED (single model, NO Google
 * fallback) so a real miss surfaces. Defaults per gateway are overridable via `*_SMOKE_MODEL`.
 *
 * Account state is separated from wiring: a 402 (insufficient balance) or 429 (rate-limited) is reported
 * as a SKIP, not a failure — those are funding/throttle conditions, not integration bugs. A genuine
 * behavioural miss (tool not invoked, schema-invalid object after a successful call) DOES fail.
 *
 * Run:  ./node_modules/.bin/tsx src/mastra/agents/gateway-smoke.smoke.ts
 */
import assert from 'node:assert/strict';
import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import {
  extractJsonObject,
  jsonStructuredOutput,
  requireAgentObject,
} from '../pipeline/agents/require-agent-object';
import { configureOpenModelEnv, viaOpenModel, viaOpenRouter } from './model-config';

type ModelConfig = ReturnType<typeof viaOpenModel>;

/** A 402/insufficient-balance or 429/rate-limit is an ACCOUNT condition, not a wiring bug → skip. */
function isFundingOrRateLimit(err: unknown): boolean {
  const e = err as { statusCode?: number; message?: string; responseBody?: string };
  if (e?.statusCode === 402 || e?.statusCode === 429) return true;
  const blob = `${e?.message ?? ''} ${e?.responseBody ?? ''}`;
  return /insufficient balance|payment required|rate.?limit|temporarily rate/i.test(blob);
}

const SMOKE_TIMEOUT_MS = 30_000;

async function smokeOne(label: string, model: ModelConfig): Promise<void> {
  console.log(`\n── ${label} → ${JSON.stringify(model)} ──`);

  // 1. tool-calling in a multi-step loop
  let toolInvoked = false;
  let toolArgs: { a: number; b: number } | undefined;
  const addTool = createTool({
    id: 'add',
    description: 'Add two integers a and b and return their sum. Use this for any addition.',
    inputSchema: z.object({ a: z.number(), b: z.number() }),
    outputSchema: z.object({ sum: z.number() }),
    execute: async ({ a, b }) => {
      toolInvoked = true;
      toolArgs = { a, b };
      return { sum: a + b };
    },
  });
  const toolAgent = new Agent({
    id: `smoke-tool-${label}`,
    name: `smoke-tool-${label}`,
    instructions:
      'When asked to add numbers you MUST call the add tool, then report the numeric result.',
    model,
    tools: { addTool },
  });
  try {
    const r = await toolAgent.generate(
      'Use the add tool to compute 17 + 25, then tell me the result.',
      {
        maxSteps: 5,
        abortSignal: AbortSignal.timeout(SMOKE_TIMEOUT_MS),
      },
    );
    assert.ok(toolInvoked, `${label} tool-call: the add tool was actually invoked`);
    assert.deepEqual(toolArgs, { a: 17, b: 25 }, `${label} tool-call: correct arguments`);
    assert.match(r.text, /42/, `${label} tool-call: final answer contains 42`);
    console.log(`✅ ${label} tool-call: invoked add(17, 25) → 42`);
  } catch (err) {
    if (isFundingOrRateLimit(err)) {
      console.log(
        `⏭  ${label} tool-call SKIPPED — account funding / rate-limit (${(err as Error).message?.slice(0, 80)})`,
      );
      return; // structured-output would hit the same wall
    }
    throw err;
  }

  // 2. structured output — exact pipeline call shape, read via the real guard
  const schema = z.object({
    language: z.string(),
    isStaticallyTyped: z.boolean(),
    firstReleaseYear: z.number().int(),
  });
  const structAgent = new Agent({
    id: `smoke-struct-${label}`,
    name: `smoke-struct-${label}`,
    instructions: 'Answer concisely with accurate structured data.',
    model,
  });
  try {
    const res = await structAgent.generate(
      'Return facts about the TypeScript programming language.',
      {
        structuredOutput: jsonStructuredOutput(schema),
        abortSignal: AbortSignal.timeout(SMOKE_TIMEOUT_MS),
      },
    );
    // Mirror generateStructured: prefer the parsed object; recover a reasoning model's prose/fence-
    // wrapped JSON from result.text (errorStrategy:'warn' keeps it) so the smoke matches the pipeline.
    const typed = res as { object?: z.infer<typeof schema>; text?: string };
    if (typed.object == null) {
      const parsed = schema.safeParse(extractJsonObject(typed.text));
      if (parsed.success) typed.object = parsed.data;
    }
    const obj = requireAgentObject(typed, `${label}/struct`);
    schema.parse(obj);
    console.log(`✅ ${label} structured-output: valid object — ${JSON.stringify(obj)}`);
  } catch (err) {
    if (isFundingOrRateLimit(err)) {
      console.log(`⏭  ${label} structured-output SKIPPED — account funding / rate-limit`);
      return;
    }
    throw err;
  }
}

async function main() {
  // `npm run harness` does not pass --env-file; load .env so the gateway keys are present (Node 22.13+).
  try {
    process.loadEnvFile('.env');
  } catch {
    /* no .env on disk — fall back to ambient env */
  }
  const env = process.env;

  const candidates: Array<{ label: string; model: ModelConfig }> = [];
  if (env.OPENMODEL_API_KEY?.trim()) {
    configureOpenModelEnv(env); // point Mastra's anthropic/ provider at OpenModel
    candidates.push({
      label: 'OpenModel',
      model: viaOpenModel(env.OPENMODEL_SMOKE_MODEL?.trim() || 'openmodel/deepseek-v4-pro', env),
    });
  }
  if (env.OPENROUTER_API_KEY?.trim()) {
    candidates.push({
      label: 'OpenRouter',
      model: viaOpenRouter(
        env.OPENROUTER_SMOKE_MODEL?.trim() || 'openrouter/qwen/qwen3-coder:free',
        env,
      ),
    });
  }
  if (env.DEEPSEEK_API_KEY?.trim()) {
    // DeepSeek direct is a NATIVE Mastra provider (no gateway seam) — a bare `deepseek/<id>` string.
    candidates.push({
      label: 'DeepSeek (direct)',
      model: env.DEEPSEEK_SMOKE_MODEL?.trim() || 'deepseek/deepseek-v4-flash',
    });
  }

  if (candidates.length === 0) {
    console.log('⏭  gateway smoke harness SKIPPED — no OPENMODEL / OPENROUTER / DEEPSEEK key set');
    return;
  }
  for (const c of candidates) await smokeOne(c.label, c.model);
  console.log(
    '\n✅ gateway smoke harness complete (passed or account-skipped — no wiring failures)',
  );
}

// Under `mastra dev` the bundler imports this module (agents/ is globbed), so only run when actually
// invoked directly via tsx. The --test execArg guard is intentionally omitted: this file is .smoke.ts
// specifically to be excluded from `npm run harness` (src/**/*.harness.ts glob).
const isHarnessRun = process.argv[1]?.endsWith('.smoke.ts') === true;
if (isHarnessRun) {
  main().catch((err) => {
    console.error('❌ gateway smoke harness FAILED:', err);
    process.exitCode = 1;
  });
}
