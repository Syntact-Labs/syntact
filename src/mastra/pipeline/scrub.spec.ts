import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrub } from './scrub.ts';

test('scrub masks a credentialed URL (parity with commit.ts NFR8)', () => {
  const out = scrub(
    'git push failed: https://x-access-token:ghp_SECRET@github.com/org/repo.git denied',
  );
  assert.match(out, /https:\/\/\*\*\*@/);
  assert.doesNotMatch(out, /ghp_SECRET/);
  assert.doesNotMatch(out, /x-access-token/);
});

test('scrub masks a bearer token, including dotted JWTs', () => {
  const out = scrub('request rejected: Bearer eyJhbGci.payload-part_99');
  assert.match(out, /Bearer \*\*\*/);
  assert.doesNotMatch(out, /eyJhbGci/);
  assert.doesNotMatch(out, /payload-part_99/);
});

test('scrub masks an Authorization header value (Bearer-prefixed)', () => {
  const out = scrub('headers: { Authorization: Bearer eyJsecret.token }');
  assert.match(out, /Authorization: \*\*\*/);
  assert.doesNotMatch(out, /eyJsecret/);
});

test('scrub masks an Authorization header value (raw token)', () => {
  const out = scrub('Authorization: ghp_RawHeaderToken123 was rejected');
  assert.match(out, /Authorization: \*\*\*/);
  assert.doesNotMatch(out, /ghp_RawHeaderToken123/);
});

test('scrub masks GitHub token prefixes (ghp_/gho_/ghu_/ghs_/ghr_)', () => {
  for (const tok of ['ghp_AbC123', 'gho_AbC123', 'ghu_AbC123', 'ghs_AbC123', 'ghr_AbC123']) {
    const out = scrub(`token ${tok} is invalid`);
    assert.match(out, /gh\*\*\*/);
    assert.doesNotMatch(out, new RegExp(tok));
  }
});

test('scrub masks Slack token prefixes (xoxb-/xoxa-/xoxp-/xoxr-/xoxs-)', () => {
  const out = scrub('slack call failed with xoxb-123-456-abcDEF');
  assert.match(out, /xox\*\*\*/);
  assert.doesNotMatch(out, /xoxb-123-456-abcDEF/);
});

test('scrub leaves plain diagnostic text untouched', () => {
  const msg = 'Connection refused to 10.0.0.1:5432 after 3 attempts (ECONNREFUSED)';
  assert.equal(scrub(msg), msg);
});

test('scrub is idempotent (re-scrubbing an already-masked message is stable)', () => {
  const once = scrub('https://x-access-token:ghp_SECRET@github.com/o/r.git');
  assert.equal(scrub(once), once);
});
