import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeBackoff,
  EmptyStructuredOutputError,
  extractJsonObject,
  generateStructured,
  generateStructuredResilient,
  isEmptyStructuredOutputExhaustion,
  isStructuredOutputValidationError,
  isTransportError,
  jsonStructuredOutput,
  requireAgentObject,
  withStepInfraBoundary,
  withTransportRetry,
} from './require-agent-object.ts';

/** Build an Error carrying an arbitrary `code`/`name`/`cause` (mirrors Node/undici/AI-SDK error shapes). */
const makeErr = (
  message: string,
  extra: { code?: string; name?: string; cause?: unknown } = {},
): Error => {
  const err = new Error(message);
  if (extra.code) (err as { code?: string }).code = extra.code;
  if (extra.name) err.name = extra.name;
  if ('cause' in extra) (err as { cause?: unknown }).cause = extra.cause;
  return err;
};

/**
 * A deterministic sleep spy + fixed RNG so a backoff schedule is asserted without real timers. Shared by
 * both the transport-retry (task.96) and the empty-retry-backoff (task.110) suites — the empty path now
 * sleeps between retries, so every empty-retry test injects this to stay instant + deterministic.
 */
const makeClock = () => {
  const waits: number[] = [];
  return {
    waits,
    sleep: async (ms: number) => {
      waits.push(ms);
    },
    random: () => 0.5, // jitter factor (0.5*2-1)=0 → no jitter → exact backoff schedule
  };
};

test('requireAgentObject: returns the object when present', () => {
  const obj = { halt: { shouldHalt: false } };
  assert.equal(requireAgentObject({ object: obj }, 'reviewAgent'), obj);
});

test('requireAgentObject: throws a descriptive error naming the agent when object is undefined', () => {
  assert.throws(() => requireAgentObject({ object: undefined }, 'developAgent'), {
    message: /developAgent:.*no structured output.*undefined/,
  });
});

test('requireAgentObject: distinguishes null from undefined in the message', () => {
  assert.throws(() => requireAgentObject({ object: null }, 'qaAgent'), {
    message: /qaAgent:.*was null/,
  });
});

test('requireAgentObject: a falsy-but-valid object (empty object) is returned, not rejected', () => {
  const empty = {};
  assert.equal(requireAgentObject({ object: empty }, 'finaliseAgent'), empty);
});

test('generateStructured: returns object on first success without extra calls', async () => {
  let calls = 0;
  const obj = { gate: 'PASS' };
  const out = await generateStructured(async () => {
    calls++;
    return { object: obj };
  }, 'qa/qaStoryAgent');
  assert.equal(out, obj);
  assert.equal(calls, 1);
});

test('generateStructured: retries on empty object then succeeds', async () => {
  const clock = makeClock();
  let calls = 0;
  const out = await generateStructured(
    async () => {
      calls++;
      return { object: calls < 3 ? undefined : { ok: true } };
    },
    'review-story/reviewAgent',
    { sleep: clock.sleep, random: clock.random },
  );
  assert.deepEqual(out, { ok: true });
  assert.equal(calls, 3); // failed twice, succeeded on the third
  assert.deepEqual(clock.waits, [500, 1000]); // task.110 — empty-retry backoff between the two misses
});

test('generateStructured: throws a descriptive error after exhausting attempts', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      generateStructured(
        async () => {
          calls++;
          return { object: undefined };
        },
        'develop/developAgent',
        { attempts: 2, sleep: clock.sleep, random: clock.random },
      ),
    { message: /develop\/developAgent \(after 2 attempt\(s\)\):.*no structured output/ },
  );
  assert.equal(calls, 2); // honoured the attempts cap
  assert.deepEqual(clock.waits, [500]); // task.110 — one empty-retry backoff before exhaustion
});

test('generateStructured: a genuine transport error propagates immediately (not retried)', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      generateStructured(async () => {
        calls++;
        throw new Error('transient 503');
      }, 'analysis/surfaceMapAgent'),
    { message: /transient 503/ },
  );
  assert.equal(calls, 1); // non-structured-output errors are left to the model-tier maxRetries
});

