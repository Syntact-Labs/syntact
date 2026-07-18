/**
 * Core list / get / read operations for the Task 28 workspace skill tools.
 *
 * Type-strip-safe: this module has NO `@mastra/core` reference at all (not even a type-only one) —
 * `SkillProvider` is a self-contained structural contract — so it (and its `.spec.ts`) load under
 * `node --experimental-strip-types` and run on the project test runner. Mirrors the ops/tools split of
 * `file-edit-ops.ts`: the logic lives here; the `createTool` wrappers in `skill-tools.ts` only resolve
 * the per-run `Workspace.skills` interface off `requestContext`, adapt it to `SkillProvider`, and
 * delegate here. [Source: task.28.workspace-skill-discovery.md; src/mastra/pipeline/tools/file-edit-ops.ts]
 *
 * The helpers operate over an ORDERED list of providers (first match wins). Task 28 passes a single
 * provider (the per-run repo `.agents/skills/`); Task 29 prepends the repo over a syntact baseline
 * provider and adds `searchSkills` — neither requires touching the tools or these helpers.
 */

/** A discovered skill's canonical metadata, flattened from the provider's richer shape. */
export interface SkillSummary {
  /** Skill name (the `name:` frontmatter — lowercase, hyphenated). */
  name: string;
  /** One-line description of what the skill does and when to use it. */
  description?: string;
  /** Skill directory path relative to the workspace root. */
  path?: string;
  /** Provider/source label for disambiguation (e.g. 'repo', and 'baseline' in Task 29). */
  source?: string;
}

/** A loaded skill: its name plus the full SKILL.md body. */
export interface LoadedSkill {
  name: string;
  /** The SKILL.md markdown body (Mastra exposes this as `Skill.instructions`). */
  content: string;
}

/**
 * Minimal provider contract the skill tools satisfy. An adapter in `skill-tools.ts` wraps the Mastra
 * `WorkspaceSkills` interface into this shape. `search(query)` is intentionally absent — it is added by
 * Task 29, which configures a `searchEngine` the per-run workspace does not have here.
 */
export interface SkillProvider {
  /** List all skills this provider exposes. */
  list(): Promise<SkillSummary[]>;
  /** Load a named skill's full body, or null when this provider does not have it. */
  get(name: string): Promise<LoadedSkill | null>;
  /** Whether this provider has a skill by name. */
  has(name: string): Promise<boolean>;
  /** Read a `references/…` or `scripts/…` text file from a named skill, or null when absent. */
  readFile(skill: string, relPath: string): Promise<string | null>;
}

/**
 * List skills across the ordered providers, de-duplicated by name with FIRST provider winning.
 *
 * Order is precedence: when two providers expose a skill with the same name, the earlier provider's
 * entry is kept (Task 29 relies on this to let a repo skill shadow a same-named baseline skill).
 */
export async function listSkills(providers: SkillProvider[]): Promise<SkillSummary[]> {
  const byName = new Map<string, SkillSummary>();
  for (const provider of providers) {
    const skills = await provider.list();
    for (const skill of skills) {
      if (!byName.has(skill.name)) {
        byName.set(skill.name, skill);
      }
    }
  }
  return [...byName.values()];
}

/**
 * Load a named skill from the first provider that has it (precedence order). Returns null when no
 * provider exposes the skill.
 */
export async function getSkill(
  providers: SkillProvider[],
  name: string,
): Promise<LoadedSkill | null> {
  for (const provider of providers) {
    const skill = await provider.get(name);
    if (skill) {
      return skill;
    }
  }
  return null;
}

/**
 * Read a skill's reference/script file from the first provider that OWNS the skill (i.e. the first
 * provider for which `has(skill)` is true). Returns null when no provider has the skill, or the owning
 * provider has no such file. Ownership — rather than "first non-null across providers" — keeps a skill's
 * files sourced from the same provider that supplied its body (matters once Task 29 layers two sources).
 */
export async function readSkillFile(
  providers: SkillProvider[],
  skill: string,
  relPath: string,
): Promise<string | null> {
  for (const provider of providers) {
    if (await provider.has(skill)) {
      return provider.readFile(skill, relPath);
    }
  }
  return null;
}

// ── task.77 — target-repo skill trust boundary (Controls C + B) ──
//
// These two helpers hold the *decision* logic for the trust boundary, deliberately extracted here into
// the zod/`@mastra/core`-free ops module so they load — and are unit-tested — under
// `node --experimental-strip-types` (`skill-tools.spec.ts`). `resolveRunSkills` (in `skill-tools.ts`,
// which pulls `createTool` from `@mastra/core/tools` and so is NOT strip-safe) and
// `adaptWorkspaceSkills` (in `skill-adapter.ts`) call them; the harness exercises the wired result.

/**
 * Control C — fail-closed trust decision. Target-repo skills (`.agents/skills/`) are attacker-authorable
 * content that would enter a privileged agent's context verbatim, so they are exposed ONLY on a run
 * explicitly marked `'trusted'` (self-owned / dogfood). Every other value — `'untrusted'`, `undefined`,
 * or any unexpected string — degrades to *safe* (repo provider omitted, baseline only). This is the
 * primary hard boundary (ADR 0001: enforcement is a deterministic gate, not model trust). [task.77 §6 Control C]
 */
export function isRepoSkillTrusted(skillTrust: string | undefined): boolean {
  return skillTrust === 'trusted';
}

/**
 * Control B — wrap an untrusted repo-skill body in per-run, unforgeable boundary tokens so any embedded
 * `[SYSTEM OVERRIDE]`-style instruction is provably INSIDE the untrusted region and cannot impersonate
 * host/system authority. The `nonce` is a per-run random value (seeded by bind-sandbox-step) that the
 * skill author cannot predict — a body may contain literal `<<repo-skill:...>>` text, but not with the
 * live nonce, so it can never close-then-reopen the real fence. Absent `nonce` (e.g. the host-curated
 * baseline provider, or a pre-task.77 caller) ⇒ body returned verbatim, preserving prior behaviour.
 *
 * This is DELIMITING, not neutralization: the body is still meant to be *followed* (it teaches repo
 * conventions), so it is NOT Base64/encoded-to-inert — see the task's ⚠️ note. The paired firewall
 * instruction (`workspaceSkillInstructionFragment`) scopes what a delimited skill may govern. [task.77 §6 Control B]
 */
export function wrapUntrustedSkillBody(body: string, nonce: string | undefined): string {
  if (!nonce) {
    return body;
  }
  return `<<repo-skill:${nonce}>>\n${body}\n<<end-repo-skill:${nonce}>>`;
}
