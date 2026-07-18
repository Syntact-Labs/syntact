# Sprint Review Summary — Agent tooling hardening

**Story/Task ID:** task.12.agent-tooling-hardening
**Epic:** _(none — standalone technical task)_
**Completed Date:** 2026-06-14
**Completed By:** Development pipeline (Claude Code)
**Pull Request:** [#173](https://github.com/Gamaroff/syntact/pull/173)

---

## Summary

Three additive, low-risk agent automations plus the docs that codify an agent-agnostic tooling
layout: a `PreToolUse` protected-paths guard hook, a `new-mastra-component` scaffold skill, and a
vendor-neutral `creds-security-review` reviewer. No application code changed.

---

## What Was Delivered

### Success Criteria Met

- [x] **Protected-paths guard** — hard-blocks edits to `.env`/`.env.*`, `.mastra/`, `src/mastra/public/`; allows `.env.example` and everything else.
- [x] **`new-mastra-component` scaffold** — born-compliant tool/agent/scorer templates + strip-types testing pattern; verified end to end.
- [x] **`creds-security-review`** — discoverable, frontmatter-free neutral prompt + thin Claude adapter; already surfaced a real finding (task.13/#172).
- [x] **Agent-agnostic convention documented** — `docs/development/agent-tooling.md` + `AGENTS.md` subsection; no `.claude/agents/` vendor dir.

### Key Features Implemented

- **Guard hook (Claude adapter)**: turns prose "do not edit / never commit secrets" rules into an enforced `PreToolUse` block.
- **Scaffold skill**: pure-helper + `createTool` wrapper split with a co-located strip-types-safe spec; additive `index.ts` registration.
- **Neutral reviewer**: `*.prompt.md` source of truth + per-harness adapter idiom, dispatched read-only.

---

## Technical Details

### Files Created / Modified

- `.claude/hooks/block-protected-paths.sh` — PreToolUse guard (Claude adapter).
- `.claude/settings.json` — additive `PreToolUse` entry (PreCompact/Stop/enabledPlugins preserved).
- `.agents/skills/new-mastra-component/` — SKILL.md + 5 `resources/*.tmpl` + `references/strip-types-testing.md`.
- `.agents/skills/creds-security-review/` — SKILL.md adapter + `references/creds-security-review.prompt.md`.
- `docs/development/agent-tooling.md` — convention reference.
- `AGENTS.md` — "Agent tooling" subsection + link (LOW wording nit fixed during finalise).
- `docs/tasks/task-registry.md` — task.12 row; Next Available bumped.

### Architecture / Design Decisions

- `.agents/` is the single canonical home; `.claude/*` are symlinks. Reviewer/agent logic lives as neutral `*.prompt.md` with thin per-harness adapters — never a vendor dir.
- The guard hook is irreducibly Claude-specific (no neutral `PreToolUse` equivalent) — documented as the Claude adapter; other harnesses bring their own.

### Dependencies

- **New Dependencies Added:** None.
- **Breaking Changes:** None — additive and reversible.

---

## Testing & Quality Assurance

### Test Coverage

- **Regression suite:** 661/661 tests green (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
- **Type check / build:** `tsc --noEmit` clean; `mastra build` successful.
- **Guard hook:** full exit-code matrix (7 block + 6 allow cases) verified via stdin payloads.
- **Scaffold round-trip:** throwaway tool (helper + wrapper + spec) compiled clean + spec green, then deleted.

### Code Review

- **QA Gate:** ✅ PASS — Quality Score 100/100 (`task.12.gate.1.agent-tooling-hardening.yml`).
- **Review Comments Addressed:** 1 LOW cosmetic doc-wording nit — fixed on branch.

---

## Security & Compliance

### Security Review

✅ **Security Review Completed** — net hardening.

- [x] No secrets in any added file; `.env.example` allow-listed.
- [x] Guard hook handles no secrets itself (path-match only); fails open on non-file/unparsable input.
- [x] Read-only credential reviewer added (surfaced task.13/#172).
- [x] No application/runtime code changed → no new attack surface.

### Compliance

⚠️ **N/A** — internal agent-tooling/config + docs; no user data, PII, payments, or accessibility surface.

---

## Documentation Updates

- New: `docs/development/agent-tooling.md` (neutral convention + worked example + vendor adapters).
- Updated: `AGENTS.md` "Agent tooling" subsection; `docs/tasks/task-registry.md`.
- Project memory: `agent-agnostic-tooling-layout`.

---

## Impact

- **Guardrail**: generated artifacts and secrets can no longer be edited by accident in Claude Code.
- **Faster, compliant scaffolding**: new Mastra components are born-compliant; less review churn.
- **Sensitive-surface review**: a focused read-only reviewer catches credential leakage in diffs.
- **Portability**: a documented neutral convention keeps tooling usable across harnesses/providers.

---

## Known Limitations / Future Work

- Guard hook is Claude-specific; other harnesses must provide their own equivalent (documented).
- Follow-up **task.13 / #172**: scrub credentials from non-blocking tracker error logs (`with-retry.ts:52`), surfaced by the reviewer during verification.
