/**
 * Pure-ish, `@mastra/core`-free guards for agent structured-output reads.
 *
 * Every pipeline step that calls `agent.generate(..., { structuredOutput: { schema, ... } })` reads
 * the parsed result via `result.object`. That field is `undefined` whenever the model fails to emit a
 * parseable, schema-valid object — a malformed/truncated JSON blob, a refusal, or (notably for the
 * Gemini agents under `jsonPromptInjection: true`) a final message that simply omits the JSON. The
 * model tier's `maxRetries` does NOT cover this: the API call *succeeds*, it just returns text the
 * structuring pass can't validate, so nothing retries it.
 *
 * - `requireAgentObject` — single-shot guard: turns an `undefined` `result.object` into a descriptive,
 *   catchable error naming the agent/stage (instead of an opaque `TypeError: …reading 'X'`).
 * - `generateStructured` — bounded-retry wrapper: re-invokes the agent up to `attempts` times when the
 *   structured output comes back empty, which converts Gemini's intermittent "no schema-valid object"
 *   misses into eventual success. Falls back to `requireAgentObject` for the final descriptive throw.
 *
 * Imports nothing from `@mastra/core` (the result shape is matched structurally), so this loads under
 * the `node --experimental-strip-types` test runner. [Source: project memory — test-runner-strip-types-constraints]
 */
// `.ts` extension (unlike the rest of `src/mastra`, which omits it): this module is run DIRECTLY by the
// `node --experimental-strip-types --test` runner (via `require-agent-object.spec.ts`), whose native ESM
// loader cannot resolve an extensionless relative import. Matches the co-located pure modules' spec/script
// import style. [Source: project memory — test-runner-strip-types-constraints]
import {
  type AgentGenerateUsageResult,
  recordAgentResultUsage,
  type UsageStore,
} from './usage-accounting.ts';

export function requireAgentObject<T>(
  result: { object?: T | null | undefined },
  agentLabel: string,
): T {
  if (result.object == null) {
    throw new Error(
      `${agentLabel}: agent returned no structured output (result.object was ${
        result.object === null ? 'null' : 'undefined'
      }) — the model produced no schema-valid object`,
    );
  }
  return result.object;
}

/**
 * task.110 — the classified error {@link generateStructured} throws when it exhausts `attempts` on a
 * PURELY EMPTY structured output (`result.object == null` on every attempt, never a schema-invalid
 * *shape* miss and never a recoverable fenced/prose object). This is the transient-flake signature: a
 * provider returns HTTP 200 with no object during a short unstable window (the 2026-07-12 cross-family
 * eval crash at `step.review-story`).
 *
 * It is a DISTINCT third class from both existing classifiers, by design:
 *   - {@link isStructuredOutputValidationError} → false (the message is the "no structured output
 *     (result.object was …)" wording, which the `/structured[- ]output (validation|schema)/` regex does
 *     NOT match, and there is no `code`/`ZodError` name) — so a genuine schema-invalid exhaustion keeps
 *     throwing the ordinary fast-fail validation error instead, never this one;
 *   - {@link isTransportError} → false (no transport code/name/token; the call *succeeded* with an empty
 *     body, it never threw a socket error).
 * A step-level boundary (e.g. `review-story-step`) catches ONLY this class via
 * {@link isEmptyStructuredOutputExhaustion} and degrades to a graceful `infra-error` terminal, instead
 * of letting the throw propagate uncaught → `status=failed, terminalReason=null`.
 */
export class EmptyStructuredOutputError extends Error {
  /** Nominal brand — survives structural narrowing and cross-realm checks (mirrors the state enum reuse). */
  readonly isEmptyStructuredOutputExhaustion = true as const;
  readonly agentLabel: string;
  readonly attempts: number;

  constructor(agentLabel: string, attempts: number, objectState: 'null' | 'undefined') {
    super(
      // Message intentionally identical to `requireAgentObject`'s (the prior throw) so existing
      // "…no structured output…" assertions and operator log-greps are unaffected.
      `${agentLabel} (after ${attempts} attempt(s)): agent returned no structured output ` +
        `(result.object was ${objectState}) — the model produced no schema-valid object`,
    );
    this.name = 'EmptyStructuredOutputError';
    this.agentLabel = agentLabel;
    this.attempts = attempts;
  }
}

