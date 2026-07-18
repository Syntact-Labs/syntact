import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectProvider, resolveTracker, makeNoTrackerAdapter } from './resolve-tracker.ts';
import type { TrackerAdapter } from './tracker-adapter.ts';

// Inject a stub tracker-token resolver (mirrors creds.spec.ts stubResolver).
function stub(value: string | undefined) {
  return (_ref: string, _key: 'tracker-token'): string | undefined => value;
}

const base = { credentialsRef: 'acme-bot' };

// --- IV1: detection matrix (each provider / host fixture + override precedence + unmapped) -------

test('detect: github.com → github', () => {
  assert.equal(detectProvider({ repoUrl: 'https://github.com/o/n.git' }), 'github');
});

test('detect: bitbucket.org → bitbucket', () => {
  assert.equal(detectProvider({ repoUrl: 'https://bitbucket.org/o/n.git' }), 'bitbucket');
});

test('detect: jiraBaseUrl present → jira (presence selects Jira, FR15)', () => {
  assert.equal(
    detectProvider({
      repoUrl: 'https://github.com/o/n.git',
      jiraBaseUrl: 'https://x.atlassian.net',
    }),
    'jira',
  );
});

test('detect: trackerOverride beats both host and jiraBaseUrl (CR4)', () => {
  assert.equal(
    detectProvider({
      repoUrl: 'https://github.com/o/n.git',
      jiraBaseUrl: 'https://x.atlassian.net',
      trackerOverride: 'bitbucket',
    }),
    'bitbucket',
  );
});

test('detect: trackerOverride jira on a github repo with no jiraBaseUrl → jira (override wins)', () => {
  assert.equal(
    detectProvider({ repoUrl: 'https://github.com/o/n.git', trackerOverride: 'jira' }),
    'jira',
  );
});

test('detect: unparseable repoUrl → none (no throw)', () => {
  assert.equal(detectProvider({ repoUrl: 'not a url' }), 'none');
});

test('detect: self-hosted host disambiguated via repoHost override', () => {
  assert.equal(
    detectProvider({ repoUrl: 'https://git.acme.internal/o/n.git', repoHost: 'github' }),
    'github',
  );
});

test('detect: self-hosted host with no repoHost / override → none (log-only)', () => {
  assert.equal(detectProvider({ repoUrl: 'https://git.acme.internal/o/n.git' }), 'none');
});

test('detect: enterprise github.* host matches github via includes', () => {
  assert.equal(detectProvider({ repoUrl: 'https://github.acme.com/o/n.git' }), 'github');
});

test('detectProvider never throws on any input', () => {
  assert.doesNotThrow(() => detectProvider({ repoUrl: '' }));
});

// --- AC7: resolveTracker always returns an adapter -----------------------------------------------

test('resolve: none provider → noTracker adapter', () => {
  const a = resolveTracker({ ...base, repoUrl: 'not a url', resolveSecret: stub('trk') });
  assert.equal(a.provider, 'none');
});

test('resolve: null token → noTracker even when github detected', () => {
  const a = resolveTracker({
    ...base,
    repoUrl: 'https://github.com/o/n.git',
    resolveSecret: stub(undefined),
  });
  assert.equal(a.provider, 'none');
});

test('resolve: github detected but no factory wired → noTracker', () => {
  const a = resolveTracker({
    ...base,
    repoUrl: 'https://github.com/o/n.git',
    resolveSecret: stub('trk'),
  });
  assert.equal(a.provider, 'none');
});

test('resolve: factory wired for detected provider → that adapter', () => {
  const fake = { provider: 'github' } as unknown as TrackerAdapter;
  const a = resolveTracker({
    ...base,
    repoUrl: 'https://github.com/o/n.git',
    resolveSecret: stub('trk'),
    factories: { github: () => fake },
  });
  assert.equal(a.provider, 'github');
});

