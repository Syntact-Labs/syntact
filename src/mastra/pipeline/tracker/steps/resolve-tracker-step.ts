import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import type { PipelineInput } from '../../state/input-schema';
import { workItemPipelineStateSchema } from '../../state/work-item-extension';
import { resolveSecret } from '../auth/secret-backend';
import { githubTrackerFactory } from '../github-factory';
import { jiraTrackerFactory } from '../jira-factory';
import { bitbucketTrackerFactory } from '../bitbucket-factory';
import { publishTrackerAdapter } from '../publish-tracker-adapter';

const resolveTrackerOutputSchema = z.object({ ok: z.literal(true) });

/**
 * Resolve the per-run TrackerAdapter ONCE and publish it to `requestContext` (Story 8.5, AC1).
 *
 * Deterministic, no agent. It wires the three real provider factories (Stories 8.2–8.4) into
 * `resolveTracker` so detection resolves to a real adapter, and otherwise falls back to
 * `noTrackerAdapter` (Story 8.1 contract). The publish logic lives in the type-strip-safe
 * `publishTrackerAdapter` helper so it stays unit-testable without `@mastra/core` or a provider SDK.
 *
 * Non-blocking by construction (FR16): always returns `{ ok: true }`. NFR8: the adapter (live token)
 * goes to `requestContext` only — never `setState` — mirroring `gitCredential` / `trackerToken` /
 * `sandbox`. Purely additive: nothing is registered into `src/mastra/index.ts` (AC6).
 */
export const resolveTrackerStep = createStep({
  id: 'resolve-tracker',
  description:
    'Resolve the per-run TrackerAdapter via resolveTracker() (three real factories) and publish it to requestContext (non-blocking, NFR8).',
  // State-driven step (not first in the spine): read the run input via `getInitData()`, not the
  // prior step's piped `inputData`; keep `inputSchema` permissive so the piped value validates.
  inputSchema: z.object({}).passthrough(),
  outputSchema: resolveTrackerOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ getInitData, state, requestContext }) =>
    publishTrackerAdapter({
      inputData: getInitData() as PipelineInput | undefined,
      state,
      requestContext,
      resolveSecret, // real backend (workflow layer), exactly as resolve-credentials-step
      factories: {
        github: githubTrackerFactory,
        jira: jiraTrackerFactory,
        bitbucket: bitbucketTrackerFactory,
      },
      logger: { warn: (m) => console.warn(m) },
    }),
});
