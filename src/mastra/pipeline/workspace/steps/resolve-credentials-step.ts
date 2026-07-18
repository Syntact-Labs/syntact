import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import type { PipelineInput } from '../../state/input-schema';
import { workItemPipelineStateSchema } from '../../state/work-item-extension';
import { resolveSecret } from '../../tracker/auth/secret-backend';
import { resolveGitAuth } from '../../tracker/auth/git-auth';
import { resolveTrackerToken } from '../../tracker/creds';

const resolveCredentialsOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Phase -1 credential seam (Story 6.4). Resolves `credentialsRef` into a scoped git credential
 * (blocking) and a tracker token (non-blocking, FR16) via the env-namespace secret backend.
 *
 * NFR8 discipline:
 *  - ONLY the opaque `credentialsRef` is written to `state` (and therefore to the snapshot).
 *  - The resolved git credential + tracker token go to `requestContext` (ephemeral, never
 *    snapshotted) — mirrors Story 6.3's `requestContext.set('sandbox', …)`.
 *  - Nothing here logs the resolved secret.
 *
 * Deterministic, no agent. A missing GIT credential is a clean blocking outcome
 * (`{ ok: false }`); a missing TRACKER token degrades to log-and-continue. The assembled
 * workflow (Workflow Foundation epic) converts the blocking variant into a bail()/HALT.
 */
export const resolveCredentialsStep = createStep({
  id: 'resolve-credentials',
  description:
    'Resolve git + tracker credentials from credentialsRef; persist only the reference (NFR8).',
  // State-driven step (not first in the spine): read the run input via `getInitData()`, not the
  // prior step's piped `inputData`; keep `inputSchema` permissive so the piped value validates.
  inputSchema: z.object({}).passthrough(),
  outputSchema: resolveCredentialsOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ getInitData, state, setState, requestContext }) => {
    const init = getInitData() as PipelineInput | undefined;
    const credentialsRef = init?.credentialsRef ?? state?.credentialsRef;
    if (!credentialsRef) {
      return { ok: false as const, blockingIssues: ['Missing credentialsRef in run input'] };
    }
    const repoHost = init?.repoHost ?? state?.repoHost ?? 'github';

    // GIT credential is BLOCKING: any throw from resolveGitAuth → clean blocking outcome.
    // Catch broadly (not `instanceof SecretResolutionError`) — git-auth.ts is kept
    // relative-import-free for node:test, so its error class is not shared with this module.
    // Its message is secret-free by contract.
    let cred: ReturnType<typeof resolveGitAuth>;
    try {
      cred = resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, blockingIssues: [message] };
    }

    // TRACKER token is NON-BLOCKING (FR16): resolveTrackerToken never throws; null ⇒ skip.
    const trackerToken = resolveTrackerToken({ credentialsRef, resolveSecret });

    await setState({ ...state, credentialsRef }); // REFERENCE ONLY — never the secret
    requestContext.set('gitCredential', cred); // resolved secret → ephemeral, not snapshotted
    if (trackerToken) requestContext.set('trackerToken', trackerToken);

    return { ok: true as const };
  },
});
