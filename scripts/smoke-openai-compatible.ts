// Connectivity smoke for a generic OpenAI-compatible endpoint: one `chat/completions` round-trip to
// confirm the endpoint answers before you point a tier at it. Prints the completion text (or the error).
// Run:  npm run models:smoke-openai-compatible   (needs OPENAI_COMPATIBLE_BASE_URL; model from arg or
//        OPENAI_COMPATIBLE_SMOKE_MODEL). Keyless-first — a bearer header is sent only when a key is present.
//
// This is a deploy-time connectivity check (no @mastra/core import — strip-types safe). It exercises the
// same base URL + keyless/bearer auth the `viaOpenAiCompatible` seam uses, but talks raw HTTP so it can run
// against any stand-in endpoint (a local vLLM/Ollama or an OpenAI-compatible cloud API such as OpenRouter).
export {}; // mark as a module so top-level await is allowed

const rawBase = process.env.OPENAI_COMPATIBLE_BASE_URL?.trim();
if (!rawBase) {
  console.error(
    'OPENAI_COMPATIBLE_BASE_URL not set — add your endpoint (e.g. http://localhost:8000/v1) to .env first.',
  );
  process.exit(1);
}
// Strip a trailing slash so `${base}/chat/completions` never becomes `//chat/completions`.
const base = rawBase.replace(/\/+$/, '');
const key = process.env.OPENAI_COMPATIBLE_API_KEY?.trim();
const model = process.argv[2]?.trim() || process.env.OPENAI_COMPATIBLE_SMOKE_MODEL?.trim();
if (!model) {
  console.error(
    'No model given — pass one as an argument (npm run models:smoke-openai-compatible -- <model-id>) or set OPENAI_COMPATIBLE_SMOKE_MODEL.',
  );
  process.exit(1);
}

const headers: Record<string, string> = { 'Content-Type': 'application/json' };
if (key) headers.Authorization = `Bearer ${key}`;

console.log(
  `Smoke: POST ${base}/chat/completions  model=${model}  auth=${key ? 'bearer' : 'keyless'}`,
);

const res = await fetch(`${base}/chat/completions`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    model,
    messages: [{ role: 'user', content: 'Reply with the single word: pong' }],
    max_tokens: 16,
    temperature: 0,
  }),
});

if (!res.ok) {
  console.error(`POST ${base}/chat/completions → HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const body = (await res.json()) as {
  choices?: Array<{ message?: { content?: string } }>;
};
const text = body.choices?.[0]?.message?.content?.trim();
if (!text) {
  console.error(
    `Endpoint answered HTTP 200 but returned no completion text: ${JSON.stringify(body)}`,
  );
  process.exit(1);
}
console.log(`✅ Round-trip OK — completion: ${JSON.stringify(text)}`);
