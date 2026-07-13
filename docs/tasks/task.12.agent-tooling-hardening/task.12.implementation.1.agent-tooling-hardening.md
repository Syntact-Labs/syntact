# Implementation Record — task.12: Agent tooling hardening

**Completed:** 2026-06-14 · **PR:** [#173](https://github.com/Gamaroff/syntact/pull/173) → develop (merged 2026-06-14) · **Issue:** [#171](https://github.com/Gamaroff/syntact/issues/171)

---

## Summary

Three additive, low-risk agent automations delivered alongside the docs that codify the
agent-agnostic tooling layout: a `PreToolUse` protected-paths guard hook, a `new-mastra-component`
scaffold skill, and a vendor-neutral `creds-security-review` reviewer. No application code changed.
661/661 tests green; `tsc --noEmit` and `mastra build` clean.

## Approach

### Phase 1 — Protected-paths guard hook

- **`.claude/hooks/block-protected-paths.sh`** — reads the `tool_input` JSON from stdin; blocks
  `Edit`/`Write`/`MultiEdit`/`NotebookEdit` calls whose target path matches `.env`, `.env.*`,
  `.mastra/`, or `src/mastra/public/`; allows `.env.example` and everything else. Exits 2 on block
  (Claude Code hook contract), 0 on allow. Fails open on non-file-tool or unparsable input.
- **`.claude/settings.json`** — additive `PreToolUse` entry wired to the hook; PreCompact/Stop
  entries and `enabledPlugins` preserved unchanged.
- Guard verified via a full exit-code matrix (7 block + 6 allow cases) driven by stdin payloads.

### Phase 2 — `new-mastra-component` scaffold skill

- **`.agents/skills/new-mastra-component/`** — SKILL.md orchestration + 5 `resources/*.tmpl`
  (tool-helper, tool-wrapper, agent, scorer, spec templates). Templates follow the born-compliant
  pattern: `createTool` wrapper + pure helper split, `inputSchema`/`outputSchema` present,
  `zod` v4, `import type` only from `@mastra/core` in spec (type-strip-safe).
- **`references/strip-types-testing.md`** — concise reference for writing specs that pass under
  `node --experimental-strip-types` without `@mastra/core` imports.
- Scaffold round-trip verified end-to-end: throwaway tool (helper + wrapper + spec) compiled clean
  and spec passed, then deleted.

### Phase 3 — `creds-security-review` reviewer

- **`.agents/skills/creds-security-review/`** — SKILL.md adapter (Claude-specific invocation) +
  `references/creds-security-review.prompt.md` (neutral `*.prompt.md` source of truth, harness-agnostic).
- Dispatch: read-only; invoked by the guard skill on diffs touching `auth/`, `tracker/creds.ts`,
  `*-factory.ts`, `*-adapter.ts`. Proposes findings — never edits.
- Reviewer surface-tested during task.12 verification: surfaced **task.13 / #172** (credentials
  leaking through non-blocking error logs in `with-retry.ts:52`) as a real finding.

### Phase 4 — Agent-agnostic convention documented

- **`docs/development/agent-tooling.md`** — full convention reference: `.agents/` as canonical
  home, `.claude/*` as symlinks/adapters, neutral `*.prompt.md` + thin per-harness adapter idiom,
  worked example (protected-paths guard), vendor-adapter section.
- **`AGENTS.md`** — "Agent tooling" subsection added with link to `agent-tooling.md`.
- **Project memory** — `agent-agnostic-tooling-layout` memory entry saved.

## Testing Results

- Regression suite: **661/661 green** (`node --experimental-strip-types --test "src/**/*.spec.ts"`)
- `tsc --noEmit`: clean · `mastra build`: successful
- Guard hook: full exit-code matrix verified (7 block + 6 allow)
- Scaffold round-trip: throwaway tool compiled + spec green (then deleted)
- Reviewer: surfaced a real finding (task.13/#172) during verification

## Files Changed / Created

| File | Change |
|------|--------|
| `.claude/hooks/block-protected-paths.sh` | new — PreToolUse guard hook |
| `.claude/settings.json` | additive PreToolUse entry |
| `.agents/skills/new-mastra-component/SKILL.md` | new |
| `.agents/skills/new-mastra-component/resources/*.tmpl` (5 files) | new — component templates |
| `.agents/skills/new-mastra-component/references/strip-types-testing.md` | new |
| `.agents/skills/creds-security-review/SKILL.md` | new |
| `.agents/skills/creds-security-review/references/creds-security-review.prompt.md` | new |
| `docs/development/agent-tooling.md` | new — convention reference |
| `AGENTS.md` | additive "Agent tooling" subsection |
| `docs/tasks/task-registry.md` | task.12 row added; Next Available bumped to 13 |
