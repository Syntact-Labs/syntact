// task.122 (roadmap P0-4) — the async job-intake HTTP surface: `POST /runs` (submit → run id, background
// execution) + `GET /runs/:id` (poll status → terminalReason → token usage). This is the unattended trigger
// the staging deployment wires a webhook / cron / queue to, distinct from the SYNCHRONOUS built-in Mastra
// `start-async` (which holds the connection for the whole run) and the single-session CLI (`npm run pipeline`).
//
// Thin by design (coding-standards): the handlers only validate + dispatch; the real logic lives in the
// strip-types-testable `pipeline/job-intake/` helpers (`submitRun`, `extractRunFields`, `mapRunStatus`).
//
// AUTH: these routes deliberately DO NOT set `requiresAuth: false`, so they INHERIT the globally-registered
// task.119 auth provider (`server.auth` in index.ts). When `SYNTACT_API_AUTH_MODE=static-token`, an
// unauthenticated `POST /runs` / `GET /runs/:id` is rejected before the handler runs — a run costs model
// tokens and uses the server's CRED_* credentials, so the intake must fail-closed under auth exactly like
// the rest of `/api/*`. (`GET /metrics` stays open by contrast — that is its documented exception.)
//
// MOUNT PATH: `registerApiRoute('/runs', …)` is relative to the Mastra server mount; the effective external
// path is `/api/runs` and `/api/runs/:id` (the same `/api` prefix the built-in workflow routes use — see
// docs/runbooks/trigger-develop-pipeline.md). Documented there so callers use the real path.

import { registerApiRoute } from '@mastra/core/server';
import { z } from 'zod';
import { developStoryInputSchema } from '../pipelines/develop-story/input-schema.ts';
import { developTaskInputSchema } from '../pipelines/develop-task/input-schema.ts';
import { submitRun, type StartableWorkflow } from '../pipeline/job-intake/submit-run.ts';
import { extractRunFields, mapRunStatus } from '../pipeline/job-intake/run-status.ts';
import { runMetrics } from '../pipeline/agents/run-metrics.ts';

/** The `POST /runs` envelope: which pipeline (`kind`) + its work-item-specific run input. */
const submitBodySchema = z.object({
  kind: z
    .enum(['story', 'task'])
    .describe(
      "Which pipeline to run: 'story' ⇒ developStoryWorkflow, 'task' ⇒ developTaskWorkflow.",
    ),
  input: z
    .record(z.string(), z.unknown())
    .describe(
      'The run input, validated against developStoryInputSchema / developTaskInputSchema by kind.',
    ),
});

/** Registration-key of the workflow for a given kind (the camelCase id, per the trigger runbook). */
const WORKFLOW_ID = { story: 'developStoryWorkflow', task: 'developTaskWorkflow' } as const;

/**
 * `POST /api/runs` — validate `{ kind, input }`, start the matching workflow run in the BACKGROUND, and
 * return `{ runId }` with 202 Accepted immediately (no held connection). Validation failures → 400.
 */
export const submitRunRoute = registerApiRoute('/runs', {
  method: 'POST',
  handler: async (c) => {
    const mastra = c.get('mastra');
    const logger = mastra.getLogger();

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: 'Request body must be valid JSON: { kind, input }.' }, 400);
    }

    const envelope = submitBodySchema.safeParse(rawBody);
    if (!envelope.success) {
      return c.json({ error: 'Invalid submission envelope.', issues: envelope.error.issues }, 400);
    }

    const { kind, input } = envelope.data;
    const inputSchema = kind === 'task' ? developTaskInputSchema : developStoryInputSchema;
    const parsedInput = inputSchema.safeParse(input);
    if (!parsedInput.success) {
      return c.json({ error: `Invalid ${kind} run input.`, issues: parsedInput.error.issues }, 400);
    }

    // `mastra.getWorkflow` returns the concrete (heavily-generic) Workflow; cast to the structural
    // StartableWorkflow the helper drives — the same `as unknown as` bridge scripts/pipeline.ts uses.
    const workflow = mastra.getWorkflow(WORKFLOW_ID[kind]) as unknown as StartableWorkflow;

    const { runId } = await submitRun(workflow, parsedInput.data, {
      onError: (error, id) =>
        logger.error(
          `[task.122] background ${kind} run ${id} rejected before reaching a terminal: ` +
            `${error instanceof Error ? error.message : String(error)}`,
        ),
      // task.125 — in-flight-run gauge: increment on dispatch, decrement when the background run settles.
      // Symmetric ⇒ leak-free; a mid-run crash still fires `onRunEnd` via submitRun's `.finally`.
      onRunStart: () => runMetrics.recordRunStart(),
      onRunEnd: () => runMetrics.recordRunEnd(),
    });

    logger.info(`[task.122] accepted ${kind} run ${runId} (background)`);
    return c.json({ runId, kind, status: 'accepted' }, 202);
  },
});

/** Minimal structural view of the workflows storage domain — just the raw-snapshot read this route needs. */
interface WorkflowsRunStore {
  getWorkflowRunById(args: {
    runId: string;
    workflowName?: string;
  }): Promise<{ snapshot?: unknown } | null>;
}

/**
 * `GET /api/runs/:id` — read the run's persisted state and map it to `{ status, phase, accepted,
 * terminalReason, inconclusive, outcomeLabel, tokenUsage }`.
 *
 * Reads the RAW persisted snapshot from the workflows storage domain — NOT the workflow-level
 * `getWorkflowRunById` projection, which strips the `__state` where the pipeline's `terminalReason` /
 * `tokenUsage` live (that projection would make a `bail()`ed non-acceptance look accepted). The storage
 * lookup is workflow-agnostic (run ids are globally unique), so a single call covers both pipelines. 404
 * when no run matches or storage is unavailable.
 */
export const runStatusRoute = registerApiRoute('/runs/:id', {
  method: 'GET',
  handler: async (c) => {
    const mastra = c.get('mastra');
    const runId = c.req.param('id');

    const store = mastra.getStorage()?.stores?.workflows as unknown as
      | WorkflowsRunStore
      | undefined;
    const run = store ? await store.getWorkflowRunById({ runId }).catch(() => null) : null;

    // The persisted snapshot is a WorkflowRunState (or a JSON string of one). Parse then read
    // context.__state via extractRunFields.
    let snapshot = run?.snapshot ?? null;
    if (typeof snapshot === 'string') {
      try {
        snapshot = JSON.parse(snapshot);
      } catch {
        snapshot = null;
      }
    }
    const rawSnapshot =
      snapshot && typeof snapshot === 'object' ? (snapshot as Record<string, unknown>) : null;

    const fields = extractRunFields(rawSnapshot);
    if (!fields) {
      return c.json({ error: `No run found for id '${runId}'.` }, 404);
    }

    return c.json(mapRunStatus(runId, fields), 200);
  },
});
