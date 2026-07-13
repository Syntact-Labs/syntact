import './agents/openmodel-env'; // MUST be first: routes anthropic/* via OpenModel before agents resolve
import { Mastra } from '@mastra/core/mastra';
import { MastraEditor } from '@mastra/editor';
import { PinoLogger } from '@mastra/loggers';
import {
  MastraPlatformExporter,
  MastraStorageExporter,
  Observability,
} from '@mastra/observability';
import { createCompositeStorage } from './storage-backend';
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
  // Epic 3 (Story 3.2, FR13): structured logs to stdout via pino-pretty (prettyPrint defaults true).
  logger: new PinoLogger({
    name: 'Mastra',
    level: 'info',
  }),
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
  editor: new MastraEditor(),
});
