// GitAuth resolver: shapes a per-run secret into a scoped git credential + authenticated URL
// for clone (Story 6.2) and the future push tool (Story 7.2).
//
// Relative-import-free on purpose (node:test caveat): `resolveSecret` is INJECTED rather than
// imported, and `SecretResolutionError` is defined locally — so this module and its co-located
// spec run under Node's native test runner with type-stripping. The thin resolve-credentials
// step (tsc-only) wires the real `secret-backend.resolveSecret` in.

export interface GitCredential {
  scheme: 'https';
  username: string;
  token: string;
}

/** Secret keys this resolver may request. Mirrors `secret-backend.SecretKey` (kept local to
 *  avoid a runtime relative import). */
type GitSecretKey = 'git-token' | 'git-username';

type ResolveSecretFn = (ref: string, key: GitSecretKey) => string | undefined;

/**
 * Raised when a *required* git credential cannot be resolved (blocking — clone/push cannot
 * proceed). Defined locally (not imported from secret-backend) so this module stays
 * relative-import-free; the resolve-credentials step catches ANY throw broadly rather than
 * relying on cross-module `instanceof`. The message MUST stay secret-free.
 */
export class SecretResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecretResolutionError';
  }
}

/** Default git username per host when `git-username` is not explicitly configured. */
const DEFAULT_USERNAME: Record<string, string> = {
  github: 'x-access-token', // GitHub App installation-token convention
  bitbucket: 'x-token-auth',
};

/**
 * Resolve a scoped git credential for a run. Throws `SecretResolutionError` (blocking) when no
 * git token resolves. Never logs the token.
 */
export function resolveGitAuth(args: {
  credentialsRef: string;
  repoHost: 'github' | 'bitbucket';
  resolveSecret: ResolveSecretFn;
}): GitCredential {
  const { credentialsRef, repoHost, resolveSecret } = args;
  const token = resolveSecret(credentialsRef, 'git-token');
  if (!token) {
    // SECRET-FREE message — never include the token or the resolved env value.
    throw new SecretResolutionError(
      `No git credential resolved for credentialsRef "${credentialsRef}" (host ${repoHost}).`,
    );
  }
  const username =
    resolveSecret(credentialsRef, 'git-username') ?? DEFAULT_USERNAME[repoHost] ?? 'git';
  return { scheme: 'https', username, token };
}

/**
 * Build an HTTPS URL carrying the credential, for `git clone` / `git push`.
 * SECRET-BEARING — transient use only. NEVER log or persist the return value.
 */
export function toAuthenticatedUrl(repoUrl: string, cred: GitCredential): string {
  const u = new URL(repoUrl);
  u.username = encodeURIComponent(cred.username);
  u.password = encodeURIComponent(cred.token);
  return u.toString();
}
