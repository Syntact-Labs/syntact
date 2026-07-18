---
id: task.16.plan
title: "Implementation Plan: Align /develop-task skill ↔ workflow docs"
type: plan
task-ref: task.16.develop-task-skill-workflow-doc-alignment.md
---

# Implementation Plan: Align /develop-task skill ↔ workflow docs

> Requirements and success criteria: [task.16.develop-task-skill-workflow-doc-alignment.md](task.16.develop-task-skill-workflow-doc-alignment.md)

## Overview

Documentation + one pure-function test. Cross-reference the two execution surfaces (skill orchestrator
vs Mastra workflow), document the approval-gate model and the inactive-gate HALT-artifact difference,
and pin `normalizeStatus` over the full skill + workflow status vocabulary.

## Phase-by-Phase Implementation Guide

### Phase 1: Skill ↔ workflow doc cross-reference

**Files to modify:** `.agents/skills/develop-task/SKILL.md` (canonical source). First confirm whether
`.claude/skills/develop-task/SKILL.md` is a symlink (per the agent-agnostic tooling layout) — if it is,
no second edit; if it is a copy, re-vendor after editing the canonical file.

**Content to add** (a new subsection near "Autonomous Decision Defaults"):
```markdown
## Execution Surfaces

This pipeline has two execution surfaces of the SAME 8-stage logic:

- **This skill** — the Claude Code orchestrator. Human-in-the-loop = autonomous defaults +
  `AskUserQuestion` (Phase 0d Q1/Q2, review auto-answers). On HALT it writes the implementation report,
  posts a tracker comment, and snapshots the lock to `develop-pipeline.last-halt.json`.
- **The Mastra `developTaskWorkflow`** (`src/mastra/pipelines/develop-task/`) — the programmatic
  pipeline. Human-in-the-loop = four OPT-IN approval gates in `state.approvalGates` (default empty =
  fully autonomous, matching this skill's defaults):
  | Gate | Fires at | Purpose |
  |------|----------|---------|
  | `review-clarifications` | review stage | restore the review interview |
  | `qa-clarifications` | QA loop | restore the QA interview / waiver |
  | `pre-finalise` | finalise | approve before the irreversible accept |
  | `on-halt` | any HALT (cross-cutting) | turn a terminal HALT into continue/override/abort |

  **Note:** with `on-halt` inactive (the default), the workflow emits a terminal halt
  (`terminalReason: 'halt'`) and does NOT produce this skill's rich HALT artifacts (report entry,
  tracker comment, lock snapshot). The two surfaces agree on the autonomous happy path; their
  halt-time artifacts differ.
```

### Phase 2: Factory JSDoc pointer

**Files to modify:** `src/mastra/pipeline/factory/create-develop-pipeline.ts`

Add to the top-of-file JSDoc:
```ts
 * @see .agents/skills/develop-task/SKILL.md — the Claude Code orchestrator surface of this pipeline.
 * @see ../gates/approval-gates.ts — the four opt-in supervised-execution gates (default off = autonomous).
```

### Phase 3: normalizeStatus reconciliation test

**Files to modify:** `src/mastra/tools/develop-story/story-status.spec.ts`

Add a focused describe block:
```ts
describe('normalizeStatus — skill ↔ workflow vocabulary (task.16 / L1)', () => {
  const cases: Array<[string, string]> = [
    ['Planned', 'planned'],
    ['Ready for Development', 'ready-for-development'],
    ['In Progress', 'in-progress'],
    ['Ready for Review', 'ready-for-review'],
    ['Accepted', 'accepted'],
    // deprecated synonyms (existing behaviour — lock it)
    ['Completed', 'accepted'],
    ['Ready for QA', 'ready-for-review'],
    ['ready-for-dev', 'ready-for-development'],
  ];
  for (const [raw, expected] of cases) {
    it(`maps "${raw}" → "${expected}"`, () => {
      assert.equal(normalizeStatus(raw), expected);
    });
  }
});
```
Match the file's existing test framework/imports (`node:test` + `node:assert`, strip-types-safe).

Add a one-line comment near `descriptor.statusLifecycle` (in `task-descriptor.ts` or the
`StatusLifecycle` interface JSDoc) noting `ready-for-development` is intentionally absent — it is the
review **target** status, not a develop-loop audit state, so it is not part of the loop's R3-1 audit set.

### Phase 4: Deterministic lite-mode detection (M3)

