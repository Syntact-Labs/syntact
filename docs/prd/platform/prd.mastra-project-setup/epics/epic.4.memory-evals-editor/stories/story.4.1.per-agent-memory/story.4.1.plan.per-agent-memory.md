---
id: story.4.1.plan
title: "Implementation Plan: Per-agent Memory"
type: plan
story-ref: story.4.1.per-agent-memory.md
---

# Implementation Plan: Per-agent Memory

> Requirements and acceptance criteria: [story.4.1.per-agent-memory.md](story.4.1.per-agent-memory.md)

## Overview

Install `@mastra/memory` at `@latest`, verify the `Memory` constructor and import path against the
installed package types, then add `memory: new Memory()` additively to `weatherAgent` in
`src/mastra/agents/weather-agent.ts`. Gate on `tsc --noEmit` and a two-message Studio chat that
demonstrates multi-turn recall.

## Task-by-Task Implementation Guide

### Task 1: Install `@mastra/memory` at `@latest`

**Command:**
```bash
npm install @mastra/memory@latest
```

**Expected outcome:**
- `package.json` gains `"@mastra/memory": "^X.Y.Z"` under `dependencies` (tech-stack.md prescribes `^1.19.0` — record actual installed version).
- `package-lock.json` updated.

**Version recording (Dev Agent Record):**
```
Installed @mastra/memory version: X.Y.Z
tech-stack.md prescribes: ^1.19.0
Drift: [none / minor / major]
FR16 note: [description if drift detected]
```

---

### Task 2: Verify the installed API before wiring

This is the most critical task — the epic's Primary Risk is API shape divergence.

**Step 1 — locate the primary type entry:**
```bash
ls node_modules/@mastra/memory/dist/
cat node_modules/@mastra/memory/dist/index.d.ts
```

