// Bounded-retry + non-blocking guards for the tracker provider adapters (Epic 8, Stories 8.2–8.4).
// These are the single place the "log-and-continue" guarantee (FR16) and the bounded-retry
// guarantee (NFR2) live, so every adapter method body routes through them.
//
// Runtime-light on purpose (node:test caveat): the only runtime import is the shared `scrub` helper
// (plain string→string, no imports of its own); the `TrackerLogger` import is type-only. So this
// module still type-strips cleanly under `node --experimental-strip-types` and never pulls a
// provider runtime (octokit) into a spec.

import type { TrackerLogger } from './tracker-adapter';
import { scrub } from '../scrub.ts';

/**
 * Retry an async `fn` up to `attempts` times (default 2). On the final failure it REJECTS — the
 * caller's `nonBlocking` guard is responsible for swallowing it (FR16). Small linear backoff; the
 * loop is strictly bounded (NFR2 — never unbounded). Resolves with the first successful result.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; backoffMs?: number } = {},
): Promise<T> {
  const attempts = opts.attempts ?? 2;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await delay((opts.backoffMs ?? 50) * (i + 1));
    }
  }
  throw lastErr;
}

/**
 * Run `fn`; on ANY throw, log via the injected logger at `warn` and resolve with `fallback`. This is
 * the single "log-and-continue" seam (FR16) every adapter method passes through — a tracker failure
 * logs and returns, never throws past this boundary. The error message is run through the shared
 * `scrub` helper (NFR8) before logging, so a credential embedded in an SDK/transport error can never
 * reach logs or telemetry — the redaction is enforced, not incidental.
 *
 * `ctx` is **provider-qualified** (e.g. `'github:postIssueComment'`, `'jira:postComment'`) so the
 * emitted prefix `[tracker:${ctx}]` correctly identifies the provider. Story 8.2 hard-coded
 * `[tracker:github]` here; Story 8.3 parameterised it and qualified every call site so Jira logs as
 * `[tracker:jira:…]` and GitHub as `[tracker:github:…]`.
 */
export async function nonBlocking<T>(
  fn: () => Promise<T>,
  log: TrackerLogger,
  ctx: string,
  fallback: T,
): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    log.warn?.(`[tracker:${ctx}] failed (non-blocking): ${scrub(errMsg(e))}`);
    return fallback;
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
