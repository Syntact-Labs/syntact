import os from 'node:os';
import path from 'node:path';
import type { RequestContext } from '@mastra/core/request-context';

const WORKING_DIR_KEY = 'workingDir';

/** Resolve the configurable workspace root (per-run dirs live under it). */
export function workspaceRoot(): string {
  return process.env.SYNTACT_WORKSPACE_ROOT ?? path.join(os.tmpdir(), 'syntact-workspaces');
}

/** Deterministic per-run working dir. Distinct runIds ⇒ distinct dirs (FR22). */
export function workingDirFor(runId: string, root: string = workspaceRoot()): string {
  if (!runId) throw new Error('workingDirFor: runId is required');
  return path.join(root, runId);
}

/**
 * The single FR21 re-rooting seam: every repository-path read resolves through here,
 * never process.cwd(). Throws if provisioning (Story 6.2) has not run yet.
 */
export function repoRoot(requestContext: RequestContext): string {
  const dir = requestContext.get(WORKING_DIR_KEY) as string | undefined;
  if (!dir) {
    throw new Error(
      'repoRoot: workingDir not set on requestContext — Phase -1 provisioning has not run',
    );
  }
  return dir;
}

export { WORKING_DIR_KEY };
