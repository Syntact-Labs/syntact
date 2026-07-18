import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import type { RequestContext } from '@mastra/core/request-context';
import type { Workspace, WorkspaceFilesystem } from '@mastra/core/workspace';
import type { WriteLogStore } from './file-edit-tracking.ts';
import { writeRepoFile, readRepoFile, editRepoFile } from './file-edit-ops.ts';

/**
 * Task 2 (F1) — FR6-guarded workspace file-edit tools for `developAgent` / `qaFixAgent`.
 *
 * These give the implementing agents a real, sandbox-confined way to create and edit SOURCE
 * files in the per-run clone (fixing finding F1: `developAgent` previously had no write tool).
 * Each tool resolves the per-run `Workspace` off `requestContext` (stashed by `bind-sandbox-step`,
 * mirroring the sandbox handle), then delegates to the type-strip-safe ops in `file-edit-ops.ts`
 * which apply the FR6 path guard, go through the workspace `LocalFilesystem` (NEVER host
 * `node:child_process` — NFR9), and record every write so `filesModified` is reconciled
 * deterministically (ADR 0001).
 *
 * Containment: the per-run filesystem is `LocalFilesystem({ contained: true })`, which natively
 * blocks path-traversal / symlink escape; the FR6 guard additionally denies the story/task
 * document surface (owned by `devRecordTool` / `storyEditTool`).
 * [Source: task.2.workspace-file-edit-tools.md; src/mastra/pipeline/tools/run-command-tool.ts]
 */

/**
 * Resolve the per-run workspace filesystem off `requestContext`. Mirrors `run-command-tool`'s
 * sandbox-resolution guard: throws clearly when the workspace is absent (FR21/NFR9).
 */
async function resolveRunFilesystem(
  requestContext: RequestContext | undefined,
): Promise<WorkspaceFilesystem> {
  if (!requestContext) {
    throw new Error(
      'file-edit tools: requestContext missing — cannot resolve the per-run workspace (FR21/NFR9)',
    );
  }
  const workspace = requestContext.get('workspace') as Workspace | undefined;
  if (!workspace) {
    throw new Error(
      'file-edit tools: workspace not found in requestContext — bind-sandbox-step has not run',
    );
  }
  const fs = await workspace.resolveFilesystem({ requestContext });
  if (!fs) {
    throw new Error('file-edit tools: workspace has no filesystem provider');
  }
  return fs;
}

export const writeFileTool = createTool({
  id: 'write-repo-file',
  description:
    'Create or overwrite a SOURCE file in the per-run clone (FR6-guarded; NFR9 — workspace filesystem, never host child_process). The story/task document is NOT writable here — use devRecordTool/storyEditTool for that.',
  inputSchema: z.object({
    path: z.string().describe('Clone-relative path to the source file'),
    content: z.string().describe('Full file content (creates the file or overwrites it)'),
  }),
  outputSchema: z.object({
    path: z.string().describe('Echo of the written clone-relative path'),
    bytes: z.number().int().describe('Number of UTF-8 bytes written'),
  }),
  execute: async ({ path: rel, content }, { requestContext }) => {
    const fs = await resolveRunFilesystem(requestContext);
    return writeRepoFile(fs, requestContext as unknown as WriteLogStore, rel, content);
  },
});

export const readFileTool = createTool({
  id: 'read-repo-file',
  description:
    'Read a UTF-8 file from the per-run clone (NFR9 — workspace filesystem, never host process). Use before editFileTool for surgical edits.',
  inputSchema: z.object({
    path: z.string().describe('Clone-relative path'),
  }),
  outputSchema: z.object({
    path: z.string(),
    content: z.string().describe('File content ("" when the file does not exist)'),
    exists: z.boolean(),
  }),
  execute: async ({ path: rel }, { requestContext }) => {
    const fs = await resolveRunFilesystem(requestContext);
    return readRepoFile(fs, rel);
  },
});

export const editFileTool = createTool({
  id: 'edit-repo-file',
  description:
    'Apply a targeted old→new replacement to a SOURCE file in the per-run clone (FR6-guarded; NFR9). Reads current content, replaces the first (or every) exact occurrence of oldText, writes back. The story/task document is NOT editable here.',
  inputSchema: z.object({
    path: z.string().describe('Clone-relative path to the source file'),
    oldText: z.string().describe('Exact substring to replace (must occur in the file)'),
    newText: z.string().describe('Replacement text'),
    replaceAll: z
      .boolean()
      .default(false)
      .describe('Replace every occurrence instead of only the first'),
  }),
  outputSchema: z.object({
    path: z.string(),
    replacements: z.number().int().describe('How many occurrences were replaced'),
  }),
  execute: async ({ path: rel, oldText, newText, replaceAll }, { requestContext }) => {
    const fs = await resolveRunFilesystem(requestContext);
    return editRepoFile(
      fs,
      requestContext as unknown as WriteLogStore,
      rel,
      oldText,
      newText,
      replaceAll,
    );
  },
});