/**
 * True when `err` is an exhausted-EMPTY structured-output failure ({@link EmptyStructuredOutputError}) —
 * the transient-flake signature a step boundary maps to a graceful `infra-error` terminal. Matched on the
 * nominal brand first, with a `name` fallback for cross-bundle/realm instances. Never matches a
 * schema-invalid exhaustion or a transport error (proven by unit tests). Exported for the review-story
 * boundary + unit testing.
 */
export function isEmptyStructuredOutputExhaustion(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { isEmptyStructuredOutputExhaustion?: unknown; name?: unknown };
  return e.isEmptyStructuredOutputExhaustion === true || e.name === 'EmptyStructuredOutputError';
}

/**
 * Call an agent's `generate` (passed as a thunk so the call site keeps full typing + options) and
 * return the validated `result.object`, retrying up to `attempts` times when the structured output is
 * empty. Throws a descriptive error once attempts are exhausted.
 *
 * Two flaky structured-output failure modes are observed in practice and BOTH are retried:
 *   1. the call returns with `result.object == null` (the model produced no JSON at all);
 *   2. the call *throws* a structured-output validation error (Mastra's
 *      `STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED` / a `ZodError`) because the model produced JSON
 *      that fails the schema.
 * Genuine transport/API errors (timeouts, 5xx past the model tier's own `maxRetries`, auth) are NOT
 * structured-output misses — they propagate immediately so we don't paper over real infra failures.
 *
 * A third failure mode is ALSO handled when a `schema` is supplied (see {@link jsonStructuredOutput}):
 *   3. the call returns with `result.object == null` but `result.text` holds a schema-valid JSON
 *      object the model wrapped in prose / a ```json fence (DeepSeek & other reasoning models). The
 *      object is recovered from the text via {@link extractJsonObject} and re-validated — no extra
 *      model call, so workspace-mutating agents (develop / review) are not re-run.
 *
 * @param generate thunk that performs `agent.generate(prompt, { structuredOutput: jsonStructuredOutput(schema) })`
 * @param agentLabel `"<stage>/<agentName>"` — surfaced in the retry warning + the final error
 * @param optsOrAttempts  either the max generate invocations (number, default 3) or
 *                  `{ attempts?, schema? }`. Pass a lower `attempts` for expensive, workspace-mutating
 *                  agents (develop / qa-fix) to bound retry latency; pass `schema` to enable the
 *                  text-recovery fallback (requires the call to use {@link jsonStructuredOutput}).
 */
/**
 * True when `err` is a structured-output *shape* failure (the model produced JSON that doesn't match
 * the schema) rather than a transport/API failure. Matched on Mastra's stable error `code`, the
 * `ZodError` name, and a message fallback. Exported for unit testing.
 */
export function isStructuredOutputValidationError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: unknown; name?: unknown; message?: unknown };
  if (e.code === 'STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED') return true;
  if (e.name === 'ZodError') return true;
  return (
    typeof e.message === 'string' &&
    // task.96 (CR-1) — accept BOTH the space form and the hyphenated form `generateStructured` itself
    // throws on exhaustion (`"…: structured-output validation failed — …"`). Without the hyphen variant
    // that wrapped error is unrecognised here, which in turn punches a hole in `isTransportError`'s
    // short-circuit (it could then reach the message fallback and mis-classify a substantive validation
    // failure as transport).
    /structured[- ]output (validation|schema)|expected object, received undefined/i.test(e.message)
  );
}

/** Stable Node/undici error `code`s that denote a transport/connection failure (survive message
 *  wording changes, so checked before the message fallback). */
const TRANSPORT_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'ENETUNREACH',
  'ECONNABORTED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

/** Stable error `name`s (undici timeout error classes) that denote a transport failure. */
const TRANSPORT_ERROR_NAMES = new Set([
  'ConnectTimeoutError',
  'HeadersTimeoutError',
  'BodyTimeoutError',
  'SocketError',
]);

