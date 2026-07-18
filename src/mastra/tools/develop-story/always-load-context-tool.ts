import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { resolveAlwaysLoad } from './always-load-context';

export const alwaysLoadContextTool = createTool({
  id: 'resolve-always-load-context',
  description:
    "Resolve the develop agent's always-load context (FR20): read devLoadAlwaysFiles from the per-run clone's skills-config.yaml (or the three docs/architecture/concepts defaults), return the existing files' contents for prepending, and skip+log any missing file. Deterministic, read-only.",
  inputSchema: z.object({
    configFile: z
      .string()
      .default('skills-config.yaml')
      .describe('Config filename RELATIVE to the clone root that carries devLoadAlwaysFiles'),
  }),
  outputSchema: z.object({
    source: z.enum(['config', 'defaults']).describe('Where the file list came from'),
    configFile: z.string().describe('The config path consulted (clone-relative)'),
    files: z
      .array(z.object({ path: z.string(), contents: z.string() }))
      .describe('Existing always-load files, in list order, for prepending to the develop agent'),
    skipped: z
      .array(z.string())
      .describe('Listed paths that did not exist in the clone (logged, non-blocking)'),
  }),
  execute: async ({ configFile }, { requestContext, mastra }) => {
    if (!requestContext) {
      throw new Error(
        'alwaysLoadContextTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const cloneRoot = repoRoot(requestContext);
    const result = resolveAlwaysLoad({ cloneRoot, configFile });
    const logger = mastra?.getLogger?.();
    for (const p of result.skipped) {
      logger?.warn?.(`[always-load-context] skipping missing file: ${p}`); // FR20: logged + non-blocking
    }
    return result;
  },
});
