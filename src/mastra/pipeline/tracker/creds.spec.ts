import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTrackerToken } from './creds.ts';

type TrackerKey = 'tracker-token';

function stubResolver(value: string | undefined) {
  return (_ref: string, _key: TrackerKey): string | undefined => value;
}

test('resolveTrackerToken returns the token when present', () => {
  const token = resolveTrackerToken({
    credentialsRef: 'acme-bot',
    resolveSecret: stubResolver('trk-fixture'),
  });
  assert.equal(token, 'trk-fixture');
});

test('resolveTrackerToken returns null when the token is absent (FR16 degrade — no throw)', () => {
  const token = resolveTrackerToken({
    credentialsRef: 'acme-bot',
    resolveSecret: stubResolver(undefined),
  });
  assert.equal(token, null);
});

test('resolveTrackerToken returns null for an empty credentialsRef (no throw)', () => {
  const token = resolveTrackerToken({
    credentialsRef: '',
    resolveSecret: stubResolver('should-not-be-read'),
  });
  assert.equal(token, null);
});

test('resolveTrackerToken never throws', () => {
  assert.doesNotThrow(() =>
    resolveTrackerToken({ credentialsRef: 'acme-bot', resolveSecret: stubResolver(undefined) }),
  );
});
