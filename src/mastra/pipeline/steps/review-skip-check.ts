// NOTE: `.ts` extensions are REQUIRED here (not the usual extensionless style): this pure helper is
// loaded at runtime by `review-skip-check.spec.ts` under `node --experimental-strip-types`, whose
// native ESM resolver does not add extensions. Sibling helpers (story-status/artifacts) only import
// `node:*`, so this is the first runtime-loaded helper with relative imports. tsc accepts the
// extensions (allowImportingTsExtensions; the spec files use the same form). [story.10.2 §Testing]
import { readStoryStatus, type FileReader } from '../../tools/develop-story/story-status.ts';
import { verifyArtifacts, type DirReader } from '../../tools/develop-story/artifacts.ts';

/**
 * Pure helper for the Story 10.2 review-skip branch — NO `@mastra/core` import, so it loads under the
 * `node --experimental-strip-types` spec runner (see story.10.2 §Testing Requirements).
 *
 * Implements the FR5 two-factor skip matrix: a story skips the review agent iff its status is already
 * promoted (`ready-for-development` | `in-progress`) AND a review report already exists on disk.
 * Status canonicalization is NOT done here — it lives in `readStoryStatus` (`canonicalStatus`), so a
 * Title-Case `Ready for Development` still matches (review.1 Q1/C2). The short-circuit on
 * `!isAlreadyPromoted` avoids the directory scan for Draft/Planned stories.
 * [Source: story.10.2 Task 2b; prd FR5/FR2; src/mastra/tools/develop-story/{story-status,artifacts}.ts]
 */
export interface ReviewSkipCheckOpts {
  storyFileAbs: string;
  storyDirAbs: string;
  epicId: string;
  storyId: string;
  readFile?: FileReader;
  readDir?: DirReader;
}

export function computeReviewSkip(opts: ReviewSkipCheckOpts): boolean {
  const { storyFileAbs, storyDirAbs, epicId, storyId, readFile, readDir } = opts;

  const { canonicalStatus } = readStoryStatus({ storyFileAbs, readFile });
  const isAlreadyPromoted =
    canonicalStatus === 'ready-for-development' || canonicalStatus === 'in-progress';
  if (!isAlreadyPromoted) return false;

  const report = verifyArtifacts({ storyDirAbs, epic: epicId, story: storyId, readDir });
  return report.review.exists;
}
