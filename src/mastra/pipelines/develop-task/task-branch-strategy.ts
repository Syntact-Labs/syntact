import type { BranchStrategy } from '../../pipeline/descriptor/work-item-descriptor.ts';
import { deriveTaskBranch } from './resolve-task.ts';

/**
 * The task branch policy (Story 15.2, escalation E2 → direction (b)). `hasParentBranch: false` selects
 * the no-epic path in the generalized `create-branch-step` / `create-pr-step`: the task branch is cut
 * directly from `baseBranch` (default `develop`) via `ensureStandaloneBranch`, and the PR targets the
 * base branch (not an epic branch). `storyDescriptor` omits `hasParentBranch` ⇒ the story path stays
 * byte-equivalent. Story 15.4 assembles this onto the task descriptor.
 * [Source: story.15.2 §AC2; story.15.2.plan §Task 4]
 */
export const taskBranchStrategy: BranchStrategy = {
  workItemBranch: deriveTaskBranch,
  hasParentBranch: false,
};
