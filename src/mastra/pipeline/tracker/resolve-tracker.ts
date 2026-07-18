// resolveTracker() — the IO-free selector + factory dispatcher for the tracker seam (Epic 8,
// Story 8.1). Picks a provider from the per-run input (repoUrl host + jiraBaseUrl + trackerOverride,
// FR15 / CR4 — NEVER the local git remote), resolves the tracker token via the injected creds seam,
// and returns either the wired provider adapter (8.2–8.4) or the log-only `noTrackerAdapter`.
//
// Same-dir sibling imports only: `./creds` (import-free value module) and `./tracker-adapter`
// (type-only) both type-strip under `node --experimental-strip-types`. `resolveSecret` is INJECTED
// (passed straight through to resolveTrackerToken) — never import `secret-backend` here. Host
// detection is inlined (not a cross-import of workflows/develop-story/repo-url.ts) so `tracker/`
// stays decoupled from `workflows/`.

// `.ts` extension required: this value import is resolved at runtime by the node:test
// `--experimental-strip-types` loader (the extension-less form works only for the bundler-loaded
// `-tool.ts` wrappers, which node:test never loads). tsc accepts it via allowImportingTsExtensions.
import { resolveTrackerToken } from './creds.ts';
import type {
  TrackerAdapter,
  TrackerAdapterFactory,
  TrackerLogger,
  TrackerProvider,
} from './tracker-adapter';

type ResolveTrackerSecretFn = (ref: string, key: 'tracker-token') => string | undefined;

/**
 * Derive the git host from the passed `repoUrl` only (IO-free, never the local git remote).
 * Never throws — an unparseable URL or unmapped host folds to `undefined`. `repoHost` overrides the
 * URL for self-hosted hosts the string cannot disambiguate.
 *
 * keep host rules in sync with workflows/develop-story/repo-url.ts:60-69
 */
function hostFromRepoUrl(
  repoUrl: string,
  repoHost?: 'github' | 'bitbucket',
): 'github' | 'bitbucket' | undefined {
  let host: string | undefined;
  try {
    host = new URL(repoUrl).host;
  } catch {
    host = undefined;
  }
  if (host === 'github.com') return 'github';
  if (host === 'bitbucket.org') return 'bitbucket';
  if (host?.includes('github')) return 'github';
  if (host?.includes('bitbucket')) return 'bitbucket';
  if (repoHost) return repoHost; // self-hosted disambiguation when the URL string can't decide
  return undefined;
}

/**
 * Choose the tracker provider for a run. IO-free; reads only the passed input fields. Precedence
 * (first match wins): trackerOverride (explicit operator choice, CR4) → jiraBaseUrl presence
 * (FR15) → host parsed inline from repoUrl/repoHost → `'none'` (unparseable / unmapped → log-only).
 */
export function detectProvider(args: {
  repoUrl: string;
  repoHost?: 'github' | 'bitbucket';
  jiraBaseUrl?: string;
  trackerOverride?: 'github' | 'jira' | 'bitbucket';
}): TrackerProvider {
  if (args.trackerOverride) return args.trackerOverride; // (1) explicit wins — CR4
  if (args.jiraBaseUrl) return 'jira'; // (2) jiraBaseUrl presence selects Jira — FR15
  const host = hostFromRepoUrl(args.repoUrl, args.repoHost); // (3) IO-free host check
  return host ?? 'none'; // (4) unparseable / unmapped → log-only
}

const NO_OP_LOGGER: TrackerLogger = {};

/**
 * Build the log-only no-tracker adapter (`provider: 'none'`). Every method logs at debug and
 * resolves — a trivially-idempotent no-op that satisfies the full TrackerAdapter contract (IV2).
 * `openPR` returns an empty `PullRequestRef` (`url: ''`), which callers treat as "no PR opened".
 */
export function makeNoTrackerAdapter(logger: TrackerLogger = NO_OP_LOGGER): TrackerAdapter {
  const log = (m: string) => logger.debug?.(`[tracker:none] ${m}`);
  return {
    provider: 'none',
    async signalStart() {
      log('signalStart no-op');
    },
    async transitionStatus() {
      log('transitionStatus no-op');
    },
    async setPriority() {
      log('setPriority no-op');
    },
    async openPR() {
      log('openPR no-op');
      return { url: '' };
    },
    async postPRComment() {
      log('postPRComment no-op');
    },
    async postIssueComment() {
      log('postIssueComment no-op');
    },
    async closeIssue() {
      log('closeIssue no-op');
    },
    async moveBoard() {
      log('moveBoard no-op');
    },
  };
}

/** Stable log-only adapter for callers that don't need a custom logger. */
export const noTrackerAdapter: TrackerAdapter = makeNoTrackerAdapter();

/**
 * Resolve a usable TrackerAdapter for a run. Detects the provider, resolves the tracker token via
 * the injected creds seam (null when absent — FR16), looks up the provider factory, and returns
 * that adapter — falling back to `noTrackerAdapter` when the provider is `'none'`, the token is
 * `null`, or no factory is registered for the detected provider (8.2–8.4 not yet wired). Always
 * returns an adapter (AC7); never throws on a missing token.
 */
export function resolveTracker(args: {
  repoUrl: string;
  repoHost?: 'github' | 'bitbucket';
  jiraBaseUrl?: string;
  trackerOverride?: 'github' | 'jira' | 'bitbucket';
  credentialsRef: string;
  resolveSecret: ResolveTrackerSecretFn;
  factories?: Partial<Record<Exclude<TrackerProvider, 'none'>, TrackerAdapterFactory>>;
  logger?: TrackerLogger;
}): TrackerAdapter {
  const provider = detectProvider(args);
  const token = resolveTrackerToken({
    credentialsRef: args.credentialsRef,
    resolveSecret: args.resolveSecret,
  });
  const factory = provider !== 'none' ? args.factories?.[provider] : undefined;

  if (provider === 'none' || token === null || !factory) {
    return makeNoTrackerAdapter(args.logger); // AC7 — always returns an adapter
  }

  // Extract owner/repo from the URL path (e.g. https://github.com/owner/repo.git → owner, repo).
  // Never throws — an unparseable URL or a path with fewer than two segments leaves both undefined,
  // which the factory defaults to '' (GitHub API then returns 404, caught by nonBlocking).
  const [repoOwner, repoName] = (() => {
    try {
      const parts = new URL(args.repoUrl).pathname
        .replace(/^\//, '')
        .replace(/\.git$/, '')
        .split('/');
      return parts.length >= 2 ? [parts[0], parts[1]] : [undefined, undefined];
    } catch {
      return [undefined, undefined];
    }
  })();

  return factory({
    token,
    repoOwner,
    repoName,
    jiraBaseUrl: args.jiraBaseUrl,
    logger: args.logger,
  });
}
