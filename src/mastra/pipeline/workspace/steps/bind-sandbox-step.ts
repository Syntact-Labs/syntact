import { randomUUID } from 'node:crypto';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { workItemPipelineStateSchema } from '../../state/work-item-extension';
import { createRunSandbox } from '../sandbox';
import { createRunWorkspace } from '../workspace';
import { repoRoot } from '../../tools/repo-root';

const bindSandboxInputSchema = z.object({
  workingDir: z.string().describe('Provisioned clone root from Phase -1 (Story 6.2).'),
});

const bindSandboxOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), sandboxId: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Phase -1 bind step (Story 6.3). Constructs a per-run sandbox bound to the provisioned
 * `workingDir`, starts it, records `sandboxId` in state, and stashes the live handle on
 * `requestContext` so downstream edit/test tools resolve the same sandbox for the run.
 *
 * Task 2 (F1): additionally constructs and `init()`s a per-run `Workspace` (LocalFilesystem
 * rooted at `workingDir` + the bound sandbox) and stashes it on `requestContext` under
 * `'workspace'`, so the FR6-guarded file-edit tools can write source files in the clone.
 *
 * Deterministic, no agent. On construction/start failure (e.g. a remote provider being
 * unavailable) it catches and returns the clean blocking variant rather than rethrowing —
 * the assembled workflow (Workflow Foundation epic) converts that into a bail()/HALT.
 */
export const bindSandboxStep = createStep({
  id: 'bind-sandbox',
  description: 'Bind a per-run sandbox to the provisioned workingDir and record sandboxId.',
  inputSchema: bindSandboxInputSchema,
  outputSchema: bindSandboxOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ inputData, state, setState, requestContext }) => {
    // Prefer state/input. repoRoot() THROWS when workingDir is unset (it does not return
    // undefined), so call it only inside the try below — otherwise its throw would escape the
    // clean-halt contract instead of returning the { ok: false } blocking variant.
    let workingDir = state?.workingDir ?? inputData?.workingDir;
    try {
      workingDir = workingDir ?? repoRoot(requestContext);
      if (!workingDir) {
        return {
          ok: false as const,
          blockingIssues: ['Missing workingDir — provisioning has not run'],
        };
      }
      const sandbox = createRunSandbox({ workingDir });
      await sandbox.start?.();
      await setState({ ...state, sandboxId: sandbox.id });
      requestContext.set('sandbox', sandbox);
      // Task 2 (F1): bind a per-run Workspace alongside the sandbox so the develop/qa-fix
      // file-edit tools can write source files in the clone. Request-scoped like the sandbox
      // handle (no state field) — reconstructed on resume after re-materialization.
      const workspace = createRunWorkspace({ workingDir, sandbox });
      await workspace.init();
      requestContext.set('workspace', workspace);
      // task.77 — thread the per-run skill trust tier + an unforgeable per-run body-delimiter nonce onto
      // requestContext, right beside the workspace, so resolveRunSkills can fail-closed gate the
      // target-repo skill provider (Control C) and delimit its bodies (Control B). Absent state ⇒
      // 'untrusted' (fail-closed). The nonce is always seeded (unused when repo skills are gated out).
      requestContext.set('skillTrust', state?.skillTrust ?? 'untrusted');
      requestContext.set('skillNonce', randomUUID());
      return { ok: true as const, sandboxId: sandbox.id };
    } catch (err) {
      return { ok: false as const, blockingIssues: [(err as Error).message] };
    }
  },
});
