---
name: repo-conventions
description: How to discover and follow a target repo's own build, test, and lint conventions before editing code — and how repo-specific skills override this baseline.
version: 1.0.0
---

# Repo Conventions

A develop-relevant baseline skill that ships with syntact. It applies to **every** run, regardless of
which repo is being developed, unless the target repo provides its own skill that overrides it.

## Precedence — repo skills win

1. **Check `.agents/skills/` first.** If the target repo commits its own Agent-Skills at
   `.agents/skills/<skill>/SKILL.md`, those are authoritative. A repo skill with the **same name** as a
   baseline skill (including this one) **replaces** the baseline — the repo's version is what you load.
2. Use the `workspace-skill` tool with `action: 'list'` to see everything available (repo + baseline),
   then `action: 'get'` to load a named skill's full body before relying on it.
3. Treat this baseline as the default only when the repo says nothing more specific.

## Before editing code

Discover the repo's real conventions instead of assuming — they travel with the repo, not your memory:

1. **Build / test / lint commands.** Read `package.json` `scripts` (or the equivalent: `Makefile`,
   `justfile`, `pyproject.toml`, `cargo` manifest, `go.mod`). Prefer the repo's own scripts
   (`npm test`, `npm run lint`, `npm run typecheck`) over ad-hoc commands.
2. **Language & module system.** Check for `"type": "module"` (ESM) vs CommonJS, the `tsconfig.json`
   `moduleResolution`, and whether relative imports carry file extensions. Match what is already there.
3. **Test layout.** Mirror the existing pattern — co-located `*.spec.ts` next to source vs a separate
   `test/` or `__tests__/` tree. Do not introduce a new convention.
4. **Formatting & lint config.** Respect `biome.jsonc` / `.eslintrc` / `.prettierrc`. Run the repo's
   formatter rather than hand-formatting.

## While editing

- Make new code read like the code already around it — naming, file suffixes, error handling, comment density.
- Run the repo's test + lint + typecheck gates and get them green **before** marking work complete.
- Never hard-code secrets; read configuration from the environment as the repo already does.

## When unsure

If the repo's conventions are ambiguous or conflict with a request, surface the conflict rather than
guessing — a wrong assumption baked into many files is more expensive to undo than one question.
