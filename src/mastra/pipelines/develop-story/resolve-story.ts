import path from 'node:path';
import { readStoryStatus } from '../../tools/develop-story/story-status.ts';
import {
  type ResolveFsOps,
  classifyStatusGate,
  FRONTMATTER_RE,
  makeIsCanonicalFile,
  makeUnresolved,
  resolveCommonForm,
  stripTrailingSlash,
} from '../../pipeline/steps/resolve-work-item-common.ts';

/**
 * Pure, `@mastra/core`-free story-ref resolution helper for `resolveStoryStep`.
 *
 * Thin wrapper over the neutral `resolve-work-item-common` scaffold (task.23): it supplies the
 * story-only specifics — the `epic:` frontmatter precondition + parent-epic lookup, the
 * `readStoryStatus`-driven gating, and the `epicId`/`storyId`/`epicBranch` write set — and delegates
 * the (work-item-agnostic) ref-form resolution + status set-membership to the shared module. The glob
 * primitives (`globToRegExp` / `matchGlob`) and `ResolveFsOps` now live in the neutral module; the
 * task side imports them from there too, so the old `develop-task → develop-story` cross-import is gone.
 *
 * Imports only `node:path` + the node-only `story-status` helper + the strip-types-safe neutral module
 * so it loads under the configured test runner (`node --experimental-strip-types --test`). The
 * `createStep` wrapper in `resolve-story-step.ts` (which imports `@mastra/core/workflows`) has no
 * `.spec.ts`; all unit-testable decision logic lives here.
 * [Source: project memory — test-runner-strip-types-constraints; task.23 §3–§4; story.12.2 §AC1–AC6]
 */

export type ResolveStoryResult =
  | {
      ok: true;
      storyFile: string;
      storyDir: string;
      epicId: string;
      storyId: string;
      epicBranch: string;
    }
  | { ok: false; blockingIssues: string[] };

type RefForm = 'abs-path' | 'rel-path' | 'dir' | 'bare' | 'gh-issue' | 'jira-key';

/** Lifecycle vocabulary (canonical/hyphenated). FR2 recognized enum + terminal subset. */
const RECOGNIZED_STATUS = new Set([
  'draft',
  'planned',
  'ready-for-development',
  'in-progress',
  'ready-for-review',
  'accepted',
  'cancelled',
]);
const TERMINAL_STATUS = new Set(['ready-for-review', 'accepted', 'cancelled']);

/**
 * True for a canonical story document file — `story.{epic}.{story}.{name}.md` that is NOT a
 * co-located sub-artifact (qa / gate / bug / implementation / review / plan).
 */
const isCanonicalStoryFile = makeIsCanonicalFile(
  /^story\.\d+\.\d+\./,
  /\.(qa|gate|bug|implementation|review|plan)\./,
);

