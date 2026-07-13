import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { storyEditTool } from '../../tools/develop-story/story-edit-tool';
import { readFileTool } from '../tools/file-edit-tools';

/**
 * `reviewTools` — the shared tool surface for BOTH pipelines' review agents (`reviewAgent` for
 * develop-story and `reviewTaskAgent` for develop-task). They run the same `createReviewStep` factory
 * and must stay in lockstep: a tool added to one but not the other silently breaks that pipeline (see
 * f6b55b0, where `readFileTool` reached the story agent only and every task NO-GO'd with "cannot read
 * the full document body"). Importing this single constant makes that drift impossible.
 *
 * - `readFileTool` (read-repo-file): read-only doc access so the agent can verify the full work-item body
 *   (template compliance, completeness, technical accuracy, scope).
 * - The write surface stays restricted to `storyEditTool` (FR5; ADR 0001) — no tracker/commit tools, which
 *   remain deterministic.
 */
export const reviewTools = {
  storyStatusTool,
  artifactVerificationTool,
  storyEditTool,
  readFileTool,
};