/**
 * True when `err` is a transport/infra failure — a network/connection error, or an API-transport error
 * past the model tier's own `maxRetries` (timeout, terminated socket, cannot-connect) — rather than a
 * substantive model output or a structured-output *shape* miss. Complements
 * {@link isStructuredOutputValidationError}: that classifies "the model produced bad JSON"; this
 * classifies "the call never produced a usable response at all".
 *
 * Matched on stable Node/undici error `code`s and error `name`s FIRST (they survive message-wording
 * changes), then a message fallback for the `AI_APICallError` shapes the AI SDK surfaces (which carry no
 * stable transport `code`). Representative shapes from the 2026-07-10 dogfood outage:
 * `ETIMEDOUT`, `ECONNRESET`, `ConnectTimeoutError`, undici `UND_ERR_CONNECT_TIMEOUT`,
 * `AI_APICallError: Cannot connect to API`,
 * `AI_APICallError: Failed to process successful response: terminated: read ETIMEDOUT`.
 *
 * Recurses into a bounded `cause` chain (undici / the AI SDK wrap the underlying socket error as
 * `cause`). Never matches a `ZodError` / structured-output validation error (proven by unit tests).
 * Exported for unit testing.
 */
export function isTransportError(err: unknown, depth = 0): boolean {
  if (depth > 5 || typeof err !== 'object' || err === null) return false;
  const e = err as { code?: unknown; name?: unknown; message?: unknown; cause?: unknown };
  // Never treat a structured-output shape miss as transport — those have their own retry path.
  if (isStructuredOutputValidationError(err)) return false;
  // 1. Stable Node/undici error codes (most reliable).
  if (typeof e.code === 'string' && TRANSPORT_ERROR_CODES.has(e.code)) return true;
  // 2. Stable undici timeout error names.
  if (typeof e.name === 'string' && TRANSPORT_ERROR_NAMES.has(e.name)) return true;
  // 3. Message fallback for AI_APICallError (no stable transport code) + raw undici/Node text.
  if (
    typeof e.message === 'string' &&
    /Cannot connect to API|Connect Timeout Error|Failed to process successful response: terminated|\bETIMEDOUT\b|\bECONNRESET\b|\bECONNREFUSED\b|\bENOTFOUND\b|socket hang up|fetch failed/i.test(
      e.message,
    )
  )
    return true;
  // 4. Recurse into the `cause` chain (bounded) — undici nests the socket error under `cause`.
  if (e.cause && e.cause !== err) return isTransportError(e.cause, depth + 1);
  return false;
}

/**
 * Best-effort recovery of a JSON object from a model's raw text response.
 *
 * Mastra's `jsonPromptInjection` path parses the assistant's FINAL text as JSON, but its only
 * fence-stripping fires when the text *starts* with a ```json fence. Reasoning models (e.g.
 * DeepSeek `deepseek-v4-*`) routinely prepend prose ("Here is my review:") before a fenced block,
 * so the parse fails and `result.object` comes back `undefined` even though valid JSON is present.
 * This walks three increasingly lenient strategies and returns the first object it can parse:
 *   1. the whole (trimmed) text is itself JSON;
 *   2. the contents of the first ```/```json fenced block;
 *   3. the substring between the first `{` and the last `}`.
 * Returns `undefined` when no JSON object can be recovered. Pure + dependency-free (strip-types safe).
 */
export function extractJsonObject(text: string | undefined | null): unknown {
  if (!text?.trim()) return undefined;
  const tryParse = (s: string): unknown => {
    try {
      return JSON.parse(s);
    } catch {
      return undefined;
    }
  };
  // Only plain objects qualify — every pipeline structured-output schema is a `z.object`, and a bare
  // array/scalar would just fail the downstream `schema.safeParse` anyway.
  const isObject = (v: unknown): boolean =>
    v !== null && typeof v === 'object' && !Array.isArray(v);

  const direct = tryParse(text.trim());
  if (isObject(direct)) return direct;

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    const fenced = tryParse(fence[1].trim());
    if (isObject(fenced)) return fenced;
  }

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const braced = tryParse(text.slice(start, end + 1));
    if (isObject(braced)) return braced;
  }
  return undefined;
}

/** Minimal structural view of a Zod schema — only what the text-fallback needs (no `zod` import). */
interface SafeParseable<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false; error?: unknown };
}

