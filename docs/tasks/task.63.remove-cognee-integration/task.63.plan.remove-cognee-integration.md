---
id: task.63.plan
title: "Implementation Plan: Remove Cognee integration from syntact"
type: plan
task-ref: task.63.remove-cognee-integration.md
---

# Implementation Plan: Remove Cognee Integration

> Requirements and success criteria: [task.63.remove-cognee-integration.md](task.63.remove-cognee-integration.md)

## Overview

Delete task.47's pipeline-feature files first (nothing else can safely reference them once deleted), then remove their call sites (pipeline wiring, 6 agent registrations, instruction prose + baselines), then strip the repo-side Cognee-plugin glue (scripts, docs, `package.json`, `.claude/settings.json`), then annotate the registry and verify. Each phase is independently revertible via a single commit.

## Phase-by-Phase Implementation Guide

### Phase 1: Delete task.47's tool/step/config files

**Files to delete:**
```
src/mastra/pipeline/tools/cognee-adapter.ts
src/mastra/pipeline/tools/cognee-adapter.spec.ts
src/mastra/pipeline/tools/cognee-factory.ts
src/mastra/pipeline/tools/cognee-ingest-core.ts
src/mastra/pipeline/tools/cognee-ingest-core.spec.ts
src/mastra/pipeline/tools/cognee-query-tool.ts
src/mastra/pipeline/workspace/cognee-ingest.harness.ts
src/mastra/pipeline/workspace/steps/cognee-ingest-step.ts
src/mastra/tools/develop-story/cognee-config.ts
src/mastra/tools/develop-story/cognee-config.spec.ts
```
`git rm` each; there is no other module under `src/` that these files depend on that isn't itself being deleted in this phase.

### Phase 2: Unwire from the pipeline and agents

**`src/mastra/pipeline/factory/create-develop-pipeline.ts`**
- Remove the import at line 16: `import { cogneeIngestStep } from '../workspace/steps/cognee-ingest-step';`
- Remove the step-chain line at ~line 157: `.then(asLinkedStep(cogneeIngestStep)) // Phase -1 — Cognee index (task.47; gated OFF by default, non-blocking)`
- Leave the `asLinkedStep` helper and every other `.then(asLinkedStep(...))` line untouched — `asLinkedStep` is used by ~10 other steps in the same chain.
- Result: the chain goes directly from `bindSandboxStep` to `resolveCredentialsStep`, matching the pre-task.47 ordering.

**6 agent files** — in each, remove the import line and the registration line (+ its preceding comment):
```
src/mastra/agents/develop-task/develop-task-agent.ts   — import L6,  tools entry L41-42
src/mastra/agents/develop-task/qa-fix-task-agent.ts    — import L7,  tools entry L42-43
src/mastra/agents/develop-task/qa-task-agent.ts        — import L7,  tools entry L41-42
src/mastra/agents/develop-story/develop-agent.ts       — import L6,  tools entry L61-62
src/mastra/agents/develop-story/qa-story-agent.ts      — import L7,  tools entry L86-87
src/mastra/agents/develop-story/qa-fix-agent.ts        — import L7,  tools entry L78-79
```
Pattern in every file — delete the import:
```ts
import { cogneeQueryTool } from '../../pipeline/tools/cognee-query-tool';
```
and delete the comment + registration inside the `tools: { ... }` object:
```ts
// task.47 — optional, non-blocking knowledge recall over the repo's docs graph (enabled:false when off).
cogneeQueryTool,
```

