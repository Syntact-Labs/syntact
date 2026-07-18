---
id: task.57.plan
title: "Implementation Plan: Pipeline tool-call repair + finalise AC determinism + dogfood observability"
type: plan
task-ref: task.57.pipeline-toolcall-repair-and-observability.md
---

# Implementation Plan: task.57

> Requirements and success criteria:
> [task.57.pipeline-toolcall-repair-and-observability.md](task.57.pipeline-toolcall-repair-and-observability.md)

## Overview

Make pipeline tool calls robust to provider JSON-escaping defects via a central repair seam, compute the
finalise AC dimension deterministically, run dogfood on a non-watching server so PR comments aren't
truncated, and steer agents to the structured skill seam. The repair seam is the keystone — it alone
fixes both the skill-read failures and the AC degradation.

## Decision Flow — where to wire the repair

```mermaid
flowchart TD
    A[Model emits tool-call arguments string] --> B{JSON.parse ok?}
    B -- yes --> C[Pass through unchanged] --> Z[Tool executes]
    B -- no --> D[repairToolCallArguments]
    D --> E{Reparse ok?}
    E -- yes --> Z
    E -- no --> F[Surface original error<br/>+ structured log]
```

Two candidate seams (Phase 0 picks one). **Ordering revised after review (2026-06-30)** — see the seam
viability note below:

1. **`experimental_repairToolCall` generate-option passthrough** *(primary)* — thread the AI-SDK-native
   `experimental_repairToolCall` through the shared generate path (`require-agent-object.ts::generateStructured`
   + the direct `agent.generate` call sites). This is the SDK's purpose-built hook for *exactly* this
   failure (tool-call args fail to parse/validate). Viable iff Mastra 1.45 forwards the option to AI-SDK
   `generateText`/`streamText` — Phase 0 confirms. Wider call-site surface, but no new dependency and no
   model-instance requirement.
2. **`wrapLanguageModel` middleware in `resolveTierModel`** *(fallback)* — wrap each resolved model so every
   agent inherits repair with zero per-call wiring. **Two blockers found in review:** (a) `ai` is not an
   installed/declared dependency (only `@ai-sdk/provider`, `provider-utils-v5/v6`, `provider-v5/v6` are) —
   `import { wrapLanguageModel } from 'ai'` fails as written; (b) `resolveTierModel` returns model
   *strings/config objects* (`viaDeepSeek` → `{ providerId, modelId, url, apiKey }`), **not**
   `LanguageModelV2` instances, and `wrapLanguageModel` wraps instances. Also unverified: whether a
   model-wrapping middleware can even intercept the `arguments` string *before* the SDK's parse throw (the
   parse is downstream of `doStream`). Only pursue if seam #1 is unavailable AND all three are resolved.

## Phase-by-Phase Implementation Guide

### Phase 0 — Spike: confirm the repair seam

**Goal:** decide seam #1 (primary: `experimental_repairToolCall`) vs #2 (fallback: `wrapLanguageModel`)
with a 30-line throwaway harness before writing production code.

- **Primary check:** grep `@mastra/core` dist for whether `agent.generate()` forwards
  `experimental_repairToolCall` to AI-SDK `generateText`/`streamText` (the symbol is present in the bundled
  `@internal_ai-sdk-v5` types). In a temp `*.mts` run via `node --import tsx`, pass a stub
  `experimental_repairToolCall` and assert it fires on the malformed-args fixture. If it fires → seam #1.
- **Fallback check (only if #1 fails):** confirm `ai` can be sourced (it is NOT currently installed —
  `node_modules/ai` is absent), construct a model the way `resolveTierModel` does (it returns a config
  object, not an instance), and check whether `wrapLanguageModel({ model, middleware })` is accepted where
  `ModelWithRetries['model']` is used. Grep `@mastra/core` dist for how tool-call args reach the parser to
  confirm a `wrapStream`/`transformParams` hook can intercept/repair *before* the throw (downstream of
  `doStream`).
- Reproduce the failure deterministically: feed the literal arg string
  `{"args": ["-c","grep -n 'a\\|b' x"], "command": "bash"}` (as the model emits it, with a single
  backslash before `|`) to `JSON.parse` and confirm it throws.

### Phase 1 — Central tool-call repair

**Files to modify / add:**
- `src/mastra/pipeline/tools/tool-call-repair.ts` *(new)* — pure util, NO `@mastra/core` runtime import
  (type-strip-safe, like `skill-ops.ts`).
- `src/mastra/agents/model-config.ts` — wire the seam chosen in Phase 0.

**Exact util shape:**

```ts
// tool-call-repair.ts — pure, type-strip-safe
const JSON_FENCE = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i;
// Backslashes that are NOT a valid JSON escape (\" \\ \/ \b \f \n \r \t \uXXXX) must be doubled.
const STRAY_BACKSLASH = /\\(?!["\\/bfnrt]|u[0-9a-fA-F]{4})/g;

/** Best-effort repair of a model's tool-call arguments string into parseable JSON. No-op when valid. */
export function repairToolCallArguments(raw: string): string {
  try { JSON.parse(raw); return raw; } catch { /* fall through to repair */ }
  let s = raw;
  const fence = s.match(JSON_FENCE);
  if (fence) s = fence[1];
  s = s.replace(STRAY_BACKSLASH, '\\\\');
  try { JSON.parse(s); return s; } catch { return raw; } // give up → caller surfaces original error
}
```

