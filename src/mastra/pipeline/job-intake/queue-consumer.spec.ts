import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveQueueConfig,
  startQueueConsumer,
  type QueueConfig,
  type QueueMessage,
} from './queue-consumer.ts';

/** Save/restore the single queue env var around a mutation (mirrors auth-backend.spec.ts). */
function withEnv(value: string | undefined, fn: () => void | Promise<void>): void | Promise<void> {
  const prev = process.env.SYNTACT_JOB_QUEUE_URL;
  if (value === undefined) delete process.env.SYNTACT_JOB_QUEUE_URL;
  else process.env.SYNTACT_JOB_QUEUE_URL = value;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.SYNTACT_JOB_QUEUE_URL;
    else process.env.SYNTACT_JOB_QUEUE_URL = prev;
  }
}

test('resolveQueueConfig defaults to inert (disabled) when the env is unset', () => {
  withEnv(undefined, () => {
    assert.deepEqual(resolveQueueConfig(), { enabled: false });
  });
});

test('resolveQueueConfig treats blank / whitespace as disabled', () => {
  withEnv('   ', () => {
    assert.deepEqual(resolveQueueConfig(), { enabled: false });
  });
});

test('resolveQueueConfig enables with the env URL', () => {
  withEnv('amqp://broker:5672', () => {
    assert.deepEqual(resolveQueueConfig(), { enabled: true, url: 'amqp://broker:5672' });
  });
});

test('resolveQueueConfig: explicit arg overrides env', () => {
  withEnv('amqp://env', () => {
    assert.deepEqual(resolveQueueConfig({ url: 'amqp://arg' }), {
      enabled: true,
      url: 'amqp://arg',
    });
  });
});

test('startQueueConsumer is inert (no subscribe) when disabled', async () => {
  let subscribed = false;
  const handle = await startQueueConsumer(
    { enabled: false },
    {
      submit: async () => ({ runId: 'x' }),
      subscribe: async () => {
        subscribed = true;
        return async () => {};
      },
    },
  );
  assert.deepEqual(handle, { enabled: false });
  assert.equal(subscribed, false);
});

test('startQueueConsumer throws when enabled without a broker subscribe binding', async () => {
  await assert.rejects(
    () =>
      startQueueConsumer(
        { enabled: true, url: 'amqp://b' },
        { submit: async () => ({ runId: 'x' }) },
      ),
    /no broker 'subscribe' binding/,
  );
});

test('startQueueConsumer wires enabled config: each message is submitted, stop unsubscribes', async () => {
  const submitted: QueueMessage[] = [];
  let stopped = false;
  let deliver: ((m: QueueMessage) => Promise<void>) | undefined;

  const config: QueueConfig = { enabled: true, url: 'amqp://b' };
  const handle = await startQueueConsumer(config, {
    submit: async (m) => {
      submitted.push(m);
      return { runId: 'r' };
    },
    subscribe: async (url, onMessage) => {
      assert.equal(url, 'amqp://b');
      deliver = onMessage;
      return async () => {
        stopped = true;
      };
    },
  });

  assert.equal(handle.enabled, true);
  await deliver!({ kind: 'task', input: {} });
  await deliver!({ kind: 'story', input: {} });
  assert.equal(submitted.length, 2);

  await handle.stop!();
  assert.equal(stopped, true);
});

test('startQueueConsumer: a submit rejection is routed to onError, not fatal to the subscription', async () => {
  const errors: unknown[] = [];
  let deliver: ((m: QueueMessage) => Promise<void>) | undefined;

  const handle = await startQueueConsumer(
    { enabled: true, url: 'amqp://b' },
    {
      submit: async () => {
        throw new Error('submit failed');
      },
      subscribe: async (_url, onMessage) => {
        deliver = onMessage;
        return async () => {};
      },
      onError: (error) => errors.push(error),
    },
  );

  assert.equal(handle.enabled, true);
  // The onMessage wrapper must NOT reject even though submit throws.
  await assert.doesNotReject(() => deliver!({ bad: true }));
  assert.equal(errors.length, 1);
  assert.ok(errors[0] instanceof Error);
});
