import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiAuth, type ApiAuthConfig } from './auth-backend.ts';

/** Save/restore the two auth env vars around a mutation, mirroring storage-backend.spec.ts. */
function withEnv(vars: Record<string, string | undefined>, fn: () => void): void {
  const keys = ['SYNTACT_API_AUTH_MODE', 'SYNTACT_API_AUTH_TOKEN'] as const;
  const prev: Record<string, string | undefined> = {};
  for (const k of keys) prev[k] = process.env[k];
  try {
    for (const k of keys) {
      const v = vars[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fn();
  } finally {
    for (const k of keys) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
}

test('resolveApiAuth defaults to the inert none mode when SYNTACT_API_AUTH_MODE is unset', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: undefined, SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    const cfg: ApiAuthConfig = resolveApiAuth();
    assert.deepEqual(cfg, { mode: 'none' });
  });
});

test('resolveApiAuth treats an empty / whitespace mode as none (inert-default invariant)', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: '   ', SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    assert.deepEqual(resolveApiAuth(), { mode: 'none' });
  });
});

test('resolveApiAuth reads static-token mode + token from env', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'static-token', SYNTACT_API_AUTH_TOKEN: 'secret-123' }, () => {
    assert.deepEqual(resolveApiAuth(), { mode: 'static-token', token: 'secret-123' });
  });
});

test('resolveApiAuth trims a surrounding-whitespace token', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'static-token', SYNTACT_API_AUTH_TOKEN: '  secret-123  ' }, () => {
    assert.deepEqual(resolveApiAuth(), { mode: 'static-token', token: 'secret-123' });
  });
});

test('resolveApiAuth explicit args override env (precedence: explicit → env → default)', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'none', SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    assert.deepEqual(resolveApiAuth({ mode: 'static-token', token: 'explicit' }), {
      mode: 'static-token',
      token: 'explicit',
    });
  });
});

test('resolveApiAuth explicit token overrides the env token', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'static-token', SYNTACT_API_AUTH_TOKEN: 'from-env' }, () => {
    assert.deepEqual(resolveApiAuth({ token: 'from-arg' }), {
      mode: 'static-token',
      token: 'from-arg',
    });
  });
});

test('resolveApiAuth explicit mode:none downshifts over an env static-token config (fail-open only when explicitly asked)', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'static-token', SYNTACT_API_AUTH_TOKEN: 'from-env' }, () => {
    assert.deepEqual(resolveApiAuth({ mode: 'none' }), { mode: 'none' });
  });
});

test('resolveApiAuth trims a surrounding-whitespace explicit token', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: undefined, SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    assert.deepEqual(resolveApiAuth({ mode: 'static-token', token: '  s  ' }), {
      mode: 'static-token',
      token: 's',
    });
  });
});

test('resolveApiAuth throws for an explicit static-token mode with a blank explicit token', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: undefined, SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    assert.throws(() => resolveApiAuth({ mode: 'static-token', token: '   ' }), /requires SYNTACT_API_AUTH_TOKEN/);
  });
});

test('resolveApiAuth throws an actionable error for static-token without a token', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'static-token', SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    assert.throws(() => resolveApiAuth(), /requires SYNTACT_API_AUTH_TOKEN/);
  });
});

test('resolveApiAuth throws for a static-token mode with a blank token', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'static-token', SYNTACT_API_AUTH_TOKEN: '   ' }, () => {
    assert.throws(() => resolveApiAuth(), /requires SYNTACT_API_AUTH_TOKEN/);
  });
});

test('resolveApiAuth throws an actionable error for an unknown mode', () => {
  withEnv({ SYNTACT_API_AUTH_MODE: 'oauth-magic', SYNTACT_API_AUTH_TOKEN: undefined }, () => {
    assert.throws(() => resolveApiAuth(), /Unknown SYNTACT_API_AUTH_MODE='oauth-magic'/);
  });
});