test('isStructuredOutputValidationError: recognises Mastra code, ZodError, and message forms', () => {
  assert.equal(
    isStructuredOutputValidationError({ code: 'STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED' }),
    true,
  );
  assert.equal(isStructuredOutputValidationError({ name: 'ZodError' }), true);
  assert.equal(
    isStructuredOutputValidationError(new Error('Structured output validation failed: …')),
    true,
  );
  assert.equal(isStructuredOutputValidationError(new Error('socket hang up')), false);
  assert.equal(isStructuredOutputValidationError(undefined), false);
});

test('generateStructured: retries a thrown schema-validation error, then succeeds', async () => {
  let calls = 0;
  const out = await generateStructured(async () => {
    calls++;
    if (calls < 2) {
      const err = new Error(
        'Structured output validation failed: expected object, received undefined',
      );
      (err as { code?: string }).code = 'STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED';
      throw err;
    }
    return { object: { gate: 'PASS' } };
  }, 'qa/qaStoryAgent');
  assert.deepEqual(out, { gate: 'PASS' });
  assert.equal(calls, 2); // threw once, succeeded on the retry
});

test('generateStructured: a schema-validation error on every attempt throws a descriptive error', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      generateStructured(
        async () => {
          calls++;
          const err = new Error('expected object, received undefined');
          (err as { name: string }).name = 'ZodError';
          throw err;
        },
        'develop/developAgent',
        2,
      ),
    {
      message:
        /develop\/developAgent \(after 2 attempt\(s\)\): structured-output validation failed/,
    },
  );
  assert.equal(calls, 2);
});

// ── task.110 — empty-retry backoff (SC1) + classified empty-exhaustion (SC2) ──

test('generateStructured (SC1): empty-retry backoff is exponential + capped (empty branch only)', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      generateStructured(
        async () => {
          calls++;
          return { object: undefined }; // always empty → exhausts after `attempts`
        },
        'review-story/reviewAgent',
        {
          attempts: 5,
          emptyRetryBaseMs: 1000,
          emptyRetryCapMs: 3000,
          sleep: clock.sleep,
          random: clock.random,
        },
      ),
    { message: /review-story\/reviewAgent \(after 5 attempt\(s\)\):.*no structured output/ },
  );
  assert.equal(calls, 5); // all bounded attempts made
  // raw backoffs would be 1000, 2000, 4000, 8000 → capped to 1000, 2000, 3000, 3000 (attempts-1 of them)
  assert.deepEqual(clock.waits, [1000, 2000, 3000, 3000]);
});

test('generateStructured (SC1): a schema-invalid miss retries IMMEDIATELY — no empty backoff', async () => {
  const clock = makeClock();
  let calls = 0;
  const out = await generateStructured(
    async () => {
      calls++;
      if (calls < 3) {
        const err = new Error('expected object, received undefined');
        (err as { name: string }).name = 'ZodError';
        throw err; // schema-invalid *shape* miss → must NOT back off
      }
      return { object: { gate: 'PASS' } };
    },
    'qa/qaStoryAgent',
    { attempts: 3, sleep: clock.sleep, random: clock.random },
  );
  assert.deepEqual(out, { gate: 'PASS' });
  assert.equal(calls, 3);
  assert.deepEqual(clock.waits, []); // schema-invalid retries are immediate (fail-fast preserved)
});

test('generateStructured (SC2): exhausted-empty throws a CLASSIFIED EmptyStructuredOutputError', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      generateStructured(
        async () => {
          calls++;
          return { object: undefined };
        },
        'review-story/reviewAgent',
        { attempts: 2, sleep: clock.sleep, random: clock.random },
      ),
    (err: unknown) => {
      assert.ok(err instanceof EmptyStructuredOutputError, 'is EmptyStructuredOutputError');
      assert.equal(isEmptyStructuredOutputExhaustion(err), true);
      // NOT matched by either existing classifier — so the review-story boundary can single it out.
      assert.equal(isStructuredOutputValidationError(err), false);
      assert.equal(isTransportError(err), false);
      assert.match((err as Error).message, /review-story\/reviewAgent \(after 2 attempt\(s\)\)/);
      assert.equal((err as EmptyStructuredOutputError).attempts, 2);
      return true;
    },
  );
  assert.equal(calls, 2);
});

test('generateStructured (SC2): a null (not undefined) object exhaustion is still EmptyStructuredOutputError, message says null', async () => {
  const clock = makeClock();
  await assert.rejects(
    () =>
      generateStructured(async () => ({ object: null }), 'finalise/finaliseAgent', {
        attempts: 1,
        sleep: clock.sleep,
        random: clock.random,
      }),
    (err: unknown) =>
      err instanceof EmptyStructuredOutputError && /was null/.test((err as Error).message),
  );
});

