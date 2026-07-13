---
name: new-mastra-component
description: Scaffold a new Mastra component (tool, agent, or scorer) that is born-compliant with this repo's conventions — kebab `*-{tool,agent,scorer}.ts`, a co-located strip-types-safe `*.spec.ts`, and additive registration in `src/mastra/index.ts`. Use when adding a tool/agent/scorer to the Mastra composition root.
disable-model-invocation: true
---

Scaffold a new Mastra component so it matches the code already in `src/mastra/` without the
author re-deriving the conventions each time. User-invocable only (it writes source files).

## When to use

- Adding a new **tool**, **agent**, or **scorer** under `src/mastra/`.
- Trigger phrases: "new mastra tool/agent/scorer", "scaffold a component", `/new-mastra-component`.

Do NOT use to edit existing components or to register something already on disk.

## Inputs

- **kind**: `tool` | `agent` | `scorer`
- **name**: the concept, kebab-case (e.g. `pr-status`). Drives filenames and the export name.
- **subdir** (optional): a subfolder under the kind dir (e.g. `develop-story`), matching how the
  existing pipeline components are grouped.

## Conventions enforced (read these source files; do not guess)

Authoritative: `AGENTS.md` and `docs/architecture/concepts/coding-standards.md`.

- **One file per concept**, kebab-case, suffixed by kind: `<name>-tool.ts` / `<name>-agent.ts` /
  `<name>-scorer.ts`. Named exports only. Strict ESM, Node ≥ 22.13.
- **Tools split in two** (mirror `tools/develop-story/branch.ts` + `branch-tool.ts`):
  1. `<name>.ts` — the **pure, dependency-injected logic** (collaborators injected, error class
     defined locally, relative-import-free) so it is unit-testable under
     `node --experimental-strip-types`.
  2. `<name>-tool.ts` — the thin `createTool({...})` wrapper that validates I/O with `zod` and
     calls the helper. Keep logic OUT of the wrapper.
  - Agents (`agents/weather-agent.ts`) and scorers (`scorers/answer-relevancy-scorer.ts`) are thin
     config — a single file each; extract any real logic into a sibling helper to test it.
- **Co-located spec**: `<name>.spec.ts` next to the file, using `node:test` + `node:assert/strict`,
  importing the helper **with the `.ts` extension** (`./<name>.ts`). It tests the **pure helper**,
  never the Mastra-wired export. See `references/strip-types-testing.md` for *why*.
- **Additive registration**: append the new export to the matching map in `src/mastra/index.ts`
  (`agents`, `workflows`, or `scorers`). **Never alter or remove existing registrations.** Tools
  are wired into the agent that uses them, not registered globally.

## Workflow (checklist)

1. Confirm `kind`, `name`, (optional) `subdir`.
2. Copy the matching template(s) from `resources/` into `src/mastra/<kind>s/[subdir/]`:
   - tool → `<name>.ts` (from `tool.ts.tmpl`) **and** `<name>-tool.ts` (from `tool-wrapper.ts.tmpl`)
   - agent → `<name>-agent.ts` (from `agent.ts.tmpl`)
   - scorer → `<name>-scorer.ts` (from `scorer.ts.tmpl`)
   - always → `<name>.spec.ts` (from `spec.ts.tmpl`)
3. Replace placeholders: `{{name}}` (kebab/camel export base), `{{Name}}` (PascalCase),
   `{{kebab-id}}` (the runtime `id`). Fix the relative import path to `model-config` /
   `../model-config` based on directory depth.
4. Fill in the TODOs (schemas, instructions, logic, assertions).
5. **Register additively** in `src/mastra/index.ts` (agents/workflows/scorers). For a tool, import
   `<name>Tool` into the consuming agent's `tools: { ... }`.
6. Verify: `npx tsc --noEmit` is clean, and `npm test` (i.e. `node --experimental-strip-types
   --test "src/**/*.spec.ts"`) runs the new spec green.

## Best practices

- Keep the `createTool` wrapper free of business logic — it should validate and delegate.
- Prefer the shared `agentModelConfig` chain over a hardcoded model unless divergence is intended.
- Inject every external collaborator (git runner, fs, clients) so the spec needs no network/disk.