**Problem:** the skill's Phase-0 lite-mode detector (Agent 3, an Explore subagent) re-derives the FR3
three-condition rule in prose and can disagree with the production `decideLiteMode` — observed live on
task.14 (`pipeline_mode: lite` returned while `phase_count: 3`). Replace the prose re-derivation with a
call to the real, tested code.

**Files to add/modify:**
- `scripts/lite-mode.ts` (new) — pure CLI; imports the pipeline parsers directly (scripts → pipeline is
  an allowed direction).
- `package.json` — add the `lite-mode` script.
- `scripts/lite-mode.spec.ts` (new, optional) — thin smoke test.
- `.agents/skills/develop-task/references/develop-pipeline-step-0-resolve-and-prepare.md` — Agent 3 prompt
  + Aggregation block (canonical `.agents/` source; re-vendor `.claude/...`).

**`scripts/lite-mode.ts` sketch:**
```ts
// Pure CLI: classify a work-item doc with the production FR3/FR17 rule. Strip-types-safe
// (only Node built-ins + the import-free pipeline parsers). Run:
//   node --experimental-strip-types scripts/lite-mode.ts <doc-path>
import { readFileSync } from 'node:fs';
import { parseLiteModeInputs, parseSuccessCriteria } from '../src/mastra/pipeline/steps/lite-mode-inputs.ts';
import { decideLiteMode } from '../src/mastra/pipeline/steps/detect-lite-mode.ts';

const file = process.argv[2];
if (!file) { console.error('usage: lite-mode <doc-path>'); process.exit(2); }
const content = readFileSync(file, 'utf8');
const inputs = parseLiteModeInputs(content);          // { riskLevel, taskCount, moduleCount }
const sc = parseSuccessCriteria(content);             // { hasSuccessCriteriaTable, acCount }
const out = {
  risk_level: inputs.riskLevel ?? 'absent',
  phase_count: inputs.taskCount,
  single_module: inputs.moduleCount === 1,
  pipeline_mode: decideLiteMode(inputs),
  has_success_criteria_table: sc.hasSuccessCriteriaTable,
  ac_count: sc.acCount,
};
console.log(JSON.stringify(out));
```
> Verify the relative import path resolves under the strip-types runner (mirror how `models:show`'s
> script imports `src/`). If `..` resolution is awkward, place the script so its import depth matches the
> existing `scripts/` conventions. The parsers are import-free, so the script stays strip-types-safe.

**`package.json`:** add `"lite-mode": "node --experimental-strip-types scripts/lite-mode.ts"` next to the
existing `models:*` scripts.

**Phase-0 Agent 3 rewire** (`develop-pipeline-step-0-resolve-and-prepare.md` §0a-parallel "Agent 3"):
- Replace "Evaluate the three lite-mode conditions … Return … pipeline_mode" with: "Run
  `node --experimental-strip-types scripts/lite-mode.ts {file_path}` (or `npm run lite-mode -- {file_path}`)
  and return its JSON verbatim. Do NOT re-evaluate the conditions yourself." Keep the skills-config.yaml /
  always-load-files discovery in the same agent.
- In the §Aggregation block, set `PIPELINE_MODE` by recomputing from the booleans:
  `lite ⟺ risk_level ∈ {low, absent} AND phase_count < 3 AND single_module`. Use the CLI's
  `pipeline_mode` as a cross-check; if they disagree, prefer the recompute and log the discrepancy. This
  is defence-in-depth even though the CLI already applies the rule.

**Testing:** `node --experimental-strip-types scripts/lite-mode.ts <task.14 doc>` must print
`"pipeline_mode":"standard"`. Optional spec asserts one task fixture → standard, one small fixture →
lite. The deep parser behaviour is already covered by task.14's specs — keep this thin.

## Key Patterns and References

- `normalizeStatus` / `canonicalize` SSOT: `src/mastra/tools/develop-story/story-status.ts:47-63`.
- Deprecated-synonym map: `story-status.ts:39-44`.
- Approval gate names + stages: `src/mastra/pipeline/gates/approval-gates.ts:8`.
- Agent-agnostic doc layout (canonical `.agents/`, vendored/symlinked `.claude/`): project memory
  "Agent-agnostic tooling layout".

## Testing Approach

- `npm test` — the new `story-status.spec.ts` cases (pure function, no I/O).
- `npx tsc --noEmit` — clean.
- Manual doc re-read of `SKILL.md`; verify `.claude/skills/develop-task` symlink status with
  `ls -l .claude/skills/develop-task`.
