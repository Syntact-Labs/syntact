import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Workspace, LocalFilesystem } from '@mastra/core/workspace';
import { adaptWorkspaceSkills } from './skill-adapter.ts';
import type { SkillProvider } from './skill-ops.ts';

/**
 * Task 29 — the syntact host-rooted **baseline** skill provider.
 *
 * A curated baseline skill set (`src/mastra/skills/`) is layered BENEATH the per-run target-repo
 * provider (`resolveRunSkills` returns `[repo, baseline]`), so develop/qa-fix agents always have a default
 * set of develop-relevant skills even when a target repo ships none — while a repo's own skill of the
 * same name always wins (first-match precedence in `skill-ops.ts`).
 *
 * Why a separate host-side provider rather than a second `skills:` path on the per-run workspace: that
 * workspace is a `LocalFilesystem({ contained: true })` rooted at the clone, which (a) blocks any path
 * outside `workingDir` and (b) would let `git add -A` sweep the baseline into the target repo's PR. This
 * provider reads syntact's OWN source from the host, never `workingDir`, so the baseline never lands in a
 * target PR and works identically under the `local` and `remote-stub` sandbox providers (skill READS do
 * not go through the sandbox). Built once per process (the content is static host data) and `init()`-ed
 * lazily on first use. [Source: task.29.workspace-skill-baseline.md]
 */

/** Module-relative offsets to try, in precedence order, when no explicit override is set. */
const CANDIDATE_OFFSETS = [
  // Source layout (`mastra dev` cwd is src/mastra/public/, the harness runs source via tsx, and
  // type-strip tests run source): pipeline/tools/ → ../../skills → src/mastra/skills.
  '../../skills',
  // Built-bundle layouts: the `postbuild` copy step (scripts/copy-baseline-skills.ts) ships
  // src/mastra/skills/ into `.mastra/output/skills/`. Depending on where this module is bundled
  // (output root vs an output subdir), the copied dir sits at `./skills` or `../skills`.
  './skills',
  '../skills',
];

/**
 * Resolve the absolute baseline directory, cwd- and bundle-independently.
 *
 * Precedence:
 *   1. `SYNTACT_SKILL_BASELINE_DIR` env override (when set & non-empty) — operator escape hatch / rollback
 *      knob. It wins outright: a custom baseline path enables it; a missing or empty path **disables** the
 *      baseline (the `existsSync` guard in `getBaselineSkillProvider` then yields the empty provider). This
 *      is the documented off-switch — no code change needed to revert to Task 28 repo-only behaviour.
 *   2. the first existing module-relative candidate offset (source layout, then built-bundle layouts).
 *   3. the source-layout path as a last resort — may not exist in a deployment that did not ship the
 *      baseline, in which case the provider degrades to an empty list (repo-only, == Task 28 behaviour).
 *
 * Never cwd-relative: `import.meta.url` anchors resolution to THIS module's on-disk location.
 */
export function resolveBaselineDir(): string {
  const override = process.env.SYNTACT_SKILL_BASELINE_DIR;
  if (override) {
    // Explicit operator intent wins — even when the path does not exist (off-switch). The caller's
    // existsSync guard maps a missing override to the empty provider.
    return override;
  }
  for (const offset of CANDIDATE_OFFSETS) {
    const candidate = fileURLToPath(new URL(offset, import.meta.url));
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  // Last resort: the source-layout path. If it does not exist, getBaselineSkillProvider() returns the
  // empty provider below rather than constructing a Workspace over a missing dir.
  return fileURLToPath(new URL(CANDIDATE_OFFSETS[0], import.meta.url));
}

/** A provider that exposes nothing — used when the baseline dir is absent or discovers no skills. */
const EMPTY_PROVIDER: SkillProvider = {
  async list() {
    return [];
  },
  async get() {
    return null;
  },
  async has() {
    return false;
  },
  async readFile() {
    return null;
  },
};

let cached: Promise<SkillProvider> | null = null;

/**
 * Get the process-wide singleton baseline `SkillProvider`. Lazily constructs and `init()`s a
 * filesystem-only Mastra `Workspace` rooted at the resolved baseline dir on first call; subsequent calls
 * return the same promise. Tolerates an absent baseline dir (returns the empty provider) so deployments
 * that did not ship `src/mastra/skills/` simply fall back to repo-only discovery.
 */
export function getBaselineSkillProvider(): Promise<SkillProvider> {
  if (!cached) {
    cached = (async () => {
      const baselineDir = resolveBaselineDir();
      if (!existsSync(baselineDir)) {
        return EMPTY_PROVIDER;
      }
      const ws = new Workspace({
        filesystem: new LocalFilesystem({ basePath: baselineDir, contained: true }),
        skills: ['.'], // discover skills at the baseline root
      });
      await ws.init();
      // `ws.skills` is undefined only if the skills path were unconfigured (it is configured above);
      // guard anyway so a future Mastra change can never turn this into a throw.
      return ws.skills ? adaptWorkspaceSkills(ws.skills, 'baseline') : EMPTY_PROVIDER;
    })();
  }
  return cached;
}

/**
 * Reset the cached singleton — TEST-ONLY. Lets the harness re-resolve the baseline dir after pointing
 * `SYNTACT_SKILL_BASELINE_DIR` at a fixture. Not used in production.
 */
export function resetBaselineSkillProviderForTest(): void {
  cached = null;
}
