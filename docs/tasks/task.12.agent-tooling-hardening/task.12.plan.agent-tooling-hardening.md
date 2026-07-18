---
id: task.12.plan
title: "Implementation Plan: Agent tooling hardening"
type: plan
task-ref: task.12.agent-tooling-hardening.md
---

# Implementation Plan: Agent tooling hardening

> Requirements and success criteria: [task.12.agent-tooling-hardening.md](task.12.agent-tooling-hardening.md)

## Overview

Three additive automations + docs, built to an agent-agnostic layout (`.agents/` canonical,
`.claude/*` symlinks; neutral `*.prompt.md` + thin per-harness adapters; no vendor agent dirs).

## Phase-by-Phase Guide

### Phase 1 — Protected-paths guard hook

- `.claude/hooks/block-protected-paths.sh`: read hook JSON on stdin; extract the path with `node`
  (guaranteed by `engines >=22.13`) reading `tool_input.file_path || notebook_path || path`;
  `exit 2` + stderr for `.env`/`.env.*` (allow `.env.example`), `.mastra/*`, `src/mastra/public/*`;
  else `exit 0`. `chmod +x`.
- `.claude/settings.json`: insert a `PreToolUse` block (matcher `Edit|Write|MultiEdit|NotebookEdit`)
  **before** the existing `PreCompact`; preserve `Stop` and `enabledPlugins`. Keep valid JSON.

### Phase 2 — `new-mastra-component` skill

- Model the **tool** path on `tools/develop-story/branch.ts` (pure, injectable, local error class,
  relative-import-free) + `branch-tool.ts` (`createTool` wrapper that delegates). Spec imports the
  helper with the `.ts` extension (`branch.spec.ts`).
- Templates under `resources/`: `tool.ts.tmpl`, `tool-wrapper.ts.tmpl`, `agent.ts.tmpl`
  (model on `weather-agent.ts`, shared `agentModelConfig`), `scorer.ts.tmpl` (prebuilt vs
  `createScorer` heuristic), `spec.ts.tmpl` (`node:test` + `node:assert/strict`).
- `references/strip-types-testing.md`: why specs test the helper, not the Mastra export.
- SKILL.md: `disable-model-invocation: true`; workflow ends with additive `index.ts` registration +
  `tsc --noEmit` + `npm test`.

### Phase 3 — `creds-security-review`

- `references/creds-security-review.prompt.md`: **frontmatter-free** persona + scope
  (`auth/`, `tracker/creds.ts`, `*-factory.ts`, `*-adapter.ts`) + checks (secrets in logs/returns/
  commits, weakened redaction/`with-retry`, unsafe handling) + output contract (severity table /
  JSON, `file:line`). Read-only.
- SKILL.md: thin adapter — resolve diff/range, read prompt verbatim, dispatch to a read-only Explore
  subagent, return findings unchanged. No `.claude/agents/`.

### Phase 4 — Docs

- `docs/development/agent-tooling.md`: neutral convention + worked example + vendor adapters (guard
  hook, develop-story hooks, skills) + ADR-as-future-work note.
- `AGENTS.md`: "Agent tooling" subsection + link.
- `docs/tasks/task-registry.md`: add row 12, bump Next Available → 13.

## Key Patterns / References

- Pure-helper + wrapper split & strip-types testing: `tools/develop-story/branch.ts`,
  `branch-tool.ts`, `branch.spec.ts`.
- Additive registration: `src/mastra/index.ts` (agents/workflows/scorers maps).
- Neutral-prompt-dispatch idiom: `.agents/skills/develop-story/references/*-prompt.md`.
- Agent-agnostic rule: project memory `agent-agnostic-tooling-layout`.

## Testing Approach

Verification-by-execution (no app code touched): guard exit-code matrix; `/new-mastra-component`
round-trip (`tsc --noEmit` + `npm test`); `/creds-security-review` discoverability + neutral-prompt
check; `tsc --noEmit` + `npm run build` regression.
