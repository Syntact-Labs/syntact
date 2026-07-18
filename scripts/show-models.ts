// Prints the model wired to each agent tier RIGHT NOW — the resolved `codeModelConfig` /
// `reviewModelConfig` / `analysisModelConfig` the agents actually consume, plus the raw `MODEL_TIER_*`
// override that produced it and which gateway (if any) it routes through.
//
// Run after editing `.env` to confirm a model switch took effect:  npm run models:show
// (Strip-types safe: imports only the pure model-config module — no `@mastra/core` runtime.)
import {
  analysisModelConfig,
  codeModelConfig,
  configureOpenModelEnv,
  OPENAI_COMPATIBLE_PROVIDER_PREFIX,
  OPENMODEL_DEFAULT_URL,
  OPENMODEL_PROVIDER_PREFIX,
  OPENROUTER_PROVIDER_PREFIX,
  reviewModelConfig,
  SCORER_MODEL_ENV_VAR,
  scorerModel,
} from '../src/mastra/agents/model-config.ts';

configureOpenModelEnv(); // mirror the runtime bootstrap so the gateway readout below is accurate

/**
 * Render a resolved model for display with any `apiKey` masked (first 6 chars + '…'), so a pasted
 * `models:show` output never leaks a live key. Strings (native ids / keyless passthrough) print as-is.
 */
function renderModel(model: unknown): string {
  if (typeof model === 'object' && model !== null && 'apiKey' in model) {
    const { apiKey, ...rest } = model as { apiKey?: unknown };
    const masked = typeof apiKey === 'string' && apiKey ? `${apiKey.slice(0, 6)}…` : '(unset)';
    return JSON.stringify({ ...rest, apiKey: masked });
  }
  return JSON.stringify(model);
}

const tiers = [
  { name: 'code', env: 'MODEL_TIER_CODE', chain: codeModelConfig },
  { name: 'review', env: 'MODEL_TIER_REVIEW', chain: reviewModelConfig },
  { name: 'analysis', env: 'MODEL_TIER_ANALYSIS', chain: analysisModelConfig },
];

const openModelOn = Boolean(process.env.OPENMODEL_API_KEY?.trim());
const openRouterOn = Boolean(process.env.OPENROUTER_API_KEY?.trim());
const openAiCompatUrl = process.env.OPENAI_COMPATIBLE_BASE_URL?.trim();
const openAiCompatOn = Boolean(openAiCompatUrl);
const openModelUrl = process.env.OPENMODEL_BASE_URL?.trim() || OPENMODEL_DEFAULT_URL;
console.log(`\nOpenModel gateway:       ${openModelOn ? `ON → ${openModelUrl}` : 'off'}`);
console.log(`OpenRouter gateway:      ${openRouterOn ? 'ON' : 'off'}`);
console.log(`OpenAI-compatible endpoint: ${openAiCompatOn ? `ON → ${openAiCompatUrl}` : 'off'}`);
const localOnly = process.env.MODEL_LOCAL_ONLY === '1';
console.log(`MODEL_LOCAL_ONLY:        ${localOnly ? 'ON — non-local resolution throws' : 'off'}`);
console.log('Edit MODEL_TIER_* in .env then restart the app (mastra dev) to switch.\n');

for (const t of tiers) {
  const raw = process.env[t.env]?.trim();
  const via = raw?.startsWith(OPENMODEL_PROVIDER_PREFIX)
    ? '  [via OpenModel]'
    : raw?.startsWith(OPENROUTER_PROVIDER_PREFIX)
      ? '  [via OpenRouter]'
      : raw?.startsWith(OPENAI_COMPATIBLE_PROVIDER_PREFIX)
        ? '  [via OpenAI-compatible]'
        : '';
  console.log(`${t.name.padEnd(9)} ${t.env}=${raw ?? '(committed default)'}${via}`);
  console.log(`          primary:  ${renderModel(t.chain[0]?.model)}`);
  console.log(
    `          fallback: ${t.chain
      .slice(1)
      .map((e) => renderModel(e.model))
      .join(', ')}`,
  );
}
const rawScorer = process.env[SCORER_MODEL_ENV_VAR]?.trim();
console.log(
  `\nscorer    ${SCORER_MODEL_ENV_VAR}=${rawScorer ?? '(committed default)'} → ${renderModel(scorerModel)}`,
);
console.log(
  'structured output: no separate model — runs on the calling agent’s tier model (jsonPromptInjection)\n',
);