/**
 * Structured-output options every pipeline agent passes to `.generate({ structuredOutput })`.
 *
 * - `jsonPromptInjection: true` — inject the schema into the prompt and parse the model's text
 *   (the only mode that works for the Anthropic/Gemini/OpenModel/DeepSeek custom providers, which
 *   don't all support a native `response_format: json_schema`).
 * - `errorStrategy: 'warn'` — on a parse/validation miss, Mastra logs instead of throwing, so
 *   `result.text` survives and {@link generateStructured} can recover a fenced/prose-wrapped object
 *   via {@link extractJsonObject}. Without this Mastra aborts the call and the raw text is lost.
 *
 * Pass the SAME schema to {@link generateStructured}'s `schema` option so the recovered text is
 * re-validated before it is returned.
 */
export function jsonStructuredOutput<S>(schema: S) {
  return { schema, jsonPromptInjection: true as const, errorStrategy: 'warn' as const };
}

/** Options accepted by {@link generateStructured} (superset of the legacy numeric `attempts` arg). */
export interface GenerateStructuredOptions<T> {
  /** Max generate invocations (default 3). */
  attempts?: number;
  /**
   * When provided, enables prose/fence-tolerant recovery: if the model emits no schema-valid
   * structured object but its raw `result.text` contains a JSON object that DOES satisfy this
   * schema, that object is recovered (DeepSeek & other reasoning models wrap JSON in markdown).
   * Requires the matching `.generate()` call to use {@link jsonStructuredOutput} (errorStrategy:'warn').
   */
  schema?: SafeParseable<T>;
  /**
   * The run's shared `requestContext` (task.46). When supplied, each underlying `.generate()` result's
   * token usage is folded into the per-run total held on it (via {@link recordAgentResultUsage}), so the
   * runner can print a per-run token total. Omit (e.g. smoke/eval harnesses) to skip accounting.
   */
  requestContext?: UsageStore;
  /**
   * task.110 — bounded exponential backoff (ms) before RE-INVOKING on an EMPTY structured-output miss
   * (`result.object == null` with no recoverable text), so a short provider-unstable window is less
   * likely to span all `attempts`. The backoff exponent tracks the OVERALL 1-based `attempt` index
   * (`base * 2**(attempt-1)`, capped by {@link emptyRetryCapMs}), NOT a dedicated empty-retry counter:
   * in a pure-empty run (the target case) the first empty retry is at `attempt=1` ⇒ ~`base`, but in a
   * MIXED schema-invalid+empty run an empty miss on a later attempt starts from that attempt's larger
   * step, not from `base`. Default 500. Applies ONLY to the empty path — a schema-invalid miss still
   * retries immediately (no backoff) and still fails fast on exhaustion. [task.111 SC6b — doc corrected.]
   */
  emptyRetryBaseMs?: number;
  /** task.110 — cap (ms) on any single empty-retry backoff. Default 8000. */
  emptyRetryCapMs?: number;
  /** task.110 — jitter fraction [0,1] applied ± to each empty-retry backoff (decorrelates retries). Default 0.25. */
  emptyRetryJitter?: number;
  /**
   * task.110 — injectable sleep `(ms) => Promise<void>` for the EMPTY-retry backoff; override in tests to
   * avoid real timers. Deliberately SEPARATE from {@link TransportRetryOptions.sleep}: the empty-retry
   * backoff and the outer transport-retry backoff are distinct layers with independent clocks.
   */
  sleep?: (ms: number) => Promise<void>;
  /** task.110 — injectable RNG in [0,1) for the empty-retry backoff jitter; override in tests for a deterministic schedule. */
  random?: () => number;
}

export async function generateStructured<
  R extends { object?: unknown; text?: string } & AgentGenerateUsageResult,
