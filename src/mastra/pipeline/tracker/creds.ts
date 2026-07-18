// Tracker token resolver — the credential-resolution seam the Epic 8 `resolveTracker()` adapter
// factory consumes. The full TrackerAdapter interface and provider implementations (GitHub
// octokit / Jira / Bitbucket) are Epic 8 scope and are NOT built here.
//
// Relative-import-free on purpose (node:test caveat): `resolveSecret` is INJECTED, narrowed to
// the 'tracker-token' key so a caller cannot accidentally request the git token here. The thin
// resolve-credentials step wires the real `secret-backend.resolveSecret` in.

type ResolveTrackerSecretFn = (ref: string, key: 'tracker-token') => string | undefined;

/**
 * Resolve the tracker API token for a run. Returns `null` when unresolvable — the Epic 8
 * `resolveTracker()` adapter logs-and-continues on `null` (FR16, non-blocking). NEVER throws,
 * NEVER logs the token. A missing tracker token must not abort a stage (contrast the git
 * credential, which is blocking).
 */
export function resolveTrackerToken(args: {
  credentialsRef: string;
  resolveSecret: ResolveTrackerSecretFn;
}): string | null {
  const token = args.credentialsRef
    ? args.resolveSecret(args.credentialsRef, 'tracker-token')
    : undefined;
  return token ?? null;
}
