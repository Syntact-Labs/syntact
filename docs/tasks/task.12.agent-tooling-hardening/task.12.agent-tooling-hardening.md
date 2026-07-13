---
id: task.12
title: "Agent tooling hardening — protected-paths guard hook, new-mastra-component skill, agent-agnostic creds-security-review"
type: task
category: tooling
priority: Medium
status: accepted
created: 2026-06-14
updated: 2026-06-14
completed_date: 2026-06-14
assignee: unassigned
estimated_effort_hours: 4
risk_level: low
epic: null
github_issue: 171
pr_number: 173
source-plan: ".claude/plans/provide-an-implementation-plan-parsed-lecun.md"
---

# Task 12: Agent tooling hardening

> Detailed implementation guide: [task.12.plan.agent-tooling-hardening.md](task.12.plan.agent-tooling-hardening.md)
>
> Full convention reference produced by this task: [`docs/development/agent-tooling.md`](../../development/agent-tooling.md)

## 1. Overview

Add three net-new, low-risk automations that harden day-to-day agent work in this repo, while
establishing and documenting an **agent-agnostic** layout for agent tooling so the repo stays usable
across many harnesses (Claude Code, Google Antigravity, Hermes, …) and model providers.

**Scope**: a `PreToolUse` guard hook (Claude adapter), a `new-mastra-component` scaffold skill, and a
vendor-neutral `creds-security-review` reviewer (neutral prompt + thin adapter), plus the docs that
keep `AGENTS.md` truthful and codify the convention.

---

## 2. Motivation

### Current Problems

1. **Unenforced "do not edit" rules.** `AGENTS.md` states in prose that `.mastra/` and
   `src/mastra/public/` are generated and `.env`/secrets must never be committed — but nothing stops
   an agent (or human) from editing them.
2. **Convention-heavy, hand-rolled component creation.** New Mastra tools/agents/scorers must follow
   strict conventions (kebab `*-{tool,agent,scorer}.ts`, the pure-helper/`createTool`-wrapper split,
   a strip-types-safe co-located `*.spec.ts`, additive registration in `index.ts`). Re-deriving this
   each time is slow and error-prone.
3. **No focused review of the credential surface.** The tracker auth/credential layer
   (`auth/`, `tracker/creds.ts`, `*-factory.ts`, `*-adapter.ts`) is the repo's most sensitive code,
   with no dedicated secret-leakage review.
4. **No documented agent-agnostic convention.** Skills are already symlinked
   (`.claude/skills` → `.agents/skills`), but there is no written rule for where vendor-neutral
   agent/reviewer logic lives, inviting vendor-specific drift (e.g. a `.claude/agents/` directory).

### Benefits

1. **Guardrail** turns prose rules into a hard `PreToolUse` block — generated artifacts and secrets
   can't be edited by accident.
2. **Faster, compliant scaffolding** — components are born-compliant; less review churn.
3. **Sensitive-surface review** — a read-only reviewer catches token/secret leakage in diffs.
4. **Portability** — a documented neutral convention keeps tooling usable across the user's evolving
   harness/provider mix, with no vendor lock-in.

---

## 3. Technical Background

### Current Architecture

- `.claude/settings.json` already registers `PreCompact` + `Stop` hooks that call bundled
  develop-story scripts under `.agents/skills/develop-story/scripts/`.
- Skills live under `.agents/skills/<name>/SKILL.md`, discovered by directory scan, reachable in
  Claude Code via the `.claude/skills` → `.agents/skills` symlink.
- The repo's existing "subagents" are tool-neutral prompt templates
  (`.agents/skills/develop-story/references/*-prompt.md`) dispatched via a generic Explore subagent —
  there is **no** `.claude/agents/` directory.

### Target Architecture

- `.claude/settings.json` additionally registers a `PreToolUse` guard calling a repo-local script.
- A `new-mastra-component` skill bundles the component templates + the strip-types testing pattern.
- `creds-security-review` follows the existing neutral-prompt idiom: a frontmatter-free `*.prompt.md`
  source of truth + a thin `SKILL.md` adapter (Claude), dispatched to a read-only subagent.
- `docs/development/agent-tooling.md` documents the neutral convention and the vendor-specific
  adapters; `AGENTS.md` links to it.

### Important Clarifications

- **Agent-agnostic constraint (overriding):** `.agents/` is the single canonical home; `.claude/*`
  are symlinks. Reviewer/agent logic = neutral `*.prompt.md`; never a vendor dir. Recorded in project
  memory (`agent-agnostic-tooling-layout`).
- The guard hook is **irreducibly Claude-specific** (`.claude/settings.json` `PreToolUse` has no
  neutral equivalent) — documented as the Claude adapter; other harnesses bring their own.

---

## 4. Scope

### In Scope

- ✅ **Guard hook**: `.claude/hooks/block-protected-paths.sh` + additive `PreToolUse` entry in
  `.claude/settings.json` (deny `.mastra/`, `src/mastra/public/`, `.env`/`.env.*`; allow `.env.example`).