>(
  generate: () => Promise<R>,
  agentLabel: string,
  optsOrAttempts: number | GenerateStructuredOptions<NonNullable<R['object']>> = 3,
): Promise<NonNullable<R['object']>> {
  const {
    attempts = 3,
    schema,
    requestContext,
    emptyRetryBaseMs = 500,
    emptyRetryCapMs = 8000,
    emptyRetryJitter = 0.25,
    sleep = defaultTransportSleep,
    random = Math.random,
  } = typeof optsOrAttempts === 'number'
    ? { attempts: optsOrAttempts, schema: undefined, requestContext: undefined }
    : optsOrAttempts;
  let result: R | undefined;
  let lastValidationErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    result = undefined;
    // task.110 — was THIS attempt a schema-invalid *shape* miss (a thrown validation error) rather than
    // an EMPTY one? Reset per attempt: only the empty path backs off, and only the empty path degrades to
    // the graceful `infra-error` terminal on exhaustion. `lastValidationErr` (below) stays sticky so a
    // MIX of schema-invalid + empty misses still exhausts as a fast-fail validation error, never as empty.
    let schemaInvalidThisAttempt = false;
    try {
      result = await generate();
    } catch (err) {
      // A genuine transport/API failure is not a structured-output miss — surface it immediately.
      if (!isStructuredOutputValidationError(err)) throw err;
      lastValidationErr = err;
      schemaInvalidThisAttempt = true;
    }
    // task.46 — fold this attempt's token usage into the per-run total (each generate() burns tokens,
    // so retries are counted too). No-op when no requestContext is supplied. A thrown attempt has no
    // result to read usage from (a rare, unavoidable undercount that the partial-usage note can't see).
    if (result) recordAgentResultUsage(requestContext, result);
    if (result?.object != null) return result.object as NonNullable<R['object']>;
    // Fence/prose-tolerant fallback: with jsonStructuredOutput (errorStrategy:'warn') the call does
    // not throw on a parse miss, so `result.text` is available. Reasoning models (DeepSeek) wrap their
    // JSON in prose + a ```json fence that Mastra's start-anchored stripper skips; recover it here.
    if (schema && result?.text) {
      const recovered = extractJsonObject(result.text);
      if (recovered !== undefined) {
        const parsed = schema.safeParse(recovered);
        if (parsed.success) return parsed.data as NonNullable<R['object']>;
      }
    }
    if (attempt < attempts) {
      console.warn(
        `[generateStructured] ${agentLabel}: ${
          schemaInvalidThisAttempt ? 'schema-invalid' : 'empty'
        } structured output (attempt ${attempt}/${attempts}); retrying`,
      );
      // task.110 (SC1) — back off ONLY on an EMPTY miss before re-invoking, so a short provider blip is
      // less likely to span all `attempts`. A schema-invalid *shape* miss is a real bad-shape signal —
      // retry it immediately (no delay) and keep failing fast. Bounded exponential + jitter, injected
      // clock (SEPARATE from the transport-retry clock). Same formula as {@link withTransportRetry}.
      if (!schemaInvalidThisAttempt) {
        // task.111 (SC6a) — same backoff schedule as withTransportRetry, one shared implementation.
        await sleep(
          computeBackoff(emptyRetryBaseMs, emptyRetryCapMs, emptyRetryJitter, random, attempt),
        );
      }
    }
  }
  // Attempts exhausted (or attempts < 1) — throw a descriptive error naming the agent/stage.
  if (lastValidationErr) {
    // A schema-invalid *shape* miss on any attempt → the ordinary fast-fail validation error (matched by
    // isStructuredOutputValidationError). Never degrade a genuine bad-shape bug to the graceful terminal.
    throw new Error(
      `${agentLabel} (after ${attempts} attempt(s)): structured-output validation failed — ${
        (lastValidationErr as Error).message
      }`,
    );
  }
  // task.110 (SC2) — PURELY-EMPTY exhaustion (never a schema-invalid attempt): throw the CLASSIFIED
  // EmptyStructuredOutputError so a step boundary can single it out (isEmptyStructuredOutputExhaustion)
  // and map it to a graceful `infra-error` terminal, instead of the prior anonymous requireAgentObject
  // throw that no existing predicate matched → uncaught → terminalReason=null.
  throw new EmptyStructuredOutputError(
    agentLabel,
    attempts,
    (result ?? ({} as R)).object === null ? 'null' : 'undefined',
  );
}

/**
 * Options for {@link withTransportRetry}. Every bound is small + capped: this is NOT a substitute for
 * the model tier's own `maxRetries`, it is a thin OUTER layer for the case where that budget is
 * exhausted by an extended connectivity blackout (the 2026-07-10 dogfood outage: ~8 ETIMEDOUT bursts
 * across every resolved address).
 */
