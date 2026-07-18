// Reports per-tier + scorer MODEL_LOCAL_ONLY compliance without crashing the whole process on the
// first non-compliant entry. model-config.ts's eager module-level exports (codeModelConfig etc.,
// computed at import time against ambient process.env) would throw on the very first non-compliant
// tier if MODEL_LOCAL_ONLY were already set when the module is imported — aborting module evaluation
// before this script's own per-tier try/catch ever runs. To stay robust regardless of the caller's
// shell state, this explicitly clears MODEL_LOCAL_ONLY before a dynamic import (so the eager exports
// always evaluate guard-free), then sets it back to '1' only for this script's own direct resolver
// calls. Exits non-zero if any tier/scorer fails — suitable as a deployment-pipeline gate.
//
// Usage:  npm run models:smoke-local-only
delete process.env.MODEL_LOCAL_ONLY;

const { resolveScorerModel, resolveTierModel } = await import(
  '../src/mastra/agents/model-config.ts'
);
import type { ModelTier } from '../src/mastra/agents/model-config.ts';

process.env.MODEL_LOCAL_ONLY = '1';

const tiers: ModelTier[] = ['code', 'review', 'analysis'];
let failed = false;

console.log('\nMODEL_LOCAL_ONLY compliance check (forced on for this script)\n');

for (const tier of tiers) {
  try {
    resolveTierModel(tier, process.env);
    console.log(`✅ ${tier.padEnd(9)} — fully local`);
  } catch (err) {
    failed = true;
    console.log(`❌ ${tier.padEnd(9)} — ${(err as Error).message}`);
  }
}

try {
  resolveScorerModel(process.env);
  console.log(`✅ ${'scorer'.padEnd(9)} — fully local`);
} catch (err) {
  failed = true;
  console.log(`❌ ${'scorer'.padEnd(9)} — ${(err as Error).message}`);
}

console.log('');
if (failed) {
  console.error('MODEL_LOCAL_ONLY compliance check FAILED — see entries above.\n');
  process.exit(1);
}
console.log('MODEL_LOCAL_ONLY compliance check PASSED — no cloud id resolves anywhere.\n');
