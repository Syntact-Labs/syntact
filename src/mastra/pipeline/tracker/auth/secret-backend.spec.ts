import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSecret, envVarFor, SecretResolutionError } from './secret-backend.ts';

beforeEach(() => {
  process.env.CRED_ACME_BOT_GIT_TOKEN = 'tkn-fixture';
  process.env.CRED_ACME_BOT_GIT_USERNAME = 'acme-ci';
  process.env.CRED_ACME_BOT_TRACKER_TOKEN = 'trk-fixture';
});

after(() => {
  delete process.env.CRED_ACME_BOT_GIT_TOKEN;
  delete process.env.CRED_ACME_BOT_GIT_USERNAME;
  delete process.env.CRED_ACME_BOT_TRACKER_TOKEN;
});

test('envVarFor follows the CRED_<UPPER_SNAKE(ref)>_<KEY> naming contract', () => {
  assert.equal(envVarFor('acme-bot', 'git-token'), 'CRED_ACME_BOT_GIT_TOKEN');
  assert.equal(envVarFor('acme-bot', 'git-username'), 'CRED_ACME_BOT_GIT_USERNAME');
  assert.equal(envVarFor('acme-bot', 'tracker-token'), 'CRED_ACME_BOT_TRACKER_TOKEN');
});

test('envVarFor maps every non-alphanumeric to underscore', () => {
  assert.equal(envVarFor('acme.bot/ci-1', 'git-token'), 'CRED_ACME_BOT_CI_1_GIT_TOKEN');
});

test('resolveSecret returns the seeded value for a known ref + key', () => {
  assert.equal(resolveSecret('acme-bot', 'git-token'), 'tkn-fixture');
  assert.equal(resolveSecret('acme-bot', 'git-username'), 'acme-ci');
  assert.equal(resolveSecret('acme-bot', 'tracker-token'), 'trk-fixture');
});

test('resolveSecret returns undefined for an unknown ref', () => {
  assert.equal(resolveSecret('nope', 'git-token'), undefined);
});

test('resolveSecret returns undefined for an unset key on a known ref', () => {
  delete process.env.CRED_ACME_BOT_GIT_TOKEN;
  assert.equal(resolveSecret('acme-bot', 'git-token'), undefined);
});

test('resolveSecret returns undefined for an empty credentialsRef', () => {
  assert.equal(resolveSecret('', 'git-token'), undefined);
});

test('SecretResolutionError carries its name', () => {
  const err = new SecretResolutionError('no token');
  assert.equal(err.name, 'SecretResolutionError');
  assert.ok(err instanceof Error);
});