/** Classify the raw `storyRef` into one of the supported forms. */
export function classifyRef(storyRef: string): RefForm {
  if (/^https?:\/\/.*\/issues\/\d+/.test(storyRef) || /^#?\d+$/.test(storyRef)) return 'gh-issue';
  if (/^[A-Z][A-Z0-9]+-\d+$/.test(storyRef)) return 'jira-key';
  if (storyRef.endsWith('.md')) return path.isAbsolute(storyRef) ? 'abs-path' : 'rel-path';
  const base = path.basename(stripTrailingSlash(storyRef));
  if (storyRef.endsWith('/') || /^story\.\d+\.\d+\./.test(base)) return 'dir';
  return 'bare';
}

/**
 * Derive the epic slug from the `epic.{n}.{name}` path segment, when present.
 * Falls back to `'unknown'` when no epic directory segment is on the path.
 */
function deriveEpicName(storyFileOrRef: string): string {
  const epicPart = storyFileOrRef.split('/').find((p) => /^epic\.\d+\./.test(p));
  return epicPart ? epicPart.replace(/^epic\.\d+\./, '') : 'unknown';
}

const unresolved = makeUnresolved('resolve-story');

/**
 * Resolve `storyRef` into the absolute story file path (inside `workingDir`) plus the epic/story IDs,
 * the containing story directory, and the epic branch name — enforcing the FR2/R3-2/R3-9 HALT guards.
 * Returns a discriminated union mirroring the stage steps' `{ ok }` contract; every failure surfaces
 * one or more `blockingIssues`.
 */
export function resolveStoryRef(
  storyRef: string,
  workingDir: string,
  fsOps: ResolveFsOps,
): ResolveStoryResult {
  if (!storyRef) return unresolved(storyRef, 'empty ref');

  const docsRoot = path.join(workingDir, 'docs');
  const form = classifyRef(storyRef);

  // ── 1. Resolve to a single candidate story file inside the clone (shared scaffold) ────────────
  const outcome = resolveCommonForm(form, storyRef, {
    noun: 'story',
    workingDir,
    docsRoot,
    isCanonical: isCanonicalStoryFile,
    fsOps,
    unresolved,
  });
  if (!outcome.ok) return outcome;
  const resolvedAbs = outcome.resolvedAbs;

  // ── derive identifiers from the resolved filename ─────────────────────────────────────────────
  const base = path.basename(resolvedAbs);
  const idMatch = /^story\.(\d+)\.(\d+)\./.exec(base);
  if (!idMatch) return unresolved(storyRef, `cannot parse epic/story IDs from '${base}'`);
  const epicId = idMatch[1];
  const storyId = idMatch[2];
  const storyDir = path.dirname(resolvedAbs);

  // ── 2. `epic:` frontmatter precondition (R3-9) — ordered BEFORE the epic-file lookup (AC4) ─────
  let content: string;
  try {
    content = fsOps.readFile(resolvedAbs);
  } catch {
    return unresolved(storyRef, 'story file became unreadable');
  }
  const fm = FRONTMATTER_RE.exec(content);
  const hasEpicField = !!fm && /^epic:\s*\S+/m.test(fm[1]);
  if (!hasEpicField) {
    return {
      ok: false,
      blockingIssues: [
        `resolve-story: story ${resolvedAbs} is missing the required 'epic:' frontmatter field (R3-9) — halting before side-effects`,
      ],
    };
  }

  const epicBranch = `feature/epic.${epicId}.${deriveEpicName(resolvedAbs)}`;

  // ── 3. Parent epic file located? (AC2) — grandparent of the story dir holds `epic.{epicId}.*.md` ──
  const epicDir = path.dirname(path.dirname(storyDir));
  const epicFiles = fsOps
    .glob(`epic.${epicId}.*.md`, epicDir)
    .filter((p) => !/\.(review|gate|implementation)\./.test(path.basename(p)));
  if (epicFiles.length === 0) {
    return {
      ok: false,
      blockingIssues: [
        `resolve-story: parent epic file not found for epic ${epicId} in ${epicDir} (AC2)`,
      ],
    };
  }

  // ── 4. Status gating (AC3, AC4, AC5) — gate on canonicalStatus, never the raw string ───────────
  const { canonicalStatus } = readStoryStatus({
    storyFileAbs: resolvedAbs,
    readFile: fsOps.readFile,
  });
  const status = canonicalStatus ?? 'draft'; // absent status ⇒ treat as draft (proceeds)
  const gate = classifyStatusGate(status, RECOGNIZED_STATUS, TERMINAL_STATUS);
  if (gate === 'terminal') {
    return {
      ok: false,
      blockingIssues: [
        `resolve-story: story at terminal status '${status}' — halting before any branch/tracker side-effect (FR2)`,
      ],
    };
  }
  if (gate === 'unexpected') {
    return {
      ok: false,
      blockingIssues: [
        `resolve-story: unexpected status '${status}' not in the recognized lifecycle enum (R3-2)`,
      ],
    };
  }
  // draft / planned / ready-for-development / in-progress → proceed (AC5: planned routed like draft)

  return { ok: true, storyFile: resolvedAbs, storyDir, epicId, storyId, epicBranch };
}

/**
 * Derive the story branch name from the resolved story file path. Mirrors the story
 * directory/file pattern `story.{epic}.{story}.{name}` → `feature/story.{epic}.{story}.{name}`.
 * Returns null when the basename does not match the expected pattern.
 *
 * NOTE: this helper is intentionally story-SPECIFIC, not work-item-generic — it returns null for a
 * task doc (`task.{id}.*`). The generic branch derivation for any work item lives in the descriptor's
 * `BranchStrategy.workItemBranch` (work-item-descriptor.ts); a task run never reaches this function.
 */
export function deriveStoryBranch(resolvedStoryFile: string): string | null {
  const base = path.basename(resolvedStoryFile).replace(/\.md$/, '');
  const m = /^story\.(\d+)\.(\d+)\.(.+)$/.exec(base);
  if (!m) return null;
  return `feature/story.${m[1]}.${m[2]}.${m[3]}`;
}