test('generateStructured (SC2): a schema-invalid exhaustion is NOT classified as empty-exhaustion', async () => {
  await assert.rejects(
    () =>
      generateStructured(
        async () => {
          const err = new Error('expected object, received undefined');
          (err as { name: string }).name = 'ZodError';
          throw err;
        },
        'develop/developAgent',
        1,
      ),
    (err: unknown) => {
      assert.ok(!(err instanceof EmptyStructuredOutputError));
      assert.equal(isEmptyStructuredOutputExhaustion(err), false); // stays an ordinary validation failure
      assert.equal(isStructuredOutputValidationError(err), true);
      return true;
    },
  );
});

test('isEmptyStructuredOutputExhaustion: brand + name fallback; false for other errors', () => {
  assert.equal(
    isEmptyStructuredOutputExhaustion(new EmptyStructuredOutputError('x/y', 3, 'undefined')),
    true,
  );
  // name fallback (cross-bundle/realm instance that lost its prototype identity)
  assert.equal(isEmptyStructuredOutputExhaustion({ name: 'EmptyStructuredOutputError' }), true);
  assert.equal(
    isEmptyStructuredOutputExhaustion(makeErr('read ETIMEDOUT', { code: 'ETIMEDOUT' })),
    false,
  );
  assert.equal(
    isEmptyStructuredOutputExhaustion(makeErr('Structured output validation failed')),
    false,
  );
  assert.equal(isEmptyStructuredOutputExhaustion(undefined), false);
  assert.equal(isEmptyStructuredOutputExhaustion(null), false);
});

test('generateStructured (SC5): a first-attempt valid object returns with NO backoff (no added latency)', async () => {
  const clock = makeClock();
  let calls = 0;
  const out = await generateStructured(
    async () => {
      calls++;
      return { object: { ok: true } };
    },
    'review-story/reviewAgent',
    { attempts: 3, sleep: clock.sleep, random: clock.random },
  );
  assert.deepEqual(out, { ok: true });
  assert.equal(calls, 1);
  assert.deepEqual(clock.waits, []); // happy path never sleeps
});

// ── extractJsonObject — the fence/prose-tolerant recovery used by the structured-output fallback ──

test('extractJsonObject: parses a bare JSON object (the Gemini happy path)', () => {
  assert.deepEqual(extractJsonObject('{"verdict":"GO","score":8}'), { verdict: 'GO', score: 8 });
});

test('extractJsonObject: recovers JSON wrapped in prose + a ```json fence (DeepSeek shape)', () => {
  const text = 'Here is my review:\n\n```json\n{"verdict":"NO-GO (Rework)","score":3}\n```';
  assert.deepEqual(extractJsonObject(text), { verdict: 'NO-GO (Rework)', score: 3 });
});

test('extractJsonObject: recovers JSON from a fence without a json language tag', () => {
  assert.deepEqual(extractJsonObject('text\n```\n{"a":1}\n```\nmore'), { a: 1 });
});

test('extractJsonObject: falls back to the outermost { … } when there is no fence', () => {
  assert.deepEqual(extractJsonObject('blah {"nested":{"x":[1,2]}} trailing'), {
    nested: { x: [1, 2] },
  });
});

test('extractJsonObject: returns undefined for empty / whitespace / prose-only text', () => {
  assert.equal(extractJsonObject(''), undefined);
  assert.equal(extractJsonObject('   '), undefined);
  assert.equal(extractJsonObject(undefined), undefined);
  assert.equal(extractJsonObject(null), undefined);
  assert.equal(extractJsonObject('no json here at all'), undefined);
});

test('extractJsonObject: does not mistake a bare JSON array/number for an object', () => {
  // No `{`/`}` to bracket-scan → undefined (we only recover objects, matching the schemas).
  assert.equal(extractJsonObject('[1,2,3]'), undefined);
  assert.equal(extractJsonObject('42'), undefined);
});

// ── jsonStructuredOutput — the shared .generate() options builder ──

test('jsonStructuredOutput: pins jsonPromptInjection + errorStrategy:warn so result.text survives', () => {
  const schema = { safeParse: () => ({ success: true as const, data: {} }) };
  assert.deepEqual(jsonStructuredOutput(schema), {
    schema,
    jsonPromptInjection: true,
    errorStrategy: 'warn',
  });
});

