---
id: task.35.plan
title: "Implementation Plan: Non-lintable standards rules (deferred)"
type: plan
task-ref: task.35.repo-authored-standards-rules.md
---

# Implementation Plan: Non-lintable standards rules (DEFERRED)

> Requirements: [task.35.repo-authored-standards-rules.md](task.35.repo-authored-standards-rules.md) · Decision: [adr.0004](../../architecture/decisions/adr.0004.skills-single-source-of-truth.md)
> **Deferred — do not implement until a concrete non-lintable rule triggers it (see the task's trigger conditions). For lintable rules, add them to the target repo's lint config; task.34's `runLintGate` enforces them.**

## When triggered — the shape

1. **Schema + evaluator (pure, strip-safe).** Define a declarative kind for *the specific* non-lintable rule that triggered the task — e.g. a cross-module dependency constraint no eslint plugin covers. Resist a general engine. `evaluateRule(def, files) => CheckResult` reusing the task.34 check types.

2. **Loader (existing discovery, no new capability).** `references/rules.yaml` is a valid `references/` path under the adapter's prefix guard (`skill-adapter.ts:18-20` / `:83-91`):
   ```ts
   const providers = await resolveRunSkills(requestContext);     // [repo, baseline], repo-wins
   for (const s of await listSkills(providers)) {
     const raw = await readSkillFile(providers, s.name, 'references/rules.yaml');
     if (raw) defs.push(...parseRules(raw));
   }
   ```
   Feed the loaded check into the **QA-loop gate path** (task.34), so it actually blocks — not a tool.

3. **Author the real rule** (syntact baseline + an example target repo) + tests: schema accept/reject, evaluator clean/violating, discovery precedence (repo shadows baseline), and a drift-free assertion (no hand-coded twin).

## Guardrails
- If the rule is expressible in ESLint/Biome/tsc/dependency-cruiser → **stop**; add it to the repo's lint config instead.
- Keep the evaluator pure (no `@mastra/core`) for `--experimental-strip-types`.
- No product strings in `src/mastra/pipeline/` — rules are data.

## References
- Discovery API (verified 2026-07-14): `skill-tools.ts:53`, `skill-ops.ts:57/93`; read constraint `skill-adapter.ts:18-20` (prefixes) / `skill-adapter.ts:83-91` (guard).
- Gate it feeds: task.34 (`runLintGate` / QA-loop Step 2e).
