// MVP secret backend: credentialsRef (namespace) + key → env var.
//
// Naming contract: CRED_<UPPER_SNAKE(ref)>_<KEY>, e.g. credentialsRef "acme-bot" + 'git-token'
//   → CRED_ACME_BOT_GIT_TOKEN. UPPER_SNAKE = uppercase, every non-alphanumeric → '_'.
// Operators wire `.env` deterministically from this transform.
//
// Production swap (GitHub App JWT → installation-token exchange / external secret manager)
// sits behind this SAME `resolveSecret(ref, key)` signature — it is NOT built here (NFR8 MVP).
//
// Self-contained on purpose: only `node:*` globals (process.env), no relative imports, so the
// co-located spec runs under Node's native test runner with type-stripping (6.1/6.2 caveat).

export type SecretKey = 'git-token' | 'git-username' | 'tracker-token';

/** Thrown when a *required* secret cannot be resolved. Message MUST stay secret-free. */
export class SecretResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecretResolutionError';
  }
}

const KEY_SUFFIX: Record<SecretKey, string> = {
  'git-token': 'GIT_TOKEN',
  'git-username': 'GIT_USERNAME',
  'tracker-token': 'TRACKER_TOKEN',
};

/** Deterministic env-var name for a (credentialsRef, key) pair — the MVP naming contract. */
export function envVarFor(credentialsRef: string, key: SecretKey): string {
  const ns = credentialsRef.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return `CRED_${ns}_${KEY_SUFFIX[key]}`;
}

/**
 * Resolve secret material for a `credentialsRef` + `key` from the env-namespace map.
 * Returns `undefined` for an empty ref, an unknown ref, or an unset/empty env var — callers
 * decide whether that is blocking (git) or non-blocking (tracker). Never logs the secret.
 */
export function resolveSecret(credentialsRef: string, key: SecretKey): string | undefined {
  if (!credentialsRef) return undefined;
  const value = process.env[envVarFor(credentialsRef, key)];
  return value && value.length > 0 ? value : undefined;
}