**Wiring (primary — `experimental_repairToolCall` generate-option):**

```ts
// require-agent-object.ts / agent.generate call sites (sketch — finalise in Phase 0)
import { repairToolCallArguments } from '../tools/tool-call-repair';
// Thread an experimental_repairToolCall into the generate options Mastra forwards to AI-SDK:
//   experimental_repairToolCall: async ({ toolCall, error }) =>
//     ({ ...toolCall, args: repairToolCallArguments(toolCall.args) })
// Gate on process.env.PIPELINE_TOOLCALL_REPAIR !== '0'.
```

**Wiring (fallback — `wrapLanguageModel` middleware, only if the primary seam is unavailable):**

```ts
// model-config.ts (sketch) — requires `ai` added as a dependency (NOT currently installed) and a
// LanguageModelV2 instance, which resolveTierModel does not currently produce.
import { wrapLanguageModel } from 'ai';
import { repairToolCallArguments } from '../pipeline/tools/tool-call-repair';
// middleware intercepts tool-call parts in the stream and repairs `.input`/`arguments` before parse.
```

**Off-switch:** gate the repair on `process.env.PIPELINE_TOOLCALL_REPAIR !== '0'` so rollback is env-only.

**Test:** `tool-call-repair.spec.ts` — table: stray `\|`, stray `\d`, ```json fence wrap, already-valid
object, empty string, deeply-nested valid → each parses (or returns unchanged-valid).

### Phase 2 — Deterministic finalise AC

**File:** `src/mastra/pipeline/steps/finalise-step.ts` (acceptance branch already at ~L210+).

- `state.resolvedWorkItemFile` is already resolved and read elsewhere in the step. Read the doc body in code
  and compute the AC dimension deterministically:
  - unchecked vs checked `- [ ]`/`- [x]` counts in Tasks/Subtasks,
  - presence of a `Dev Agent Record` (or equivalent) section,
  - AC→task numbering references present.
- Replace the agent-derived `ac` dimension value with the computed one; keep the agent's narrative as
  advisory text in the DoD artifact. Do NOT touch `evaluateAcceptance` / `acceptByGate` — acceptance stays
  gate-authoritative (task.52). Net verdict for any run must be unchanged; only the AC *advisory row* changes
  from "unverifiable" to a real PASS/CONCERNS.

**Test:** extend `finalise-step.spec.ts` (or a focused helper spec) with fixture docs → assert AC dimension
value without invoking a model.

### Phase 3 — Dogfood run observability

**Files:** `docs/runbooks/trigger-develop-pipeline.md`, `docs/development/syntact-dogfood-repo.md`.

- Document: **run the pipeline against `mastra start` (built bundle, no file watcher)**, because the QA
  Format Gate commits a formatting diff each cycle and `mastra dev`'s watcher rebundles + SIGINT-restarts
  mid-run, shutting down the observability/tracker exporter (qa-cycle-2 + finalise comments are lost).
- If `mastra dev` exposes a watch-ignore config, add `src/mastra/public/**` (the `mastra.db`/`-wal`/`-shm`)
  and the workspace root; otherwise the `mastra start` guidance is the fix. Verify the exact trigger by
  watching the log for `Bundling...` immediately after `[qa-loop] Format Gate HEALED ... committing`.

### Phase 4 — Skill-seam adoption

**Files:** develop/qa agent instruction templates under `src/mastra/agents/develop-story/*`,
`src/mastra/agents/develop-task/*` (and any shared instruction baseline in
`src/mastra/pipeline/agents/instruction-*.ts`).

- Add explicit guidance: "to consult a skill, call `listSkills`/`searchSkills` then `getSkill` — do NOT
  `grep` skill files." De-emphasise the vendored `.agents/skills` tree as a grep target.
- Add a harness assertion that at least one skill tool is invoked in a representative develop/qa run.

### Phase 5 — Proof: clean dogfood re-run

- Build (`npm run build`) → `mastra start` → trigger `developTaskWorkflow` for dogfood `task.1`
  (`taskRef: "1"`, `repoUrl` HTTPS `.git`, `credentialsRef: "gamaroff"`).
- Capture: complete PR comments, AC evaluated, zero `Error converting tool call input to JSON`, ≥1 skill
  tool call. Paste evidence into the implementation report.

## Key Patterns and References

- **Type-strip-safe util pattern:** mirror `src/mastra/pipeline/tools/skill-ops.ts` — no `@mastra/core`
  runtime import so the `.spec.ts` runs on the project test runner (`npm test`).
- **Gateway routing:** `viaDeepSeek` / `viaOpenModel` / `viaOpenRouter` in `model-config.ts`; repair must be
  provider-agnostic (sits below the tier mapping, applies to every resolved model).
- **Acceptance authority:** `finalise-step.ts` task.52 block — acceptance is the QA gate's; dimensions are
  advisory. Preserve this exactly.
- **Harness runner:** `npm run harness` (runs `node --import tsx --test` per the harness-runner memory) for
  `@mastra/core`-dependent paths; `npm test` for type-strip-safe units.

## Testing Approach

- Unit: `tool-call-repair.spec.ts`, finalise-AC fixture spec — fast, no model.
- Harness: stubbed-model agent emitting the `\|` malformed tool-call → assert tool executes post-repair;
  skill-tool-invoked assertion.
- E2E: the Phase 5 dogfood run is the acceptance proof; the PR #19 failing log is the baseline.