export interface TransportRetryOptions {
  /** Max total attempts (initial call + retries). Default 4. */
  attempts?: number;
  /** Base backoff in ms for the first retry (doubles each subsequent retry). Default 500. */
  baseMs?: number;
  /** Backoff cap in ms — no single wait exceeds this. Default 8000. */
  capMs?: number;
  /** Jitter fraction in [0,1] applied ± to each backoff (decorrelates concurrent retries). Default 0.25. */
  jitter?: number;
  /** Injectable sleep `(ms) => Promise<void>` — override in tests to avoid real timers. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable RNG in [0,1) for jitter — override in tests for a deterministic backoff schedule. */
  random?: () => number;
  /** Label surfaced in the retry warning (`"<stage>/<agentName>"`). */
  label?: string;
}

const defaultTransportSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * task.111 (SC6a) — the single bounded-exponential-backoff-with-jitter formula shared by BOTH retry
 * layers: {@link generateStructured}'s empty-retry backoff and {@link withTransportRetry}'s transport
 * backoff computed byte-identical schedules inline. Extracted here so the two can never drift.
 *
 * Returns the wait in ms for a given 1-based `attempt`: the raw backoff `baseMs * 2**(attempt-1)` capped
 * at `capMs`, then scaled by `1 ± jitter` (jitter fraction in [0,1], decorrelates concurrent retries via
 * the injected `random` in [0,1)), rounded and floored at 0. `attempt=1` ⇒ ~`baseMs`; each subsequent
 * attempt doubles until the cap. With `random` fixed at 0.5 the jitter term is exactly 0 (deterministic
 * schedule for tests).
 */
export function computeBackoff(
  baseMs: number,
  capMs: number,
  jitter: number,
  random: () => number,
  attempt: number,
): number {
  const backoff = Math.min(capMs, baseMs * 2 ** (attempt - 1));
  const jittered = backoff * (1 + jitter * (random() * 2 - 1));
  return Math.max(0, Math.round(jittered));
}

/**
 * task.111 (SC1) — the shared step-boundary that maps an EXHAUSTED structured-output flake (either class)
 * to a caller-supplied graceful degrade, while rethrowing everything else UNCHANGED.
 *
 * Runs `body()`; on a throw it classifies:
 *   - {@link isTransportError} → a transport/infra blackout past the bounded transport-retry → calls
 *     `onInfraError(err, 'transport')`;
 *   - {@link isEmptyStructuredOutputExhaustion} → a purely-empty structured-output exhaustion (HTTP 200,
 *     no object, every attempt) → calls `onInfraError(err, 'empty')`;
 *   - ANY other error (a schema-invalid *shape* exhaustion, a substantive model output, a programming
 *     bug) → rethrown immediately, never masked.
 *
 * `onInfraError` is the seam-specific handler: it writes `terminalReason: 'infra-error'`
 * ({@link ../run-outcome.INFRA_ERROR_TERMINAL_REASON}, the inconclusive third class — NOT in
 * `NON_ACCEPT_TERMINAL_REASONS`) to state and returns a VALID halted step output of type `T`, so the
 * workflow completes `status=success` and `classifyRunOutcome` treats it as inconclusive rather than a
 * `terminalReason=null` crash. Extracted from the two inline boundaries (qa-loop-body, review-story) so
 * every model-calling step degrades identically — "close the whole class, not one instance at a time".
 * Kept `@mastra/core`-free (only the classifiers) so it loads under `--experimental-strip-types`.
 */
export async function withStepInfraBoundary<T>(
  body: () => Promise<T>,
  onInfraError: (err: unknown, kind: 'empty' | 'transport') => Promise<T>,
): Promise<T> {
  try {
    return await body();
  } catch (err) {
    if (isTransportError(err)) return onInfraError(err, 'transport');
    if (isEmptyStructuredOutputExhaustion(err)) return onInfraError(err, 'empty');
    throw err;
  }
}

