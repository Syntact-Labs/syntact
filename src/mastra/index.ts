import './agents/openmodel-env'; // MUST be first: routes anthropic/* via OpenModel before agents resolve
import { Mastra } from '@mastra/core/mastra';
import { SimpleAuth } from '@mastra/core/server';
import { MastraEditor } from '@mastra/editor';
import { PinoLogger } from '@mastra/loggers';
import type { LogLevel } from '@mastra/core/logger';
import {
  MastraPlatformExporter,
  MastraStorageExporter,
  Observability,
} from '@mastra/observability';
import { createCompositeStorage } from './storage-backend';
import { resolveLoggerOptions } from './logging';
import { commitAgent } from './agents/develop-story/commit-agent';
import { developAgent } from './agents/develop-story/develop-agent';
import { finaliseAgent } from './agents/develop-story/finalise-agent';
import { prBodySummariserAgent } from './agents/shared/pr-body-summariser-agent';
import { qaFixAgent } from './agents/develop-story/qa-fix-agent';
import { qaStoryAgent } from './agents/develop-story/qa-story-agent';
import { resumeDetectorAgent } from './agents/shared/resume-detector-agent';
import { reviewAgent } from './agents/develop-story/review-agent';
import { surfaceMapAgent } from './agents/shared/surface-map-agent';
import { testTriageAgent } from './agents/shared/test-triage-agent';
import { traceabilityMapperAgent } from './agents/shared/traceability-mapper-agent';
import { qaCodeReviewAgent } from './agents/shared/qa-code-review-agent';
import { trackerPollAgent } from './agents/shared/tracker-poll-agent';
import { weatherAgent } from './agents/weather-agent';
import { loopAuditAgent } from './agents/shared/loop-audit-agent';
import { developStoryWorkflow } from './pipelines/develop-story/develop-story-workflow';
import { developTaskWorkflow } from './pipelines/develop-task/develop-task-workflow';
import { metricsRoute } from './server/metrics-route';
import { submitRunRoute, runStatusRoute } from './server/runs-route';
import { httpMetricsMiddleware } from './server/http-metrics-middleware';
import { resolveApiAuth } from './server/auth-backend';
import { answerRelevancyScorer } from './scorers/answer-relevancy-scorer';
import { gateConsistencyScorer } from './scorers/gate-consistency-scorer';
import { reviewCompletenessScorer } from './scorers/review-completeness-scorer';
import { weatherScorer } from './scorers/weather-scorer';

// Single composition root. Later epics extend this constructor argument
// additively (storage, logger, observability, scorers, editor) without
// mutating the `agents` entry.
//
// Reference template artifacts (Mastra starter): `weatherAgent` / `weatherScorer` are gated behind
// `ENABLE_REFERENCE_AGENTS` (off by default) so the default Studio surface ships only the real
// pipeline agents. Set `ENABLE_REFERENCE_AGENTS=1` to expose the weather smoke test (see README).
// `answerRelevancyScorer` (task.1) stays always-registered. Registration remains additive — the
// spread never alters or removes a pipeline registration.
const referenceAgents: Record<string, typeof weatherAgent> = process.env.ENABLE_REFERENCE_AGENTS
  ? { weatherAgent }
  : {};
const referenceScorers: Record<string, typeof weatherScorer> = process.env.ENABLE_REFERENCE_AGENTS
  ? { weatherScorer }
  : {};

// task.119 (Production-Roadmap P0-1) — API authentication seam for the :4111 /api/* trigger surface.
// Resolved via the `./server/auth-backend` seam (SYNTACT_API_AUTH_MODE, `none` default), mirroring the
// storage/sandbox provider seams. `none` (default) is inert — the surface stays open and a boot WARNING
// is emitted below; `static-token` registers a `SimpleAuth` provider (EE-license-exempt) as `server.auth`,
// fail-closing `/api/*`. The `/metrics` route keeps its explicit `requiresAuth: false`, so it stays open
// against a globally-registered provider. See docs/deployment/deployment-contract.md.
const apiAuth = resolveApiAuth();
const serverAuth =
  apiAuth.mode === 'static-token'
    ? {
        auth: new SimpleAuth<{ id: string }>({
          // Null-prototype map: SimpleAuth.authenticateToken does a bare `tokens[requestToken]` lookup,
          // so a plain object literal would let inherited keys (`__proto__`, `toString`, …) resolve to a
          // truthy value. `Object.create(null)` removes the prototype chain — defence-in-depth so only the
          // configured secret can ever match.
          tokens: Object.assign(Object.create(null) as Record<string, { id: string }>, {
            [apiAuth.token]: { id: 'api-caller' },
          }),
          // Explicit accepted-credential headers (framework default is the same pair). `Authorization:
          // Bearer <token>` is the CLI/harness path; `X-Playground-Access` keeps the in-scope Studio
          // playground usable with the same token. Both are documented in deployment-contract.md §3a.
          headers: ['Authorization', 'X-Playground-Access'],
        }),
      }
    : {};

