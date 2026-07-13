import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishTrackerAdapter } from './publish-tracker-adapter.ts';
import type { TrackerAdapter, TrackerContext } from './tracker-adapter';

// A recording requestContext that exposes ONLY `set` — proving the helper never needs `setState`
// (NFR8: the live-token adapter is published ephemerally, never snapshotted).
function fakeRequestContext() {
  const sets: Array<[string, unknown]> = [];
  return {
    rc: { set: (key: string, value: unknown) => void sets.push([key, value]) },
    sets,
  };
}

const stubResolveSecret =
  (value: string | undefined) =>
  (_ref: string, _key: 'tracker-token'): string | undefined =>
    value;

// Fake github factory — returns an adapter discriminated as 'github', no real octokit / IO. Only the
// `provider` discriminant is asserted, so the fake's method bodies are inert.
const fakeGithubFactory = (_ctx: TrackerContext): TrackerAdapter => ({
  provider: 'github',
  async signalStart() {},
  async transitionStatus() {},
  async setPriority() {},
  async openPR() {
    return { url: 'https://example/pr/1', number: 1 };
  },
  async postPRComment() {},
  async postIssueComment() {},
  async closeIssue() {},
  async moveBoard() {},
});

const GH_INPUT = { repoUrl: 'https://github.com/acme/widgets.git', credentialsRef: 'acme-bot' };

test('publishes a real (provider github) adapter when token + factory are present (AC1)', () => {
  const { rc, sets } = fakeRequestContext();
  const result = publishTrackerAdapter({
    inputData: GH_INPUT,
    requestContext: rc,
    resolveSecret: stubResolveSecret('trk-token'),
    factories: { github: fakeGithubFactory },
  });

  assert.deepEqual(result, { ok: true });
  assert.equal(sets.length, 1);
  assert.equal(sets[0][0], 'trackerAdapter');
  assert.equal((sets[0][1] as TrackerAdapter).provider, 'github');
});

test('publishes noTrackerAdapter when the tracker token is absent (IV1 / AC7)', () => {
  const { rc, sets } = fakeRequestContext();
  const result = publishTrackerAdapter({
    inputData: GH_INPUT,
    requestContext: rc,
    resolveSecret: stubResolveSecret(undefined), // 'tracker-token' → undefined
    factories: { github: fakeGithubFactory },
  });

  assert.deepEqual(result, { ok: true });
  assert.equal(sets.length, 1);
  assert.equal((sets[0][1] as TrackerAdapter).provider, 'none');
});

test('publishes via requestContext.set only — never setState (NFR8, live token)', () => {
  // The fake requestContext has no `setState`; the helper completing proves it is not needed.
  const { rc, sets } = fakeRequestContext();
  publishTrackerAdapter({
    inputData: GH_INPUT,
    requestContext: rc,
    resolveSecret: stubResolveSecret('trk-token'),
    factories: { github: fakeGithubFactory },
  });
  assert.equal(sets.length, 1);
  assert.equal(sets[0][0], 'trackerAdapter');
});

test('credentials-absent path returns { ok: true } and never throws (FR16 / IV1)', () => {
  const { rc } = fakeRequestContext();
  assert.doesNotThrow(() =>
    publishTrackerAdapter({
      inputData: { repoUrl: 'https://github.com/acme/widgets.git', credentialsRef: '' },
      requestContext: rc,
      resolveSecret: stubResolveSecret(undefined),
      factories: { github: fakeGithubFactory },
    }),
  );
});

test('reads repoUrl from state when inputData omits it', () => {
  const { rc, sets } = fakeRequestContext();
  publishTrackerAdapter({
    inputData: { credentialsRef: 'acme-bot' },
    state: { repoUrl: 'https://github.com/acme/widgets.git', credentialsRef: 'acme-bot' },
    requestContext: rc,
    resolveSecret: stubResolveSecret('trk-token'),
    factories: { github: fakeGithubFactory },
  });
  assert.equal((sets[0][1] as TrackerAdapter).provider, 'github');
});