// ── generateStructured — the text-recovery fallback (DeepSeek prose/fence-wrapped JSON) ──

test('generateStructured: recovers a schema-valid object from result.text when object is empty', async () => {
  let calls = 0;
  const schema = {
    safeParse: (v: unknown) =>
      v && typeof v === 'object' && 'verdict' in v
        ? { success: true as const, data: v as { verdict: string } }
        : { success: false as const },
  };
  const out = await generateStructured(
    async () => {
      calls++;
      return {
        object: undefined as { verdict: string } | undefined,
        text: 'Here is my review:\n```json\n{"verdict":"GO"}\n```',
      };
    },
    'review-task/reviewAgent',
    { schema },
  );
  assert.deepEqual(out, { verdict: 'GO' });
  assert.equal(calls, 1); // recovered on the first call — no retry, no extra model call
});

test('generateStructured: ignores text that parses but fails the schema, then retries', async () => {
  let calls = 0;
  const schema = {
    safeParse: (v: unknown) =>
      v && typeof v === 'object' && 'verdict' in v
        ? { success: true as const, data: v as { verdict: string } }
        : { success: false as const },
  };
  const clock = makeClock();
  const out = await generateStructured(
    async () => {
      calls++;
      // First call: JSON present but wrong shape (no `verdict`) → fallback rejects → retry.
      if (calls < 2) return { object: undefined, text: '```json\n{"unexpected":1}\n```' };
      return { object: { verdict: 'NO-GO (Revision)' } };
    },
    'review-task/reviewAgent',
    { schema, sleep: clock.sleep, random: clock.random },
  );
  assert.deepEqual(out, { verdict: 'NO-GO (Revision)' });
  assert.equal(calls, 2);
  assert.deepEqual(clock.waits, [500]); // task.110 — an unrecovered empty text is an EMPTY miss → backs off
});

test('generateStructured: { attempts } option is honoured alongside the schema fallback', async () => {
  const clock = makeClock();
  let calls = 0;
  const schema = { safeParse: () => ({ success: false as const }) };
  await assert.rejects(
    () =>
      generateStructured(
        async () => {
          calls++;
          return { object: undefined, text: 'no recoverable json' };
        },
        'develop/developAgent',
        { attempts: 2, schema, sleep: clock.sleep, random: clock.random },
      ),
    { message: /develop\/developAgent \(after 2 attempt\(s\)\)/ },
  );
  assert.equal(calls, 2);
  assert.deepEqual(clock.waits, [500]);
});

// ── isTransportError (task.96 SC1) — transport/infra classification ──

test('isTransportError: matches stable Node/undici transport codes', () => {
  for (const code of [
    'ETIMEDOUT',
    'ECONNRESET',
    'ECONNREFUSED',
    'ENOTFOUND',
    'UND_ERR_CONNECT_TIMEOUT',
  ]) {
    assert.equal(isTransportError(makeErr('boom', { code })), true, code);
  }
});

test('isTransportError: matches undici timeout error names', () => {
  assert.equal(
    isTransportError(makeErr('Connect Timeout Error', { name: 'ConnectTimeoutError' })),
    true,
  );
  assert.equal(isTransportError(makeErr('x', { name: 'HeadersTimeoutError' })), true);
});

test('isTransportError: matches AI_APICallError transport messages (no stable code)', () => {
  assert.equal(
    isTransportError(
      makeErr('Cannot connect to API: Connect Timeout Error', { name: 'AI_APICallError' }),
    ),
    true,
  );
  assert.equal(
    isTransportError(
      makeErr('Failed to process successful response: terminated: read ETIMEDOUT', {
        name: 'AI_APICallError',
      }),
    ),
    true,
  );
  assert.equal(isTransportError(makeErr('socket hang up')), true);
  assert.equal(isTransportError(makeErr('fetch failed')), true);
});

test('isTransportError: recurses into a bounded cause chain (undici nests the socket error)', () => {
  const wrapped = makeErr('Cannot connect to API', {
    name: 'AI_APICallError',
    cause: makeErr('read ETIMEDOUT', { code: 'ETIMEDOUT' }),
  });
  assert.equal(isTransportError(wrapped), true);
  // A non-transport message whose cause IS transport still classifies transport.
  assert.equal(
    isTransportError(makeErr('wrapper', { cause: makeErr('x', { code: 'ECONNRESET' }) })),
    true,
  );
});