/**
 * Retry `fn` with bounded exponential backoff + jitter, but ONLY when it throws a transport/infra error
 * ({@link isTransportError}). Any other error — a structured-output validation miss, a substantive model
 * output, a programming bug — is rethrown IMMEDIATELY: this layer must never mask a real failure as a
 * transient blip (that is the Rollback-Plan trigger the task guards against).
 *
 * Layered ABOVE {@link generateStructured} at the model-calling seams; it does NOT change
 * `generateStructured`'s structured-output-only contract (transport errors still propagate out of
 * `generateStructured` unchanged — this wrapper simply re-invokes the whole call when they do).
 *
 * Worst-case added wall-clock latency = Σ of the (capped) backoffs over `attempts - 1` retries. With the
 * defaults (attempts=4, baseMs=500, capMs=8000): ~500 + 1000 + 2000 = ~3.5s (± jitter) before the final
 * transport error surfaces. A genuine sustained outage still ends the run — just after a bounded, logged
 * delay, and (via the caller) as a graceful `infra-error` terminal rather than an unhandled throw.
 *
 * **At-least-once semantics for tool-mutating seams (task.96 CR review).** When `fn` wraps a
 * workspace-mutating agent (qa-fix / develop, both tool-driven editors), a transport error surfaced
 * *after* some edit tool-calls already ran will cause the retry to re-invoke the whole agent loop against
 * an already-partially-edited workspace. Those seams must tolerate re-application (the edits are applied
 * against the current tree, not blindly re-diffed). This only triggers once the model tier's own
 * `maxRetries` is exhausted, so it is rare; the alternative — not retrying mutating seams — would crash
 * the run on the first post-`maxRetries` blip.
 *
 * **Token accounting is best-effort on retry.** Each re-invoked `generateStructured` re-folds its own
 * attempts' token usage into the per-run total, so a run that survives a transport burst may over-count
 * slightly. Matches SC3's best-effort `tokenUsage` note; not corrected here.
 */
export async function withTransportRetry<T>(
  fn: () => Promise<T>,
  opts: TransportRetryOptions = {},
): Promise<T> {
  const {
    attempts: rawAttempts = 4,
    baseMs = 500,
    capMs = 8000,
    jitter = 0.25,
    sleep = defaultTransportSleep,
    random = Math.random,
    label = 'transport',
  } = opts;
  // task.96 (CR-2) — clamp to at least one invocation; guards against a caller passing attempts < 1,
  // which would otherwise skip the loop entirely and `throw undefined`.
  const attempts = Math.max(1, rawAttempts);
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      // Non-transport error → surface immediately; never retry a substantive failure.
      if (!isTransportError(err)) throw err;
      lastErr = err;
      if (attempt >= attempts) break;
      // task.111 (SC6a) — same backoff schedule as generateStructured's empty-retry, one shared impl.
      const waitMs = computeBackoff(baseMs, capMs, jitter, random, attempt);
      console.warn(
        `[withTransportRetry] ${label}: transport error (attempt ${attempt}/${attempts}) — ${
          (err as { message?: unknown })?.message ?? String(err)
        }; retrying in ${waitMs}ms`,
      );
      await sleep(waitMs);
    }
  }
  // Attempts exhausted — rethrow the last transport error so the caller can map it to `infra-error`.
  throw lastErr;
}

/**
 * task.96 — {@link generateStructured} composed with {@link withTransportRetry}: the structured-output
 * retry contract (empty / fenced-prose object) is UNCHANGED, and the whole call now ALSO rides out a
 * transient transport blip (an ETIMEDOUT/ECONNRESET burst) with bounded backoff instead of letting the
 * FIRST transport error past the model tier's exhausted `maxRetries` propagate and crash the pipeline.
 *
 * Same signature as {@link generateStructured} (drop-in rename at every model-calling seam) plus an
 * optional `transport` override; `agentLabel` doubles as the retry-warning label. A NON-transport error
 * (a structured-output miss handled inside `generateStructured`, or any substantive failure) is NOT
 * retried by this outer layer. When the bounded transport retries are exhausted the underlying transport
 * error is rethrown — the caller (e.g. the qa-loop-body boundary) maps it to a graceful `infra-error`
 * terminal. See {@link withTransportRetry} for the worst-case added-latency bound.
 */
export async function generateStructuredResilient<
  R extends { object?: unknown; text?: string } & AgentGenerateUsageResult,
>(
  generate: () => Promise<R>,
  agentLabel: string,
  optsOrAttempts: number | GenerateStructuredOptions<NonNullable<R['object']>> = 3,
  transport: TransportRetryOptions = {},
): Promise<NonNullable<R['object']>> {
  return withTransportRetry(() => generateStructured(generate, agentLabel, optsOrAttempts), {
    label: agentLabel,
    ...transport,
  });
}