**`src/mastra/pipeline/agents/instruction-templates.ts`**
- Delete the `cogneeRecall` fragment (lines ~102-109):
  ```ts
  /**
   * Optional knowledge-recall prose (task.47) — shared verbatim by the develop / qa / qa-fix builders. It is
   * prescriptive about WHEN to call `cogneeQueryTool` because the model under-reaches for an optional tool
   * otherwise. `${f.workItemNoun}` keeps it work-item-neutral; the byte-equivalence baselines bake "story".
   */
  const cogneeRecall = (f: AgentInstructionFragments): string =>
    `KNOWLEDGE RECALL (optional — cogneeQueryTool)
  When you need a cross-cutting fact, a design constraint, or a relationship that is NOT visible in the surface map or the always-load context, call cogneeQueryTool with a focused question (topK 3–5) to query the per-run knowledge graph built from this repo's docs/ tree. Treat the ranked passages as a non-authoritative memory aid — the ${f.workItemNoun} document and the repo docs remain the source of truth. If it returns enabled:false, the knowledge graph is unavailable for this run; proceed normally without it.`;
  ```
- Delete the 3 interpolation sites, each of which is its own line surrounded by blank lines — delete the `${cogneeRecall(f)}` line AND one of the two now-doubled blank lines around it so spacing stays consistent with neighboring sections:
  - `buildDevelopInstructions` (~line 218): `${cogneeRecall(f)}` between the devRecordTool bullet block and `FR6 WRITE SURFACE`
  - `buildQaInstructions` (~line 292): `${cogneeRecall(f)}` between the risk-recording bullet and `DETERMINISTIC GATE RULE`
  - `buildQaFixInstructions` (~line 368): `${cogneeRecall(f)}` between the testStatus bullet and `AUTONOMOUS DEFAULT (D1 / FR19)`

**`src/mastra/pipeline/agents/instruction-baselines.ts`**
- Delete the matching 3 literal "KNOWLEDGE RECALL (optional — cogneeQueryTool)" blocks (each is a heading line + one long paragraph line, at ~lines 94-95, 165-166, 238-239), with the same one-blank-line cleanup as above, so the concatenated baseline string is character-identical to what `instruction-templates.ts` now produces.
- **Do not hand-tune further** — after both files are edited, run:
  ```bash
  npx tsx --test src/mastra/pipeline/agents/instruction-templates.spec.ts
  ```
  (or the repo's standard single-file test invocation) and fix any diff the assertion reports; the spec output shows exactly which baseline string still disagrees.

### Phase 3: Strip repo-side plugin glue

**`.claude/settings.json`** — remove the two env entries:
```json
"COGNEE_PLUGIN_DATASET": "syntact",
"COGNEE_SESSION_STRATEGY": "git-branch"
```
Watch trailing-comma placement on the entry before it (JSON, not JSONC).

**Delete** `scripts/cognee-ingest-docs.sh`.

**`package.json`** — remove:
```json
"cognee:ingest": "bash scripts/cognee-ingest-docs.sh",
```

**`scripts/setup-dev.sh`** — remove:
- Header comment mentions at lines 6, 17, 30 (rewrite the sentence, don't just delete the clause — e.g. line 6 "...runs a typecheck smoke, verifies + guides local Cognee, and (opt-in)..." → "...runs a typecheck smoke, and (opt-in)..."; line 17 drop "...and a single timeboxed Cognee health check..."; line 30 drop "and an unreachable Cognee server are")
- Comment references at lines 46, 49 ("mirrors scripts/cognee-ingest-docs.sh" / "mirror cognee-ingest-docs.sh") — since that script is deleted, drop these comments entirely (they no longer point at anything)
- The whole "--- 4. Cognee: verify + GUIDE ONLY ---" block (~lines 121-133):
  ```bash
  # --- 4. Cognee: verify + GUIDE ONLY (never install, never write global settings) ---
  if curl -sf -m 3 http://localhost:8011/health >/dev/null 2>&1; then
      echo "Cognee server reachable on :8011" >&2
  else
      cat >&2 <<'EOF'
  Cognee not reachable on :8011. The plugin is per-user and CANNOT be installed by this script:
    1) In a Claude Code session: /plugin install cognee-memory@cognee
    2) Add LLM + embedding keys to ~/.claude/settings.json
       (see docs/development/cognee-memory.md -> Setup (first time))
    3) Start a session in this repo; first boot takes ~60s. Look for "Cognee Memory Connected".
  EOF
      note_need "set up local Cognee (see docs/development/cognee-memory.md -> Setup (first time))"
  fi
  ```
- Renumber "--- 5. skills re-vendor ---" → "--- 4. skills re-vendor ---" and "--- 6. summary ---" → "--- 5. summary ---"
- Summary line ~159: `"  - dry-run: Node probed, Cognee health checked; no writes/installs performed"` → drop the "Cognee health checked" clause: `"  - dry-run: Node probed; no writes/installs performed"`

**Delete** `docs/development/cognee-memory.md`.

**`docs/development/getting-started.md`**
- Line 7 intro: drop "the Cognee cheatsheet, or" → "...does not restate the README's runtime procedure or AGENTS.md — follow the links for the detail."
- Step 2 body (lines 26-32): drop the Cognee reachability sentence and the "it never installs the Cognee Claude Code plugin" clause:
  ```md
  This runs [`scripts/setup-dev.sh`](../../scripts/setup-dev.sh): it checks Node, scaffolds `.env`
  (only if absent — it never overwrites yours), installs dependencies, and runs a `typecheck` smoke,
  then prints a **ready / still-needed** summary.

  It automates what a repo script *can* and **guides** what it cannot. Preview the actions
  without touching anything:
  ```
- Delete the whole "## 5. Set up local Cognee (memory)" section (lines 63-76, including its `---` separators — keep exactly one `---` between step 4 and the renumbered step 5).
- Renumber "## 6. Skills (optional refresh)" → "## 5. Skills (optional refresh)" and "## 7. Where to go next" → "## 6. Where to go next".

### Phase 4: Registry annotation + verification

**`docs/tasks/task-registry.md`** — row 47, append an annotation to the description cell (do not remove the row):
```
| 47 | Cognee knowledge-graph memory — per-run docs index + recall tool for the develop/QA agents (reverted by task.63) | infrastructure | Medium | ✅ Completed | 2026-06-26 | [#267](https://github.com/Gamaroff/syntact/issues/267) |
```

**Verification commands:**
```bash
npm run typecheck   # primary orphaned-import guard (tsc --noEmit)
npm run lint        # biome — CI gate; catches unused imports / stray comments
npm test            # co-located *.spec.ts (incl. instruction-templates byte-equivalence)
npm run harness     # *.harness.ts — the ONLY suite that exercises the pipeline/agent path
                    # (npm test runs under --experimental-strip-types and cannot load @mastra/core)
grep -ri cognee -- src/ scripts/ docs/development .claude/settings.json package.json
# expect: no output from src/ scripts/ docs/development .claude/settings.json package.json
```
Separately confirm the preserved historical docs still exist and are unmodified:
```bash
git status docs/tasks/task.47.cognee-knowledge-graph-memory/ docs/tasks/task.48.*/ docs/tasks/task.49.*/
# expect: no changes
```

## Key Patterns and References

- `asLinkedStep` type-only cast pattern (`create-develop-pipeline.ts` ~line 101) — leave untouched, it's shared infrastructure for the whole step chain, not part of Cognee.
- Byte-equivalence guard: `instruction-templates.spec.ts` is "the one automated byte-equivalence proof for the instruction text" — any prose change to `instruction-templates.ts` MUST land in the same commit as the matching `instruction-baselines.ts` edit.
- This removal is the mirror image of task.47's own Phase 1-4 build order (config/adapter → wiring → agent enablement); reverting in the reverse order (unwire → delete) would leave a dangling import window, so this plan deletes files first since nothing outside the deleted set depends on them once Phase 2's call sites are also removed in the same PR.

## Testing Approach

- No new tests are written — this is a pure subtraction. The existing `instruction-templates.spec.ts` is the regression guard for Phase 2's prose change; `npm run typecheck` is the regression guard for orphaned imports; the full test suite catches any other pipeline test that unexpectedly depended on the ingest step's presence (none are expected, since the step was OFF by default and asserted no-op behavior in its own now-deleted harness).