test("isStructuredOutputValidationError: recognises generateStructured's OWN hyphenated exhaustion message (task.96 CR-1)", () => {
  // generateStructured throws `"…: structured-output validation failed — …"` (HYPHEN) on exhaustion.
  assert.equal(
    isStructuredOutputValidationError(
      new Error(
        'qa/qaStoryAgent (after 3 attempt(s)): structured-output validation failed — bad shape',
      ),
    ),
    true,
  );
  // The original space form still matches too.
  assert.equal(
    isStructuredOutputValidationError(new Error('structured output validation failed')),
    true,
  );
});

test('isTransportError: a wrapped validation failure carrying a transport TOKEN is NOT misclassified as transport (task.96 CR-1)', () => {
  // The hole CR-1 closes: generateStructured's hyphenated exhaustion error whose embedded message quotes
  // a transport token must still classify as a structured-output miss (⇒ NOT transport), never retried
  // as a blip nor degraded to infra-error.
  const wrapped = new Error(
    'qa/qaStoryAgent (after 3 attempt(s)): structured-output validation failed — finding text mentions ETIMEDOUT',
  );
  assert.equal(isStructuredOutputValidationError(wrapped), true);
  assert.equal(isTransportError(wrapped), false);
});

test('isTransportError: does NOT match structured-output / substantive / empty errors', () => {
  // Structured-output validation errors are NOT transport (they have their own retry path).
  assert.equal(
    isTransportError(makeErr('x', { code: 'STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED' })),
    false,
  );
  assert.equal(
    isTransportError(makeErr('expected object, received undefined', { name: 'ZodError' })),
    false,
  );
  assert.equal(isTransportError(makeErr('Structured output validation failed')), false);
  // A substantive model/programming error is not transport.
  assert.equal(isTransportError(makeErr('QA gate returned FAIL: 3 critical issues')), false);
  assert.equal(
    isTransportError(new TypeError("Cannot read properties of undefined (reading 'x')")),
    false,
  );
  // Non-object inputs.
  assert.equal(isTransportError(undefined), false);
  assert.equal(isTransportError(null), false);
  assert.equal(isTransportError('ETIMEDOUT'), false); // a bare string is not an error object
});

test('isTransportError: a self-referential cause chain terminates (no infinite loop)', () => {
  const err = makeErr('substantive failure');
  (err as { cause?: unknown }).cause = err; // self-reference
  assert.equal(isTransportError(err), false);
});

// ── withTransportRetry (task.96 SC2) — bounded retry above the seam, injected clock ──

test('withTransportRetry: resolves after N transport throws then success', async () => {
  const clock = makeClock();
  let calls = 0;
  const out = await withTransportRetry(
    async () => {
      calls++;
      if (calls < 3) throw makeErr('read ETIMEDOUT', { code: 'ETIMEDOUT' });
      return { gate: 'PASS' };
    },
    { attempts: 4, baseMs: 500, capMs: 8000, sleep: clock.sleep, random: clock.random },
  );
  assert.deepEqual(out, { gate: 'PASS' });
  assert.equal(calls, 3); // failed twice, succeeded on the third
  assert.deepEqual(clock.waits, [500, 1000]); // exponential backoff, no jitter (random=0.5)
});

test('withTransportRetry: exhausts attempts then rethrows the LAST transport error', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      withTransportRetry(
        async () => {
          calls++;
          throw makeErr(`ETIMEDOUT attempt ${calls}`, { code: 'ETIMEDOUT' });
        },
        { attempts: 3, baseMs: 500, sleep: clock.sleep, random: clock.random },
      ),
    { message: /ETIMEDOUT attempt 3/ },
  );
  assert.equal(calls, 3); // bounded to attempts
  assert.deepEqual(clock.waits, [500, 1000]); // attempts-1 backoffs
});

test('withTransportRetry: a non-transport error is rethrown immediately (not retried)', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      withTransportRetry(
        async () => {
          calls++;
          throw makeErr('QA gate returned FAIL (substantive)');
        },
        { attempts: 4, sleep: clock.sleep, random: clock.random },
      ),
    { message: /QA gate returned FAIL/ },
  );
  assert.equal(calls, 1); // no retry on a substantive failure
  assert.deepEqual(clock.waits, []); // never slept
});