test('resolve: factory receives the resolved (non-null) token', () => {
  let seenToken: string | null = null;
  resolveTracker({
    ...base,
    repoUrl: 'https://github.com/o/n.git',
    resolveSecret: stub('trk-fixture'),
    factories: {
      github: (ctx) => {
        seenToken = ctx.token;
        return { provider: 'github' } as unknown as TrackerAdapter;
      },
    },
  });
  assert.equal(seenToken, 'trk-fixture');
});

test('resolve: factory receives repoOwner and repoName extracted from repoUrl', () => {
  let seenOwner: string | undefined;
  let seenName: string | undefined;
  resolveTracker({
    ...base,
    repoUrl: 'https://github.com/Gamaroff/syntact.git',
    resolveSecret: stub('trk'),
    factories: {
      github: (ctx) => {
        seenOwner = ctx.repoOwner;
        seenName = ctx.repoName;
        return { provider: 'github' } as unknown as TrackerAdapter;
      },
    },
  });
  assert.equal(seenOwner, 'Gamaroff');
  assert.equal(seenName, 'syntact');
});

test('resolve: factory receives repoOwner/repoName without .git suffix', () => {
  let seenOwner: string | undefined;
  let seenName: string | undefined;
  resolveTracker({
    ...base,
    repoUrl: 'https://github.com/myorg/myrepo',
    resolveSecret: stub('trk'),
    factories: {
      github: (ctx) => {
        seenOwner = ctx.repoOwner;
        seenName = ctx.repoName;
        return { provider: 'github' } as unknown as TrackerAdapter;
      },
    },
  });
  assert.equal(seenOwner, 'myorg');
  assert.equal(seenName, 'myrepo');
});

test('resolve: never throws when token is absent (FR16 degrade)', () => {
  assert.doesNotThrow(() =>
    resolveTracker({
      ...base,
      repoUrl: 'https://github.com/o/n.git',
      resolveSecret: stub(undefined),
    }),
  );
});

// --- IV2: no-op on re-entry against noTrackerAdapter ---------------------------------------------

test('noTracker: re-invoking mutating methods is a no-op and never throws', async () => {
  const a = makeNoTrackerAdapter();
  await assert.doesNotReject(async () => {
    await a.signalStart({ issueRef: 'I-1' });
    await a.signalStart({ issueRef: 'I-1' });
    await a.postPRComment({ pr: { url: '' }, marker: 'm', body: 'b' });
    await a.postPRComment({ pr: { url: '' }, marker: 'm', body: 'b' }); // 2nd call — still no-op
    await a.postIssueComment({ issueRef: 'I-1', marker: 'm', body: 'b' });
    await a.postIssueComment({ issueRef: 'I-1', marker: 'm', body: 'b' });
    await a.transitionStatus({ issueRef: 'I-1', candidates: ['Done'] });
    await a.transitionStatus({ issueRef: 'I-1', candidates: ['Done'] });
    await a.setPriority({ issueRef: 'I-1', priority: 'P2' });
    await a.setPriority({ issueRef: 'I-1', priority: 'P2' });
    await a.closeIssue({ issueRef: 'I-1' });
    await a.closeIssue({ issueRef: 'I-1' });
    await a.moveBoard({ issueRef: 'I-1', column: 'Done' });
    await a.moveBoard({ issueRef: 'I-1', column: 'Done' });
  });
});

test('noTracker: openPR resolves to an empty PullRequestRef (url === "")', async () => {
  const a = makeNoTrackerAdapter();
  const ref = await a.openPR({ head: 'feat', base: 'develop', title: 't', body: 'b' });
  assert.equal(ref.url, '');
});

test('noTracker: logger.debug is invoked when supplied (log-only behaviour)', async () => {
  const seen: string[] = [];
  const a = makeNoTrackerAdapter({ debug: (m) => seen.push(m) });
  await a.signalStart({ issueRef: 'I-1' });
  assert.ok(seen.some((m) => m.includes('signalStart')));
});
