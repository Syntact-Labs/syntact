// publishTrackerAdapter — the IO-free core of the develop-story `resolve-tracker-step` (Epic 8,
// Story 8.5). It resolves the per-run TrackerAdapter ONCE via `resolveTracker` and publishes it to
// `requestContext` (ephemeral, NFR8 — the adapter holds a live token and must never be snapshotted).
//
// Extracted out of `resolve-tracker-step.ts` on purpose: that step imports `@mastra/core/workflows`
// and the three real provider factories (octokit / jira.js), none of which load under the project's
// `node --experimental-strip-types` test runner. Keeping the publish logic here — depending only on
// the type-strip-safe `./resolve-tracker` (which imports `./creds.ts` + type-only `./tracker-adapter`)
// — lets its co-located spec verify AC1 / AC7 / IV1 without dragging a provider SDK or mastra into the
// runner, mirroring why the provider factories themselves carry no co-located spec.
//
// `.ts` extension on the value import is required: it is resolved at runtime by the node:test
// `--experimental-strip-types` loader (same convention as `resolve-tracker.ts` → `./creds.ts`).

import { resolveTracker, noTrackerAdapter } from './resolve-tracker.ts';
import type {
  TrackerAdapter,
  TrackerAdapterFactory,
  TrackerLogger,
  TrackerProvider,
} from './tracker-adapter';

/** Structural shape of the injected secret backend (mirrors `resolve-tracker.ts`'s local type). */
type ResolveSecretFn = (ref: string, key: 'tracker-token') => string | undefined;

/** The three real provider factories, keyed by provider (Story 8.2–8.4). */
type TrackerFactories = Partial<Record<Exclude<TrackerProvider, 'none'>, TrackerAdapterFactory>>;

/** Detection + token inputs the step already carries on its run input. */
interface TrackerResolutionInput {
  repoUrl?: string;
  repoHost?: 'github' | 'bitbucket';
  jiraBaseUrl?: string;
  trackerOverride?: 'github' | 'jira' | 'bitbucket';
  credentialsRef?: string;
}

/** The subset of develop-story state this resolution reads. */
interface TrackerResolutionState {
  repoUrl?: string;
  repoHost?: 'github' | 'bitbucket';
  credentialsRef?: string;
}

/** The single requestContext capability this needs — a publish-only writer (never setState). */
interface RequestContextWriter {
  set(key: string, value: unknown): void;
}

/**
 * Resolve the per-run TrackerAdapter and publish it to `requestContext` under `'trackerAdapter'`.
 *
 * Non-blocking by construction (FR16): `resolveTracker` cannot throw and already folds a missing
 * token / factory / provider to `noTrackerAdapter` (Story 8.1 / AC7), so this always returns
 * `{ ok: true }`. The `try/catch` is a defensive second guard — even an unexpected throw publishes
 * `noTrackerAdapter` rather than failing the step.
 *
 * NFR8: the resolved adapter (which closes over a live token) is written to `requestContext` ONLY,
 * never to `state`/`setState`.
 */
export function publishTrackerAdapter(args: {
  inputData?: TrackerResolutionInput;
  state?: TrackerResolutionState;
  requestContext: RequestContextWriter;
  resolveSecret: ResolveSecretFn;
  factories?: TrackerFactories;
  logger?: TrackerLogger;
}): { ok: true } {
  const { inputData, state, requestContext, resolveSecret, factories, logger } = args;

  let adapter: TrackerAdapter;
  try {
    adapter = resolveTracker({
      repoUrl: state?.repoUrl ?? inputData?.repoUrl ?? '',
      repoHost: state?.repoHost ?? inputData?.repoHost,
      jiraBaseUrl: inputData?.jiraBaseUrl,
      trackerOverride: inputData?.trackerOverride,
      credentialsRef: inputData?.credentialsRef ?? state?.credentialsRef ?? '',
      resolveSecret,
      factories,
      logger,
    });
  } catch {
    adapter = noTrackerAdapter; // defensive — resolveTracker shouldn't throw (Story 8.1), FR16
  }

  requestContext.set('trackerAdapter', adapter); // ephemeral — NEVER setState (live token, NFR8)
  return { ok: true as const };
}
