import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nonBlocking, withRetry } from './with-retry.ts';

test('withRetry resolves on a later attempt without throwing', async () => {
  let calls = 0;
  const result = await withRetry(
    async () => {
      calls++;
      if (calls < 2) throw new Error('transient');
      return 'ok';
    },
    { attempts: 3, backoffMs: 1 },
  );
  assert.equal(result, 'ok');
  assert.equal(calls, 2);
});

test('withRetry rejects after exhausting the bound (call count == attempts)', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      withRetry(
        async () => {
          calls++;
          throw new Error('always');
        },
        { attempts: 2, backoffMs: 1 },
      ),
    /always/,
  );
  assert.equal(calls, 2);
});

test('withRetry defaults to 2 attempts', async () => {
  let calls = 0;
  await assert.rejects(() =>
    withRetry(async () => {
      calls++;
      throw new Error('x');
    }),
  );
  assert.equal(calls, 2);
});

test('nonBlocking returns the fn result on success and does not log', async () => {
  let warned = 0;
  const log = { warn: () => warned++ };
  const result = await nonBlocking(async () => 42, log, 'ctx', -1);
  assert.equal(result, 42);
  assert.equal(warned, 0);
});

test('nonBlocking swallows a throw, logs warn once, and returns the fallback (FR16)', async () => {
  const warnings: string[] = [];
  const log = { warn: (m: string) => warnings.push(m) };
  const result = await nonBlocking(
    async () => {
      throw new Error('explode');
    },
    log,
    'doThing',
    'fallback',
  );
  assert.equal(result, 'fallback');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /doThing/);
  assert.match(warnings[0], /explode/);
});

test('nonBlocking tolerates a no-op logger ({}) on failure', async () => {
  const result = await nonBlocking(
    async () => {
      throw new Error('boom');
    },
    {},
    'ctx',
    'fb',
  );
  assert.equal(result, 'fb');
});

test('nonBlocking emits the provider-qualified [tracker:${ctx}] prefix for both providers (Story 8.3)', async () => {
  const boom = async () => {
    throw new Error('explode');
  };

  const githubWarnings: string[] = [];
  await nonBlocking(
    boom,
    { warn: (m: string) => githubWarnings.push(m) },
    'github:postIssueComment',
    undefined,
  );
  assert.equal(githubWarnings.length, 1);
  assert.match(
    githubWarnings[0],
    /^\[tracker:github:postIssueComment\] failed \(non-blocking\): explode$/,
  );

  const jiraWarnings: string[] = [];
  await nonBlocking(
    boom,
    { warn: (m: string) => jiraWarnings.push(m) },
    'jira:postComment',
    undefined,
  );
  assert.equal(jiraWarnings.length, 1);
  assert.match(jiraWarnings[0], /^\[tracker:jira:postComment\] failed \(non-blocking\): explode$/);
});

test('nonBlocking scrubs a credentialed URL embedded in the error before logging (NFR8)', async () => {
  const warnings: string[] = [];
  const log = { warn: (m: string) => warnings.push(m) };
  await nonBlocking(
    async () => {
      throw new Error('push to https://x-access-token:ghp_SECRET@github.com/org/repo.git failed');
    },
    log,
    'github:postIssueComment',
    undefined,
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /https:\/\/\*\*\*@/);
  assert.doesNotMatch(warnings[0], /ghp_SECRET/);
  assert.doesNotMatch(warnings[0], /x-access-token/);
});

test('nonBlocking scrubs a bearer token embedded in the error before logging (NFR8)', async () => {
  const warnings: string[] = [];
  const log = { warn: (m: string) => warnings.push(m) };
  await nonBlocking(
    async () => {
      throw new Error('auth rejected: Bearer eyJhbGci.secret-payload_42');
    },
    log,
    'jira:postComment',
    undefined,
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Bearer \*\*\*/);
  assert.doesNotMatch(warnings[0], /eyJhbGci/);
  assert.doesNotMatch(warnings[0], /secret-payload_42/);
});