test('withTransportRetry: backoff is capped at capMs', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      withTransportRetry(
        async () => {
          calls++;
          throw makeErr('ETIMEDOUT', { code: 'ETIMEDOUT' });
        },
        { attempts: 5, baseMs: 1000, capMs: 3000, sleep: clock.sleep, random: clock.random },
      ),
    { message: /ETIMEDOUT/ },
  );
  assert.equal(calls, 5); // all bounded attempts were made
  // raw backoffs would be 1000, 2000, 4000, 8000 → capped to 1000, 2000, 3000, 3000
  assert.deepEqual(clock.waits, [1000, 2000, 3000, 3000]);
});

test('withTransportRetry: attempts < 1 is clamped to a single invocation, not a `throw undefined` (task.96 CR-2)', async () => {
  const clock = makeClock();
  let calls = 0;
  // attempts:0 must run the body once and rethrow the real error — never `throw undefined`.
  await assert.rejects(
    () =>
      withTransportRetry(
        async () => {
          calls++;
          throw makeErr('ETIMEDOUT', { code: 'ETIMEDOUT' });
        },
        { attempts: 0, sleep: clock.sleep, random: clock.random },
      ),
    (err: unknown) => err instanceof Error && /ETIMEDOUT/.test(err.message),
  );
  assert.equal(calls, 1); // clamped to one invocation
  assert.deepEqual(clock.waits, []); // no retry ⇒ no sleep
});

test('withTransportRetry: first-call success does not sleep or retry', async () => {
  const clock = makeClock();
  let calls = 0;
  const out = await withTransportRetry(
    async () => {
      calls++;
      return 42;
    },
    { sleep: clock.sleep, random: clock.random },
  );
  assert.equal(out, 42);
  assert.equal(calls, 1);
  assert.deepEqual(clock.waits, []);
});

// ── generateStructuredResilient (task.96 SC2) — the composed seam helper ──

test('generateStructuredResilient: retries a transport error from the generate thunk, then succeeds', async () => {
  const clock = makeClock();
  let calls = 0;
  const out = await generateStructuredResilient(
    async () => {
      calls++;
      if (calls < 3) throw makeErr('read ETIMEDOUT', { code: 'ETIMEDOUT' });
      return { object: { gate: 'PASS' } };
    },
    'qa/qaStoryAgent',
    3,
    { sleep: clock.sleep, random: clock.random },
  );
  assert.deepEqual(out, { gate: 'PASS' });
  assert.equal(calls, 3); // transport-retried by the OUTER layer (not the structured-output retry)
  assert.deepEqual(clock.waits, [500, 1000]);
});

test('generateStructuredResilient: an empty structured output is still retried by the INNER generateStructured', async () => {
  // Two SEPARATE clocks prove the layers are independent: the empty miss backs off on the INNER
  // (generateStructured) empty-retry clock, while the OUTER transport-retry clock is never touched
  // (an empty object is not a transport error). [task.110 + task.96]
  const transportClock = makeClock();
  const emptyClock = makeClock();
  let calls = 0;
  const out = await generateStructuredResilient(
    async () => {
      calls++;
      return { object: calls < 2 ? undefined : { ok: true } };
    },
    'review-story/reviewAgent',
    { attempts: 3, sleep: emptyClock.sleep, random: emptyClock.random },
    { sleep: transportClock.sleep, random: transportClock.random },
  );
  assert.deepEqual(out, { ok: true });
  assert.equal(calls, 2);
  assert.deepEqual(transportClock.waits, []); // transport backoff is NOT triggered by an empty miss
  assert.deepEqual(emptyClock.waits, [500]); // the inner empty-retry backoff fired once
});

test('generateStructuredResilient: a substantive (non-transport) error is NOT transport-retried', async () => {
  const clock = makeClock();
  let calls = 0;
  await assert.rejects(
    () =>
      generateStructuredResilient(
        async () => {
          calls++;
          throw makeErr('substantive 4xx: bad request');
        },
        'develop/developAgent',
        1, // single structured attempt
        { sleep: clock.sleep, random: clock.random },
      ),
    { message: /substantive 4xx/ },
  );
  assert.equal(calls, 1); // neither the structured retry nor the transport retry fired
  assert.deepEqual(clock.waits, []);
});

// ── task.111 (SC6a) — computeBackoff: the single shared backoff schedule ──

