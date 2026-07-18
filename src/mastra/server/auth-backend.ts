// API authentication seam for the Mastra trigger surface (:4111 /api/*).
//
// task.119 (Production-Roadmap P0-1) — mirrors the resolve-seam pattern in
// ../storage-backend.ts (`resolveStorageBackend`) and ../pipeline/workspace/sandbox.ts
// (`resolveProvider`): explicit-arg → env → default precedence, with a clear throw for an
// unknown / misconfigured mode.
//
// Kept intentionally dependency-free (no @mastra/* imports) so the co-located spec runs
// directly under `node --experimental-strip-types` — the same constraint storage-backend.ts
// honours. The concrete provider (SimpleAuth) is constructed from this resolved config in
// src/mastra/index.ts (the live runtime module), NOT here.

/** Supported API-auth modes. `none` is the inert default; `static-token` enforces a bearer check. */
export type ApiAuthMode = 'none' | 'static-token';

/**
 * Resolved API-auth configuration returned by {@link resolveApiAuth}.
 * Discriminated on `mode` so the caller in index.ts can register `server.auth` only when
 * a credential is actually configured.
 */
export type ApiAuthConfig = { mode: 'none' } | { mode: 'static-token'; token: string };

export interface ResolveApiAuthOptions {
  /** Overrides `SYNTACT_API_AUTH_MODE`; defaults to `'none'`. */
  mode?: string;
  /** Overrides `SYNTACT_API_AUTH_TOKEN`. */
  token?: string;
}

/** Treat unset / empty / whitespace-only env values as absent (preserves the inert `none` default). */
function coalesceBlank(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * Resolve the API-auth config: explicit arg → env → default `'none'`.
 *
 * - `none` (default, inert): the trigger surface stays open; index.ts emits a boot-time WARNING so
 *   the gap is visible. This preserves keyless local `docker compose up`.
 * - `static-token`: requires a non-empty `SYNTACT_API_AUTH_TOKEN`; throws an actionable error if absent.
 * - any other mode: throws an actionable error (mirrors storage-backend's unknown-backend throw).
 *
 * @throws Error when mode is `static-token` without a token, or when the mode is unrecognised.
 */
export function resolveApiAuth(opts: ResolveApiAuthOptions = {}): ApiAuthConfig {
  const mode = coalesceBlank(opts.mode) ?? coalesceBlank(process.env.SYNTACT_API_AUTH_MODE) ?? 'none';

  switch (mode) {
    case 'none':
      return { mode: 'none' };
    case 'static-token': {
      const token = coalesceBlank(opts.token) ?? coalesceBlank(process.env.SYNTACT_API_AUTH_TOKEN);
      if (token === undefined) {
        throw new Error(
          `SYNTACT_API_AUTH_MODE='static-token' requires SYNTACT_API_AUTH_TOKEN to be set to a non-empty secret. ` +
            `Set the token (and have CLI/harness callers send it as a Bearer credential), or set ` +
            `SYNTACT_API_AUTH_MODE='none' to leave the trigger surface open. ` +
            `See docs/deployment/deployment-contract.md.`,
        );
      }
      return { mode: 'static-token', token };
    }
    default:
      throw new Error(
        `Unknown SYNTACT_API_AUTH_MODE='${mode}'. Supported modes: 'none' (default, inert) or 'static-token'. ` +
          `A full SSO/JWT provider is a deployer-swap extension point — see docs/deployment/deployment-contract.md.`,
      );
  }
}