**What to confirm:**
1. `Memory` is exported from the package root `@mastra/memory` (not a subpath like `@mastra/memory/memory`).
2. `Memory` extends `MastraMemory` (so it satisfies the `Agent` constructor's `memory?: MastraMemory` field).
3. `Memory` constructor signature — likely one of:
   - `new Memory()` — no-arg, uses instance storage automatically. ✅ **preferred**
   - `new Memory({ storage: ... })` — explicit storage required. Document which storage to pass.
   - `new Memory(config?: MemoryConfig)` — optional config. ✅ use with no args.

**Step 2 — confirm `Agent` accepts `memory:`:**

Already confirmed from existing `node_modules/@mastra/core/dist/agent/agent.d.ts`:
```typescript
// AgentConfig includes:
memory?: MastraMemory
```
The `Agent` JSDoc example shows `memory: new Memory()` from `@mastra/memory`.

**Step 3 — confirm backing store location:**

Read the installed docs or source for where the backing DB materialises:
```bash
find node_modules/@mastra/memory -name "*.md" | head -5
cat node_modules/@mastra/memory/dist/docs/... # if present
```

Expected: memory data uses the Mastra instance's composite store `default` domain (LibSQL `mastra.db`)
**or** creates a dedicated `*-memory.db` file under the `mastra dev` CWD (`src/mastra/public/`).
Both are already gitignored. Document the confirmed path in the Dev Agent Record.

**If the API differs from the expected pattern:**
- Document the actual shape in the Dev Agent Record before proceeding.
- Update Task 3 steps to match the actual constructor call.
- Do NOT guess — use only what the installed types show.

---

### Task 3: Add `Memory` to the `weatherAgent`

**File to modify:** `src/mastra/agents/weather-agent.ts`

**Current state:**
```typescript
import { Agent } from '@mastra/core/agent';
import { weatherTool } from '../tools/weather-tool';

export const weatherAgent = new Agent({
  id: 'weather-agent',
  name: 'Weather Agent',
  instructions:
    'You are a helpful weather assistant. Use the weather tool to answer questions about current conditions for a city.',
  model: 'google/gemini-2.5-flash',
  tools: { weatherTool },
});
```

**Target state (assuming `new Memory()` requires no args):**
```typescript
import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { weatherTool } from '../tools/weather-tool';

export const weatherAgent = new Agent({
  id: 'weather-agent',
  name: 'Weather Agent',
  instructions:
    'You are a helpful weather assistant. Use the weather tool to answer questions about current conditions for a city.',
  model: 'google/gemini-2.5-flash',
  tools: { weatherTool },
  memory: new Memory(),
});
```

**Rules:**
- Import line: `import { Memory } from '@mastra/memory'` — place after `@mastra/core/agent` import,
  before the relative `../tools/weather-tool` import (framework imports before local imports).
- `memory:` key: add after `tools:` — do not change any existing key.
- **`src/mastra/index.ts` is NOT modified** unless the verified API requires an instance-level
  `memory: { ... }` map. If it does, add it additively (after the `logger:` and before or after
  `observability:` — order does not matter functionally).

**If `Memory` requires explicit storage:**

If the constructor requires a storage argument (e.g. `new Memory({ storage: myStore })`), the
simplest option is to pass the Mastra instance's LibSQL store. However, at composition time
`weather-agent.ts` does not have access to the `mastra` instance (circular dep). In that case, the
correct approach is instance-level registration on `Mastra({ memory: { weatherMemory: new Memory() } })`
and the agent references it by key — but verify against the actual API first before choosing this path.
Document the decision in Dev Agent Record.

---

### Task 4: Verify type-check, multi-turn recall, no regression

**Step 1 — type-check:**
```bash
./node_modules/.bin/tsc --noEmit
```
Expect: `0 errors`. If errors appear, read them carefully — they will point to the mismatch between
the constructor call and the actual `Memory` type.

**Step 2 — boot Studio:**
```bash
npm run dev
```
Expect: `✓ Initial bundle complete, Starting Mastra dev server` (or equivalent). Open
`http://localhost:4111`.

**Step 3 — multi-turn recall test in Studio:**
1. Navigate to **Agents → Weather Agent**.
2. Send Message 1: `"My name is Alex and I'm in London."`
3. Send Message 2 (same thread): `"What is my name and what city am I in?"`
4. Confirm the agent responds with "Alex" and "London" — not a generic "I don't know".

**Step 4 — gitignore check:**
```bash
git status
```
Confirm no untracked files appear under `src/mastra/public/`.

**Step 5 — regression check:**
- `weatherAgent` loads and appears in Studio (IV1).
- Composite store (LibSQL + DuckDB), PinoLogger, and Observability keys are still intact in
  `src/mastra/index.ts` (confirm by reading the file).

---

## Key Patterns and References

- **Additive-key convention** (established in Stories 2.2, 3.1, 3.2): every new capability is a new key
  on the existing constructor call; nothing existing is touched. This story adds `memory:` to `weatherAgent`,
  not a new registration on `index.ts` (unless the API requires it).
- **Extension-less named imports** (`moduleResolution: bundler`): `import { Memory } from '@mastra/memory'`
  — no `.js` extension, no default import.
- **`@mastra/core` subpaths for core primitives**: `@mastra/core/agent`, `@mastra/core/storage`,
  `@mastra/core/mastra`. `Memory` lives in `@mastra/memory` (a separate package), not a core subpath.
- **Verify API against installed package, not training memory**: this discipline was established in
  stories 3.1 and 3.2 after API drift was encountered. Read `node_modules/@mastra/memory/dist/index.d.ts`
  before committing to the constructor call shape.

## Testing Approach

No automated test runner is configured. All verification is:

1. **Static gate**: `./node_modules/.bin/tsc --noEmit` → zero errors.
2. **Manual Studio smoke test**: instance loads; multi-turn chat demonstrates recall (AC2); `weatherAgent`
   + stores + logger + observability still work (IV1).
3. **Gitignore gate**: `git status` shows no untracked DB artifacts.

The Dev Agent Record must document:
- Installed `@mastra/memory` version.
- Whether the API matched the expected shape or required adjustment.
- Where the memory backing DB materialises (inside `mastra.db` or a new `*-memory.db` file).
- Any deviations from this plan and why.