test('computeBackoff: exponential doubling from base at attempt 1, no jitter when random=0.5', () => {
  const random = () => 0.5; // jitter term (0.5*2-1)=0 → exact schedule
  assert.equal(computeBackoff(500, 8000, 0.25, random, 1), 500);
  assert.equal(computeBackoff(500, 8000, 0.25, random, 2), 1000);
  assert.equal(computeBackoff(500, 8000, 0.25, random, 3), 2000);
});

test('computeBackoff: caps the raw backoff at capMs', () => {
  const random = () => 0.5;
  // raw would be 1000, 2000, 4000, 8000 → capped at 3000 from attempt 3 on
  assert.deepEqual(
    [1, 2, 3, 4].map((a) => computeBackoff(1000, 3000, 0.25, random, a)),
    [1000, 2000, 3000, 3000],
  );
});

test('computeBackoff: applies ± jitter around the raw backoff (rounded, floored at 0)', () => {
  // random=1 → +jitter: 1000 * (1 + 0.25*(2-1)) = 1250
  assert.equal(
    computeBackoff(1000, 8000, 0.25, () => 1, 1),
    1250,
  );
  // random=0 → -jitter: 1000 * (1 + 0.25*(-1)) = 750
  assert.equal(
    computeBackoff(1000, 8000, 0.25, () => 0, 1),
    750,
  );
  // never negative
  assert.equal(
    computeBackoff(0, 8000, 0.25, () => 0, 1),
    0,
  );
});

test('computeBackoff: matches the schedule generateStructured + withTransportRetry assert (base 500)', () => {
  const random = () => 0.5;
  // The two retry layers assert [500, 1000] for base 500 across their first two backoffs (attempts 1,2).
  assert.deepEqual(
    [1, 2].map((a) => computeBackoff(500, 8000, 0.25, random, a)),
    [500, 1000],
  );
});

// ── task.111 (SC1) — withStepInfraBoundary: classify-and-degrade / rethrow-everything-else ──

test('withStepInfraBoundary: returns the body result unchanged on success (no degrade)', async () => {
  let degradeCalls = 0;
  const out = await withStepInfraBoundary(
    async () => ({ ok: true }),
    async () => {
      degradeCalls++;
      return { ok: false };
    },
  );
  assert.deepEqual(out, { ok: true });
  assert.equal(degradeCalls, 0); // handler never called on the happy path
});

test('withStepInfraBoundary: an EMPTY-structured-output exhaustion degrades via onInfraError(err, "empty")', async () => {
  let kind: string | undefined;
  const out = await withStepInfraBoundary(
    async () => {
      throw new EmptyStructuredOutputError('review-story/reviewAgent', 3, 'undefined');
    },
    async (_err, k) => {
      kind = k;
      return { degraded: true } as { degraded: boolean };
    },
  );
  assert.deepEqual(out, { degraded: true });
  assert.equal(kind, 'empty');
});

test('withStepInfraBoundary: a TRANSPORT exhaustion degrades via onInfraError(err, "transport")', async () => {
  let kind: string | undefined;
  const out = await withStepInfraBoundary(
    async () => {
      throw makeErr('read ETIMEDOUT', { code: 'ETIMEDOUT' });
    },
    async (_err, k) => {
      kind = k;
      return { degraded: true } as { degraded: boolean };
    },
  );
  assert.deepEqual(out, { degraded: true });
  assert.equal(kind, 'transport');
});

test('withStepInfraBoundary: a schema-invalid / substantive error RETHROWS unchanged (never masked)', async () => {
  let degradeCalls = 0;
  // schema-invalid exhaustion (a ZodError) — must NOT be swallowed by the boundary.
  await assert.rejects(
    () =>
      withStepInfraBoundary(
        async () => {
          const err = new Error('expected object, received undefined');
          (err as { name: string }).name = 'ZodError';
          throw err;
        },
        async () => {
          degradeCalls++;
          return {};
        },
      ),
    { message: /expected object, received undefined/ },
  );
  // a plain substantive failure likewise rethrows.
  await assert.rejects(
    () =>
      withStepInfraBoundary(
        async () => {
          throw makeErr('QA gate returned FAIL: 3 critical issues');
        },
        async () => {
          degradeCalls++;
          return {};
        },
      ),
    { message: /QA gate returned FAIL/ },
  );
  assert.equal(degradeCalls, 0); // handler never fired for a non-infra error
});
