import type { WorkspaceSkills, SkillMetadata, Skill } from '@mastra/core/workspace';
import {
  wrapUntrustedSkillBody,
  type SkillProvider,
  type SkillSummary,
  type LoadedSkill,
} from './skill-ops.ts';

/**
 * The Mastra `WorkspaceSkills` → local `SkillProvider` adapter, extracted into a leaf module so both
 * `skill-tools.ts` (per-run repo provider) and `skill-baseline.ts` (host-rooted baseline provider) can
 * import it without forming an import cycle. Before this split, `adaptWorkspaceSkills` lived in
 * `skill-tools.ts`, which also imports `getBaselineSkillProvider` from `skill-baseline.ts` — and
 * `skill-baseline.ts` imported the adapter back, closing the loop (`skill-tools ↔ skill-baseline`). This
 * module depends only on `@mastra/core/workspace` and `skill-ops.ts` types, so it is a true leaf.
 */

/** Path-prefix dispatch: a skill's reference/script files are addressed `references/…` or `scripts/…`. */
const REFERENCES_PREFIX = 'references/';
const SCRIPTS_PREFIX = 'scripts/';

/**
 * Wrap the Mastra `WorkspaceSkills` interface into the local `SkillProvider` contract.
 *
 * - `list` flattens `SkillMetadata[]` into `SkillSummary[]`, tagging each entry with `source` so the
 *   provenance is observable in tool output and across the precedence merge. Task 28 passes `'repo'`
 *   (the per-run target-repo skills); Task 29's host-rooted baseline provider passes `'baseline'`.
 * - `get` maps the Mastra `Skill` shape to `{ name, content }` — the SKILL.md body is `Skill.instructions`.
 * - `readFile` dispatches by path prefix to `getReference()` / `getScript()` (both `string | null`).
 *   Binary `assets/` (`getAsset()` → Buffer) are intentionally deferred — out of scope for this task.
 *
 * Reused by the baseline provider in `skill-baseline.ts` with a different `source` label, instead of
 * duplicating the flattening logic.
 */
export interface AdaptWorkspaceSkillsOptions {
  /**
   * task.77 Control B — per-run unforgeable delimiter. When present, the loaded `get` / `readFile` body
   * is wrapped in `<<repo-skill:NONCE>> … <<end-repo-skill:NONCE>>` so an injected override inside a repo
   * skill is provably inside the untrusted region. Absent (baseline provider, or an untrusted run that
   * never reaches here) ⇒ verbatim body. Only the `'repo'` (target-repo) provider is nonce-wrapped;
   * the host-curated baseline is trusted and passes no nonce.
   */
  nonce?: string;
  /**
   * task.77 Phase 4 (A′) seam — reserved for the future skill-definition-hash lockfile. Left undefined by
   * Controls C+B so the trusted path serves all repo skills (delimited) until the lockfile ships; wiring
   * the hash-gate here is a drop-in that does not change this signature. Intentionally unused for now.
   */
  lock?: ReadonlyMap<string, string>;
}

export function adaptWorkspaceSkills(
  skills: WorkspaceSkills,
  source: 'repo' | 'baseline',
  options: AdaptWorkspaceSkillsOptions = {},
): SkillProvider {
  const { nonce } = options;
  return {
    async list(): Promise<SkillSummary[]> {
      const metadata: SkillMetadata[] = await skills.list();
      return metadata.map((m) => ({
        name: m.name,
        description: m.description,
        path: m.path,
        source,
      }));
    },
    async get(name: string): Promise<LoadedSkill | null> {
      const skill: Skill | null = await skills.get(name);
      // Control B: delimit the untrusted body (no-op when nonce is absent — baseline / pre-task.77).
      return skill
        ? { name: skill.name, content: wrapUntrustedSkillBody(skill.instructions, nonce) }
        : null;
    },
    async has(name: string): Promise<boolean> {
      return skills.has(name);
    },
    async readFile(skill: string, relPath: string): Promise<string | null> {
      // Mastra's getReference/getScript expect the path INCLUDING its `references/`/`scripts/` prefix
      // (verified against @mastra/core 1.43 — the prefix-stripped form returns null), so pass relPath
      // through verbatim after dispatching on the prefix.
      let body: string | null;
      if (relPath.startsWith(REFERENCES_PREFIX)) {
        body = await skills.getReference(skill, relPath);
      } else if (relPath.startsWith(SCRIPTS_PREFIX)) {
        body = await skills.getScript(skill, relPath);
      } else {
        throw new Error(
          `skill tools: unsupported file path "${relPath}" — only references/… and scripts/… are readable (binary assets/ are deferred)`,
        );
      }
      // Control B: a skill's reference/script bodies are the secondary injection vector — delimit them too.
      return body === null ? null : wrapUntrustedSkillBody(body, nonce);
    },
  };
}