export const mastra = new Mastra({
  agents: {
    ...referenceAgents,
    reviewAgent,
    developAgent,
    qaStoryAgent,
    qaFixAgent,
    finaliseAgent,
    commitAgent,
    // Story 9.7 — analysis agents (structured output, pure reasoning nodes, no tools)
    surfaceMapAgent,
    loopAuditAgent,
    testTriageAgent,
    traceabilityMapperAgent,
    qaCodeReviewAgent,
    trackerPollAgent,
    resumeDetectorAgent,
    prBodySummariserAgent,
  },
  // Story 10.1 — the develop-story linear `.then()` spine, registered additively (IV2).
  // Story 15.4 — develop-task pipeline registered additively alongside it (NFR5); the
  // `developStoryWorkflow` id/handle is untouched.
  workflows: { developStoryWorkflow, developTaskWorkflow },
  // Task 9 — gateConsistencyScorer + reviewCompletenessScorer registered additively (heuristic
  // observers attached to qaStoryAgent / reviewAgent for live sampling). Spread order is irrelevant;
  // no existing entry is mutated or removed.
  scorers: {
    ...referenceScorers,
    answerRelevancyScorer,
    gateConsistencyScorer,
    reviewCompletenessScorer,
  },
  // Composite store: LibSQL handles memory/workflows/scores/agents (the `default`);
  // DuckDB handles the `observability` domain (Epic 2, FR12).
  //
  // task.104 (Production-Roadmap A5): the backend is now selected through the additive
  // `createCompositeStorage` seam (SYNTACT_STORAGE_BACKEND, `local` default) in
  // `./storage-backend.ts`, mirroring the sandbox provider seam. The `local` default builds
  // the identical LibSQL + DuckDB store this composition root has always used, so an
  // unconfigured runtime is byte-for-byte unchanged; a deployer points at a durable backend
  // via config without editing this root. See docs/deployment/storage-state-contract.md.
  storage: createCompositeStorage(),
  // Epic 3 (Story 3.2, FR13): structured logs to stdout. task.124 (roadmap P1-6/P1-7): format is now
  // config-driven via `resolveLoggerOptions` (LOG_FORMAT / NODE_ENV / LOG_LEVEL) — pretty in dev,
  // newline-delimited JSON in prod for log aggregation. An unconfigured runtime resolves to
  // `{ prettyPrint: true, level: 'info' }`, byte-for-byte the historical construction. See
  // docs/runbooks/troubleshoot-run-by-runid.md + docs/deployment/observability-metrics-contract.md §6a.
  logger: (() => {
    const { prettyPrint, level } = resolveLoggerOptions();
    // `resolveLogLevel` already validates `level` against the accepted set (typo → `info`), so it is a
    // safe Pino level; the cast only bridges the local `LogLevelName` string-union to Mastra's nominal
    // `LogLevel` enum (identical values, zero runtime effect).
    return new PinoLogger({ name: 'Mastra', prettyPrint, level: level as LogLevel });
  })(),
  // Epic 3 (FR13): spans flow to MastraStorageExporter → composite store's `observability`
  // domain (the DuckDB store above). MastraPlatformExporter ships traces to Mastra Cloud
  // only when MASTRA_PLATFORM_ACCESS_TOKEN is set; absent → local-only, no error.
  // Observability auto-applies SensitiveDataFilter (sensitiveDataFilter defaults to true).
  observability: new Observability({
    configs: {
      default: {
        serviceName: 'syntact',
        exporters: [
          new MastraStorageExporter(),
          ...(process.env.MASTRA_PLATFORM_ACCESS_TOKEN ? [new MastraPlatformExporter()] : []),
        ],
      },
    },
  }),
  // task.117 (roadmap A10) — GET /metrics serving the §2 observability-metrics contract as Prometheus text.
  // task.122 (roadmap P0-4) — POST /runs + GET /runs/:id: the async job-intake trigger (submit → run id →
  // poll). Registered additively alongside metricsRoute; unlike /metrics they OMIT `requiresAuth: false`, so
  // they inherit the task.119 auth provider (fail-closed under static-token). See
  // docs/runbooks/trigger-develop-pipeline.md + docs/deployment/deployment-contract.md.
  // Additive: `apiRoutes` is always supplied; `server.auth` is spread in only when task.119's auth seam
  // resolves to a non-`none` mode (see `serverAuth` above). Every other server default (agents API, Studio)
  // is untouched. See docs/deployment/observability-metrics-contract.md §6.
  // task.125 (roadmap P1-8) — `httpMetricsMiddleware` times every served request into the HTTP
  // request/latency metrics (error-rate = the status=~"5.." share). It only READS the settled context and
  // records; it never short-circuits `next()`, so no route behaviour changes.
  server: {
    apiRoutes: [metricsRoute, submitRunRoute, runStatusRoute],
    middleware: [httpMetricsMiddleware],
    ...serverAuth,
  },
  editor: new MastraEditor(),
});

// task.119 — boot-time visibility of the open trigger surface when auth is disabled (default `none`).
// Fail-loud so a mis-provisioned staging deploy is obvious in logs, not silently open.
if (apiAuth.mode === 'none') {
  mastra
    .getLogger()
    .warn(
      '[task.119] API auth is DISABLED (SYNTACT_API_AUTH_MODE=none): the Mastra trigger surface ' +
        '(:4111 /api/*) is UNAUTHENTICATED — any reachable client can start pipeline runs that spend ' +
        'model tokens and use the server CRED_* credentials. Set SYNTACT_API_AUTH_MODE=static-token and ' +
        'SYNTACT_API_AUTH_TOKEN to protect it. GET /metrics stays open by design.',
    );
}
