// Lists the models your OpenModel key can reach, formatted as ready-to-paste `MODEL_TIER_*` values.
// Run:  npm run models:list      (needs OPENMODEL_API_KEY in .env)
export {}; // mark as a module so top-level await is allowed

const key = process.env.OPENMODEL_API_KEY?.trim();
if (!key) {
  console.error('OPENMODEL_API_KEY not set — add it to .env first.');
  process.exit(1);
}
const base = process.env.OPENMODEL_BASE_URL?.trim() || 'https://api.openmodel.ai/v1';

const res = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } });
if (!res.ok) {
  console.error(`GET ${base}/models → HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const body = (await res.json()) as { data?: Array<{ id: string }> };
const ids = (body.data ?? []).map((m) => m.id).sort((a, b) => a.localeCompare(b));
console.log(
  `\n${ids.length} models on OpenModel — set a tier with:  MODEL_TIER_<CODE|REVIEW|ANALYSIS>=openmodel/<id>`,
);
console.log(
  '(DeepSeek / GLM / Qwen / Kimi / MiniMax / Claude route via the Anthropic protocol.)\n',
);
for (const id of ids) console.log(`  openmodel/${id}`);
console.log();
