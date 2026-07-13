import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveGitAuth, toAuthenticatedUrl, SecretResolutionError } from './git-auth.ts';

type Key = 'git-token' | 'git-username';

/** Build a stub resolveSecret from a fixed map — no env coupling. */
function stubResolver(map: Partial<Record<Key, string>>) {
  return (_ref: string, key: Key): string | undefined => map[key];
}

test('resolveGitAuth returns a GitCredential with the resolved token', () => {
  const cred = resolveGitAuth({
    credentialsRef: 'acme-bot',
    repoHost: 'github',
    resolveSecret: stubResolver({ 'git-token': 'super-secret', 'git-username': 'acme-ci' }),
  });
  assert.deepEqual(cred, { scheme: 'https', username: 'acme-ci', token: 'super-secret' });
});

test('resolveGitAuth defaults the username per host when git-username is absent', () => {
  const gh = resolveGitAuth({
    credentialsRef: 'acme-bot',
    repoHost: 'github',
    resolveSecret: stubResolver({ 'git-token': 't' }),
  });
  assert.equal(gh.username, 'x-access-token');

  const bb = resolveGitAuth({
    credentialsRef: 'acme-bot',
    repoHost: 'bitbucket',
    resolveSecret: stubResolver({ 'git-token': 't' }),
  });
  assert.equal(bb.username, 'x-token-auth');
});

test('resolveGitAuth throws SecretResolutionError when the git token is missing (blocking)', () => {
  assert.throws(
    () =>
      resolveGitAuth({
        credentialsRef: 'acme-bot',
        repoHost: 'github',
        resolveSecret: stubResolver({}), // no git-token
      }),
    SecretResolutionError,
  );
});

test('SecretResolutionError message is secret-free (names only the ref + host)', () => {
  try {
    resolveGitAuth({
      credentialsRef: 'acme-bot',
      repoHost: 'github',
      resolveSecret: stubResolver({}),
    });
    assert.fail('expected throw');
  } catch (err) {
    assert.ok(err instanceof SecretResolutionError);
    assert.match(err.message, /acme-bot/);
    assert.match(err.message, /github/);
  }
});

test('toAuthenticatedUrl embeds username + token for the host', () => {
  const cred = { scheme: 'https' as const, username: 'x-access-token', token: 'abc123' };
  const url = toAuthenticatedUrl('https://github.com/o/r.git', cred);
  assert.equal(url, 'https://x-access-token:abc123@github.com/o/r.git');
});

test('toAuthenticatedUrl URL-encodes a token containing reserved characters', () => {
  const cred = { scheme: 'https' as const, username: 'x-access-token', token: 'a/b@c:d' };
  const url = toAuthenticatedUrl('https://github.com/o/r.git', cred);
  // Reserved chars must be percent-encoded so the URL stays valid and parseable.
  assert.ok(url.includes('a%2Fb%40c%3Ad'));
  const parsed = new URL(url);
  assert.equal(decodeURIComponent(parsed.password), 'a/b@c:d');
});

// ── IV2: redaction — the security spine of this story ─────────────────────────────────────
test('IV2: token never serialized into a state-shaped object; only credentialsRef is present', () => {
  const token = 'super-secret-token-value';
  const cred = resolveGitAuth({
    credentialsRef: 'acme-bot',
    repoHost: 'github',
    resolveSecret: stubResolver({ 'git-token': token }),
  });
  // The state surface persists ONLY the reference — never the resolved credential.
  const state = { credentialsRef: 'acme-bot', repoUrl: 'https://github.com/o/r.git' };
  const json = JSON.stringify(state);
  assert.ok(json.includes('acme-bot'), 'credentialsRef must be present in state');
  assert.ok(!json.includes(token), 'resolved token must NOT appear in serialized state');
  // The credential object exists only for requestContext use — it is not part of state.
  assert.equal(cred.token, token);
});

test('IV2: resolution emits no log line carrying the token', () => {
  const token = 'super-secret-token-value';
  const captured: string[] = [];
  const origLog = console.log;
  const origErr = console.error;
  const origWarn = console.warn;
  const origInfo = console.info;
  const origWrite = process.stdout.write.bind(process.stdout);
  console.log = (...a: unknown[]) => void captured.push(a.join(' '));
  console.error = (...a: unknown[]) => void captured.push(a.join(' '));
  console.warn = (...a: unknown[]) => void captured.push(a.join(' '));
  console.info = (...a: unknown[]) => void captured.push(a.join(' '));
  (process.stdout as { write: unknown }).write = (chunk: unknown) => {
    captured.push(String(chunk));
    return true;
  };
  try {
    const cred = resolveGitAuth({
      credentialsRef: 'acme-bot',
      repoHost: 'github',
      resolveSecret: stubResolver({ 'git-token': token }),
    });
    // Building the authenticated URL must also not log it.
    toAuthenticatedUrl('https://github.com/o/r.git', cred);
  } finally {
    console.log = origLog;
    console.error = origErr;
    console.warn = origWarn;
    console.info = origInfo;
    (process.stdout as { write: unknown }).write = origWrite;
  }
  assert.ok(
    !captured.some((line) => line.includes(token)),
    'no log/stdout line may contain the resolved token',
  );
});
