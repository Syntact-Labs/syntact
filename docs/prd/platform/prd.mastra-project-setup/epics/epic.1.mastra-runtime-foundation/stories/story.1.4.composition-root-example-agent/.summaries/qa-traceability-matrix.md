# QA Traceability Matrix

**Story**: story.1.4.composition-root-example-agent.md
**Generated**: 2026-06-01

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: File structure (index.ts, agents/weather-agent.ts, tools/weather-tool.ts) with zod schemas | — | `src/mastra/index.ts`, `src/mastra/agents/weather-agent.ts`, `src/mastra/tools/weather-tool.ts` | full | — |
| AC2: Agent model is provider-agnostic "provider/model-name" string validated against model router | — | `src/mastra/agents/weather-agent.ts:weatherAgent` (model: 'openai/gpt-4o-mini') | full | Model validated via provider-registry.mjs at impl time (per Dev Agent Record) |
| AC3: index.ts exports mastra with example agent registered additively | — | `src/mastra/index.ts:mastra` (registration: `agents: { weatherAgent }`) | full | — |
| AC4: tsc --noEmit clean, extension-less ESM imports | — | `src/mastra/tools/weather-tool.ts`, `src/mastra/agents/weather-agent.ts`, `src/mastra/index.ts` | full | Verified in Dev Agent Record: tsc exit 0; no .ts extensions in imports; ESM-only (no require/default exports) |
| IV1: File naming/layout conforms to source-tree.md (kebab-case files, named exports) | — | `src/mastra/tools/weather-tool.ts` (export: `weatherTool`), `src/mastra/agents/weather-agent.ts` (export: `weatherAgent`), `src/mastra/index.ts` (export: `mastra`) | full | Naming validated in Dev Agent Record: kebab-case filenames, camelCase named exports |
