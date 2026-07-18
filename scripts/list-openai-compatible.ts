// Lists the models a generic OpenAI-compatible endpoint (vLLM, Ollama, TGI, LM Studio, or any `/v1`
// server) exposes, formatted as ready-to-paste `MODEL_TIER_*` values.
// Run:  npm run models:list-openai-compatible   (needs OPENAI_COMPATIBLE_BASE_URL in .env)
//
// Keyless-first: the endpoint URL is required; OPENAI_COMPATIBLE_API_KEY is OPTIONAL — a bearer header is
// sent ONLY when a key is present (self-hosted endpoints commonly run without per-call auth).
export {}; // mark as a module so top-level await is allowed

const rawBase = process.env.OPENAI_COMPATIBLE_BASE_URL?.trim();
if (!rawBase) {
  console.error(
    'OPENAI_COMPATIBLE_BASE_URL not set — add your endpoint (e.g. http://localhost:8000/v1) to .env first.',
  );
  process.exit(1);
}
// Strip a trailing slash so `${base}/models` never becomes `//models` (some servers 404 that).
// Mirrors Mastra's own withoutTrailingSlash so these diagnostic scripts agree with the live seam.
const base = rawBase.replace(/\/+$/, '');
const key = process.env.OPENAI_COMPATIBLE_API_KEY?.trim();

// Bearer header only when a key is present (keyless endpoints need none).
const headers: Record<string, string> = key ? { Authorization: `Bearer ${key}` } : {};

const res = await fetch(`${base}/models`, { headers });
if (!res.ok) {
  console.error(`GET ${base}/models → HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const body = (await res.json()) as { data?: Array<{ id: string }> };
const ids = (body.data ?? []).map((m) => m.id).sort((a, b) => a.localeCompare(b));
console.log(
  `\n${ids.length} models on ${base} (${key ? 'bearer auth' : 'keyless'}) — set a tier with:  MODEL_TIER_<CODE|REVIEW|ANALYSIS>=openai-compatible/<id>`,
);
console.log(
  '(Any OpenAI /v1 chat/completions server: vLLM / Ollama / TGI / LM Studio / a cloud OpenAI-compatible API.)\n',
);
for (const id of ids) console.log(`  openai-compatible/${id}`);
console.log();
