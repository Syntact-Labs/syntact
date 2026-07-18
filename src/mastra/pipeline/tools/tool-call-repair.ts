/**
 * Pure, `@mastra/core`-free repair of a model's tool-call **arguments** string into parseable JSON.
 *
 * Some gateway models (notably DeepSeek `deepseek-v4-*` via the OpenModel/OpenRouter path) emit tool-call
 * `arguments` that are NOT valid JSON: a regex like `a\|b` serialises with a single backslash before `|`,
 * which is not a legal JSON escape (`\|`), and reasoning models sometimes wrap the JSON in a ```json fence
 * or prose. `@mastra/core`'s AI-SDK stream-assembly then throws `Error converting tool call input to JSON`
 * and the tool call is silently dropped — the agent proceeds as if it never called the tool. This was seen
 * 4× in a single QA cycle on the DeepSeek tiers (task.57), and is the same defect that degrades the
 * finalise AC dimension (the finalise agent's `readFileTool` args fail to parse) and the QA agent's
 * skill-doc reads.
 *
 * The repair is **best-effort and conservative**: it only acts when the input does not already parse, and
 * if it cannot produce parseable JSON it returns the input UNCHANGED so the caller surfaces the original
 * error rather than a corrupted one. Two transforms, in order:
 *   1. strip a wrapping ```json / ``` fence (reasoning-model preamble fences);
 *   2. double any backslash that is not part of a valid JSON escape (`\" \\ \/ \b \f \n \r \t \uXXXX`),
 *      so a stray `\|` / `\d` / `\s` from a regex becomes a literal `\\|` the JSON parser accepts.
 *
 * Imports nothing from `@mastra/core` (operates on the raw string), so it loads under the
 * `node --experimental-strip-types` test runner. [Source: project memory — test-runner-strip-types-constraints;
 * mirrors the pure-module pattern of `skill-ops.ts`.]
 */

/** A wrapping Markdown code fence (```json … ``` or ``` … ```), captured group = the inner payload. */
const JSON_FENCE = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i;

/**
 * Matches a backslash that does NOT begin a valid JSON escape sequence. JSON permits exactly
 * `\" \\ \/ \b \f \n \r \t` and `\uXXXX`; anything else (`\|`, `\d`, `\s`, `\.`) is illegal and is the
 * usual culprit when a model serialises a regex literal into a tool-call argument string.
 */
const STRAY_BACKSLASH = /\\(?!["\\/bfnrt]|u[0-9a-fA-F]{4})/g;

/**
 * Best-effort repair of a model's tool-call arguments string into parseable JSON.
 *
 * - Returns `raw` unchanged when it already parses (no-op fast path — zero behaviour change on
 *   well-formed providers).
 * - Returns repaired JSON when a fence-strip and/or stray-backslash fix makes it parseable.
 * - Returns `raw` unchanged when repair cannot produce parseable JSON (caller surfaces the original error).
 *
 * Pure and dependency-free.
 *
 * @param raw the model-emitted tool-call arguments string
 * @returns a string that is either valid JSON or the original `raw` (never a partially-mangled result)
 */
export function repairToolCallArguments(raw: string): string {
  // Fast path: already valid JSON → no-op. Empty/whitespace is left to the caller (not our concern).
  try {
    JSON.parse(raw);
    return raw;
  } catch {
    /* fall through to repair */
  }

  let candidate = raw;

  // 1. Unwrap a Markdown code fence if the whole payload is fenced.
  const fence = candidate.match(JSON_FENCE);
  if (fence) candidate = fence[1];

  // 2. Double stray backslashes that are not valid JSON escapes.
  candidate = candidate.replace(STRAY_BACKSLASH, '\\\\');

  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    // Repair failed — hand back the original so the caller's error names the real, un-mangled input.
    return raw;
  }
}

/**
 * Whether the tool-call repair seam is enabled. Gated by `PIPELINE_TOOLCALL_REPAIR`: any value other than
 * the literal `'0'` enables it (default on). Setting `PIPELINE_TOOLCALL_REPAIR=0` makes the seam a
 * pass-through, which is the documented immediate rollback (task.57 Rollback Plan).
 */
export function isToolCallRepairEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.PIPELINE_TOOLCALL_REPAIR !== '0';
}

/**
 * Minimal structural view of the one tool-call field the repair callback touches — the stringified
 * arguments live on `.input` for an AI-SDK v5 `LanguageModelV2ToolCall`. Typed loosely (no
 * `@mastra/core` / `@ai-sdk/*` import) to keep this module strip-types-safe; the real callback receives
 * the full `LanguageModelV2ToolCall` and the structural subset is all the repair needs.
 */
interface RepairableToolCall {
  input: string;
  [key: string]: unknown;
}

/** The AI-SDK `experimental_repairToolCall` callback shape, reduced to what we supply/consume. */
type RepairToolCallFn = (options: {
  toolCall: RepairableToolCall;
}) => Promise<RepairableToolCall | null>;

/**
 * The AI-SDK-native `experimental_repairToolCall` callback that re-escapes a model's malformed tool-call
 * arguments via {@link repairToolCallArguments}. Returns the corrected tool call, or `null` when the args
 * cannot be repaired (so the SDK surfaces its original `InvalidToolInputError` rather than a guess).
 *
 * Pure (no `@mastra/core` import) — the call site spreads it into the agent's generate options.
 */
export const repairToolCallCallback: RepairToolCallFn = async ({ toolCall }) => {
  // Defensive: the AI-SDK guarantees `input` is a string, but a non-string would throw inside
  // `repairToolCallArguments` — return null so the SDK surfaces its own error instead.
  if (typeof toolCall.input !== 'string') return null;
  const repaired = repairToolCallArguments(toolCall.input);
  if (repaired === toolCall.input) return null; // no change → let the SDK surface the original error
  return { ...toolCall, input: repaired };
};

/**
 * Wrap an agent `generate`/`stream` options object with the tool-call repair seam. When the repair is
 * enabled (default), this adds `experimental_repairToolCall` so a provider that emits malformed tool-call
 * argument JSON (invalid escapes, code fences) no longer silently drops the tool call. When disabled
 * (`PIPELINE_TOOLCALL_REPAIR=0`) the options are returned unchanged — a true no-op pass-through.
 *
 * Central seam: every pipeline `agent.generate(prompt, withToolCallRepair({ ... }))` call site inherits
 * the repair without per-agent wiring. The option is accepted by Mastra's generate-options type (which
 * carries an `[key: string]: any` passthrough) and forwarded to the AI-SDK `generateText`/`streamText`
 * `experimental_repairToolCall` parameter.
 *
 * @param options the existing generate/stream options (requestContext, structuredOutput, maxSteps, …)
 * @returns the same options, plus `experimental_repairToolCall` when the seam is enabled
 */
export function withToolCallRepair<T extends Record<string, unknown>>(
  options: T,
  env: NodeJS.ProcessEnv = process.env,
): T & { experimental_repairToolCall?: RepairToolCallFn } {
  if (!isToolCallRepairEnabled(env)) return options;
  return { ...options, experimental_repairToolCall: repairToolCallCallback };
}