- ✅ **Scaffold skill**: `.agents/skills/new-mastra-component/` (SKILL.md + templates + strip-types reference).
- ✅ **Reviewer**: `.agents/skills/creds-security-review/` (neutral `*.prompt.md` + thin SKILL.md adapter).
- ✅ **Docs**: new `docs/development/agent-tooling.md`; `AGENTS.md` "Agent tooling" subsection; registry row.

### Out of Scope

- ❌ **GitHub MCP server / `.mcp.json`** — not adopted now.
- ❌ **Type-check / lint / CI hook** — deferred to **task.6** ("CI, typecheck, and lint — Biome +
  GitHub Actions", [#157](https://github.com/Gamaroff/syntact/issues/157)) to avoid duplication.
- ❌ **`.claude/agents/`** — intentionally not created (would break the agent-agnostic constraint).

---

## 5. Breaking Changes

**None — additive and reversible.** No application code changes; only additive config, new skills,
and docs. The guard hook only blocks paths that were already off-limits by policy.

---

## 6. Implementation Plan

### Phase 1 — Protected-paths guard hook (Risk: Low)

**Files:** `.claude/hooks/block-protected-paths.sh` (new), `.claude/settings.json` (modify)

- [x] Write the guard script: read hook JSON on stdin, parse `file_path`/`notebook_path` (via node),
      exit `2` + stderr reason for `.mastra/`, `src/mastra/public/`, `.env`/`.env.*`; allow `.env.example`.
- [x] `chmod +x` the script.
- [x] Add an additive `PreToolUse` entry (`matcher: "Edit|Write|MultiEdit|NotebookEdit"`) preserving
      existing `PreCompact`/`Stop` hooks and `enabledPlugins`.

### Phase 2 — `new-mastra-component` scaffold skill (Risk: Low)

**Files:** `.agents/skills/new-mastra-component/{SKILL.md, resources/*.tmpl, references/strip-types-testing.md}` (new)

- [x] SKILL.md (`disable-model-invocation: true`) encoding the conventions + workflow.
- [x] Templates: `tool.ts.tmpl`, `tool-wrapper.ts.tmpl`, `agent.ts.tmpl`, `scorer.ts.tmpl`, `spec.ts.tmpl`.
- [x] `references/strip-types-testing.md` capturing the pure-helper/wrapper split rationale.

### Phase 3 — `creds-security-review` (neutral prompt + adapter) (Risk: Low)

**Files:** `.agents/skills/creds-security-review/{SKILL.md, references/creds-security-review.prompt.md}` (new)

- [x] Frontmatter-free neutral prompt: persona, scope (auth/creds surface), checks, output contract.
- [x] Thin Claude SKILL.md adapter that reads the prompt and dispatches it to a read-only subagent.
- [x] No `.claude/agents/` directory; reachable via the existing `.claude/skills` symlink.

### Phase 4 — Docs (Risk: Low)

**Files:** `docs/development/agent-tooling.md` (new), `AGENTS.md` (modify), `docs/tasks/task-registry.md` (modify)

- [x] `agent-tooling.md`: neutral convention + worked example + vendor-specific adapters section.
- [x] `AGENTS.md`: "Agent tooling" subsection + link.
- [x] Registry: add task.12 row; bump Next Available to 13.

---

## 7. Files Summary

### Created
1. ✅ `.claude/hooks/block-protected-paths.sh` — PreToolUse guard (Claude adapter).
2. ✅ `.agents/skills/new-mastra-component/SKILL.md` (+ `resources/*.tmpl`, `references/strip-types-testing.md`).
3. ✅ `.agents/skills/creds-security-review/SKILL.md` — thin Claude adapter.
4. ✅ `.agents/skills/creds-security-review/references/creds-security-review.prompt.md` — neutral source of truth.
5. ✅ `docs/development/agent-tooling.md` — convention reference.

### Modified
6. ✅ `.claude/settings.json` — additive `PreToolUse` hook.
7. ✅ `AGENTS.md` — "Agent tooling" subsection + link.
8. ✅ `docs/tasks/task-registry.md` — task.12 row; Next Available → 13.

### Deleted
- None.

---

## 8. Testing Strategy

No application code is touched, so this is verification-by-execution, not new spec files.

- [x] **Guard script** unit-checked via stdin payloads: blocks `.env`, `.mastra/*`,
      `src/mastra/public/*`, `.env.local` (exit 2); allows `.env.example`, normal source, non-file
      tools (exit 0).
- [x] **Scaffold skill**: round-trip a throwaway tool (helper + wrapper + spec); confirmed naming,
      `tsc --noEmit` clean, generated spec runs green under strip-types importing the helper with the
      `.ts` extension; throwaway deleted, tree clean.
- [x] **Reviewer**: `/creds-security-review` discoverable; neutral prompt is frontmatter-free; the
      verification run surfaced an unscrubbed-log finding (filed as task.13/#172), no edits made.
- [x] **Regression**: `npx tsc --noEmit` and `npm run build` pass; full suite 661/661 green.

---

## 9. Success Criteria

### Functional
- [x] Guard hook blocks protected paths and allows everything else (verified by exit codes).
- [x] `creds-security-review` is discoverable and its source-of-truth prompt is frontmatter-free.
- [x] No `.claude/agents/` directory and no new symlink introduced.
- [x] `new-mastra-component` scaffolds a compliant component end to end.

### Code Quality
- [x] `.claude/settings.json` is valid JSON; existing hooks + `enabledPlugins` preserved.
- [x] `npx tsc --noEmit` and `npm run build` clean (no app code changed).
- [x] Naming follows the DOTS convention; docs follow `documentation-standards.md`.

### Migration / Docs
- [x] `AGENTS.md` no longer silent on agent tooling; links to `agent-tooling.md`.
- [x] Convention recorded in project memory (`agent-agnostic-tooling-layout`).

---

## 10. Risk Assessment

### Low Risk Areas

**1. Guard hook too aggressive (false blocks)**
- **Risk**: a legitimate edit is denied.
- **Probability**: Low — matcher is path-scoped and allow-tested.
- **Impact**: Minor — disable the `PreToolUse` entry to bypass.
- **Mitigation**: explicit `.env.example` allow; non-file/unparsable payloads pass through.

**2. Harness ignores the `.claude/skills` symlink**
- **Risk**: a future harness doesn't follow symlinks → skill not found.
- **Probability**: Low.
- **Impact**: Minor — the neutral `*.prompt.md` is still directly ingestible; add that harness's adapter.

---

## 11. Rollback Plan

### Immediate Rollback (< 1 hour)
**Triggers**: guard hook misbehaves / blocks legitimate work.
**Steps**:
1. Remove the `PreToolUse` block from `.claude/settings.json` (or delete `.claude/hooks/block-protected-paths.sh`).
2. Optionally `git rm -r` the two new skill dirs and `docs/development/agent-tooling.md`.
**Verification**: edits flow normally; `git status` clean of task.12 artifacts.

### Forward Fix
Everything is additive — prefer a forward fix (tweak the guard regex or a SKILL.md) over revert.

### Rollback Triggers
- **Critical (revert)**: guard hook blocks core workflows and can't be quickly narrowed.
- **Non-critical (forward fix)**: doc wording, template TODOs, prompt phrasing.

---

## Progress Tracking

- [x] Phase 1 — Guard hook
- [x] Phase 2 — Scaffold skill
- [x] Phase 3 — creds-security-review
- [x] Phase 4 — Docs
- [x] QA + finalise (DoD acceptance)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-14
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.12.qa.1.agent-tooling-hardening.md](./task.12.qa.1.agent-tooling-hardening.md)
- **Gate File**: [task.12.gate.1.agent-tooling-hardening.yml](./task.12.gate.1.agent-tooling-hardening.yml)

### Test Coverage Summary
- **Tests Executed**: 661 (661 pass / 0 fail)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Additive task, no application code changed: `tsc`/`build` clean,
full suite green, guard-hook exit-code matrix passes, scaffold round-trip compiles + spec green,
reviewer is discoverable and frontmatter-free. One LOW cosmetic doc-wording nit (AGENTS.md),
non-blocking.

## Definition of Done — PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.12.qa.1.agent-tooling-hardening.md`
**Gate File**: `task.12.gate.1.agent-tooling-hardening.yml`
**Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** all met (guard-hook matrix, frontmatter-free reviewer, no `.claude/agents/`, scaffold round-trip).
✅ **Tests:** 661/661 green under `node --experimental-strip-types --test`; `tsc --noEmit` + `mastra build` clean.
✅ **PR:** #173 open against `develop`; additive, no application code.
✅ **Documentation:** `docs/development/agent-tooling.md` + `AGENTS.md` subsection + registry row.
✅ **Security Review:** ✅ PASS — net hardening; no secret exposure; reviewer surfaced task.13/#172.
✅ **Compliance:** ⚠️ N/A — internal tooling/config + docs.

**Deployment Readiness:** Staging ✅ APPROVED · Production ✅ APPROVED.

**Detailed Verification Log:** see [`task.12.dod.1.agent-tooling-hardening.md`](./task.12.dod.1.agent-tooling-hardening.md).
**Sprint Review Summary:** see [`sprint-review-summary.md`](./sprint-review-summary.md).

**Task marked as ACCEPTED on:** 2026-06-14

## Next Steps

1. Merge PR #173 into `develop`.
2. Track follow-up task.13 (#172 — scrub credentials from non-blocking tracker error logs).

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-14 | Task created and implemented (Phases 1–4); status → In Progress, pending QA. |
| 2026-06-14 | Verification (tsc/build/661 tests, guard-hook matrix, scaffold round-trip) + QA review → gate PASS (100/100). Fixed LOW AGENTS.md wording nit. DoD verified → status **Accepted**. |
