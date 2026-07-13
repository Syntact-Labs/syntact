---
id: story.3.1.plan
title: "Implementation Plan: Observability exporters + SensitiveDataFilter"
type: plan
story-ref: story.3.1.observability-exporters-filter.md
---

# Implementation Plan: Observability exporters + SensitiveDataFilter

> Requirements and acceptance criteria: [story.3.1.observability-exporters-filter.md](story.3.1.observability-exporters-filter.md)

## Overview

Add one additive `observability:` key to the existing `new Mastra({...})` call in `src/mastra/index.ts`,
backed by a new `@mastra/observability` dependency. The `MastraStorageExporter` persists spans to the
instance's already-configured composite `storage` (whose `observability` domain is the Epic 2 DuckDB
store), the `MastraPlatformExporter` is conditionally included only when `MASTRA_PLATFORM_ACCESS_TOKEN`
is set, and `Observability` auto-applies a `SensitiveDataFilter`. Verify the installed API surface
before wiring — the epic's Primary Risk is API drift.

## Task-by-Task Implementation Guide

### Task 1 + 2: Install and verify the API

**Commands:**

```bash
npm install @mastra/observability@latest
npx tsc --noEmit            # baseline — should still pass before wiring
```

**Verify before writing wiring code** (the source of truth is the installed package, not this plan):

```bash
# Confirm the export names exist in the installed package
grep -rE "class (Observability|MastraStorageExporter|MastraPlatformExporter|SensitiveDataFilter)" \
  node_modules/@mastra/observability/dist/*.d.ts
# Confirm the MastraPlatformExporter constructor signature (env-read vs explicit { accessToken })
sed -n '/MastraPlatformExporter/,/}/p' node_modules/@mastra/observability/dist/*.d.ts | head -40
# Record the installed version for the FR16 / Epic 5 reconciliation note
node -e "console.log(require('@mastra/observability/package.json').version)"
```

Known-good reference (verified against `@mastra/core@1.37.1`'s `Mastra` config JSDoc at
`node_modules/@mastra/core/dist/mastra/index.d.ts:108-127`):

```typescript
import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability';

new Mastra({
  observability: new Observability({
    configs: { default: { serviceName: 'mastra', exporters: [new MastraStorageExporter(), new MastraPlatformExporter()] } },
  }),
});
// NB: this upstream JSDoc example uses serviceName 'mastra'; this project wires serviceName 'syntact' (see Task 3).
```

> `Observability` auto-applies a `SensitiveDataFilter` (registry option `sensitiveDataFilter` defaults to
> `true`). Do **not** add the filter manually unless customizing — doing both is deduped, but explicit is
> noise. AC3 is satisfied by the default; the work is *verifying* it, not adding it.

### Task 3: Register `Observability` in `src/mastra/index.ts`

**Files to modify:**

- `src/mastra/index.ts` — add one import line and one `observability:` key. Nothing else changes.

**Exact changes:**

Add the import alongside the existing storage imports (top of file):

```typescript
import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability';
```

Add the `observability:` key to the existing `new Mastra({ ... })` call — **after** the `storage` block,
leaving `agents` and `storage` byte-for-byte unchanged:

```typescript
export const mastra = new Mastra({
  agents: { weatherAgent },
  storage: new MastraCompositeStore({
    // ...unchanged from Story 2.2...
  }),
  // Epic 3 (FR13): observability spans flow to the storage exporter, which writes to the
  // composite store's `observability` domain (the Epic 2 DuckDB store). The platform exporter
  // is included only when MASTRA_PLATFORM_ACCESS_TOKEN is set, so the local runtime never
  // depends on a hosted token. `Observability` auto-applies a SensitiveDataFilter (NFR6).
  observability: new Observability({
    configs: {
      default: {
        serviceName: 'syntact',
        exporters: [
          new MastraStorageExporter(),
          ...(process.env.MASTRA_PLATFORM_ACCESS_TOKEN ? [new MastraPlatformExporter()] : []),
        ],
      },
    },
  }),
});
```

> **Confirm during Task 2** whether `MastraStorageExporter` / `MastraPlatformExporter` take a no-arg
> constructor or require options (e.g. an explicit storage handle / `{ accessToken }`). The reference
> example uses no-arg constructors and relies on the instance's configured storage + the env var. If the
> installed signature differs, adapt — and note the deviation in the Dev Agent Record.

### Task 4: Document the token in `.env.example`

**Files to modify:**

- `.env.example` — append an optional/commented block.

**Exact change** (append after the provider keys):

```bash
# Mastra platform observability (optional).
# When set, enables the MastraPlatformExporter to ship traces to Mastra Cloud.
# Leave unset for local-only observability — the runtime degrades gracefully without it.
# MASTRA_PLATFORM_ACCESS_TOKEN=your-mastra-platform-access-token-here
```

Do **not** add it to `.env` or commit a real value.

### Task 5: Verify

```bash
npx tsc --noEmit                      # NFR1 — zero errors
npm run dev                           # Studio at http://localhost:4111
# In Studio: Agents → Weather Agent → prompt "weather in London" (needs GOOGLE_API_KEY)
# Then: Observability/traces view → confirm a span tree (AC2/NFR7)
# Inspect span input/output/attributes → confirm no secret in plaintext (AC3/NFR6)
```

Optional direct check of the persisted spans (confirm the storage exporter wrote to DuckDB and that the
redaction held):

```bash
# spans land in the git-ignored observability.duckdb (cwd under mastra dev is src/mastra/public/)
ls -la src/mastra/public/observability.duckdb
```

## Key Patterns and References

- **Additive registration** — mirror Story 2.2: the `agents`/`storage` entries are never mutated; only a
  new key is added to the `Mastra({...})` call. (`src/mastra/index.ts`, `source-tree.md#registration`)
- **Storage exporter → existing storage** — `MastraStorageExporter` does not take a path; it uses the
  instance's `storage`, which already routes `observability` to DuckDB. No path config to get wrong.
- **Env-gated optional dependency** — the `...(process.env.X ? [new Y()] : [])` spread is the idiomatic
  way to make the platform exporter optional without a separate branch.
- **Verify-before-wire** — the same discipline that caught the `1.36.0 → 1.37.1` drift in Story 1.4 and
  was repeated in Story 2.2; the installed `.d.ts` is authoritative.

## Testing Approach

- No test runner configured (`npm test` is a stub) — no `.spec.ts` files. Verification is:
  1. `npx tsc --noEmit` (NFR1 type-clean gate).
  2. Studio load + `weatherAgent` invocation → visible traces (AC2/NFR7) + no regression (IV1).
  3. Manual span inspection → no secret leaked (AC3/NFR6).
  4. Boot with `MASTRA_PLATFORM_ACCESS_TOKEN` unset → graceful degradation (AC4/FR8).
