import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRepoUrl, RepoUrlParseError } from './repo-url.ts';

test('parses github.com HTTPS with .git', () => {
  assert.deepEqual(parseRepoUrl('https://github.com/org/name.git'), {
    repoHost: 'github',
    repoOwner: 'org',
    repoName: 'name',
  });
});

test('parses bitbucket.org HTTPS with .git', () => {
  assert.deepEqual(parseRepoUrl('https://bitbucket.org/workspace/repo.git'), {
    repoHost: 'bitbucket',
    repoOwner: 'workspace',
    repoName: 'repo',
  });
});

test('parses enterprise github host by hostname substring', () => {
  assert.deepEqual(parseRepoUrl('https://github.enterprise.acme.com/acme/widgets.git'), {
    repoHost: 'github',
    repoOwner: 'acme',
    repoName: 'widgets',
  });
});

test('parses SSH scp-like form', () => {
  assert.deepEqual(parseRepoUrl('git@github.com:org/name.git'), {
    repoHost: 'github',
    repoOwner: 'org',
    repoName: 'name',
  });
});

test('parses URL without trailing .git', () => {
  assert.deepEqual(parseRepoUrl('https://github.com/org/name'), {
    repoHost: 'github',
    repoOwner: 'org',
    repoName: 'name',
  });
});

test('ambiguous enterprise host without override throws RepoUrlParseError', () => {
  assert.throws(() => parseRepoUrl('https://git.acme.io/acme/widgets.git'), RepoUrlParseError);
});

test('ambiguous enterprise host WITH override parses correctly', () => {
  assert.deepEqual(
    parseRepoUrl('https://git.acme.io/acme/widgets.git', { repoHost: 'bitbucket' }),
    { repoHost: 'bitbucket', repoOwner: 'acme', repoName: 'widgets' },
  );
});

test('invalid URL throws RepoUrlParseError', () => {
  assert.throws(() => parseRepoUrl('not-a-url'), RepoUrlParseError);
});

test('URL with only one path segment throws RepoUrlParseError', () => {
  assert.throws(() => parseRepoUrl('https://github.com/onlyowner'), RepoUrlParseError);
});
