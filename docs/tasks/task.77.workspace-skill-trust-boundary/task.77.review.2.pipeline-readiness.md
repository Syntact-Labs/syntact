# Task Review Report: Task 77 — Trust boundary for target-repo workspace skills

**Reviewed:** 2026-07-06
**Review Depth:** Standard (pipeline — develop-task Step 2)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 77 is a well-structured, technically accurate security-hardening task. A two-agent pre-pass verified every code claim against the live codebase (all cited `file:line` references are accurate) and confirmed the work is genuinely unstarted. The ratified decision (Control C hard gate + refined Control B firewall; A′ lockfile staged) is sound and grounded in ADR 0001's deterministic-gate principle. No blocking issues.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 3 💡

**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

This is review **2**. Review 1 (`task.77.review.1.six-agent-undercount.md`) caught the 5→6 skill-agent undercount and its recommendations were already implemented. This pass re-validates for the automated pipeline and promotes the status.

---

## Pre-pass Verification (2 parallel Explore agents)

### Agent B — Architecture alignment: `aligned`

Every technical claim in the task and plan checks out against the codebase:

- `resolveRunSkills` — `skill-tools.ts:39-57`, `return [...repo, baseline]`; repo provider built **unconditionally** when `workspace.skills` present (`:53-56`), no trust gate. ✅ Exactly as described — the single chokepoint is real and unguarded.
- `workspaceSkillInstructionFragment` `:135-142`; `skillTool` `:66`; `skillReadTool` `:107`; byte-lock note `:130-134` (fragment appended, **not** woven into byte-locked `instruction-templates.ts`) — so Phase 2 wording edits won't break `instruction-baselines.ts`. ✅
- `skill-adapter.ts` — `adaptWorkspaceSkills` `:30`; `list` `:35-43`; `get` `:44-47` returns `{ name, content: skill.instructions }` (verbatim body — the injection vector); no delimiting today. ✅
- **Six** skill-carrying agents confirmed to the line: `develop-agent.ts` (:66-67), `qa-fix-agent.ts` (:79-80), `qa-story-agent.ts` (:85-86), `develop-task-agent.ts` (:45-46), `qa-fix-task-agent.ts` (:46-47), `qa-task-agent.ts` (:41-42). Review agents carry **no** skill tool. ✅ The 5→6 correction is real.
- ADRs 0001–0004 exist under `docs/architecture/decisions/`; the task's paraphrase of ADR 0001's "deterministic gate, not model trust" is faithful. ✅

### Agent C — Codebase implementation status: `not-started`

All five deliverables are unbuilt (`skillTrust` has zero hits outside the task doc). Genuinely greenfield relative to current code — the task cannot be scoped down.

---

## Findings

### Critical — none
### Important — none

### Optional (💡) — implementer notes carried into the task doc

1. **`skill-tools.spec.ts` does not exist yet.** The task's Files Summary already labels it "(new/extended)", which is correct, but the Testing Strategy phrasing ("Existing skill-tools specs … still pass") could read as if the spec file pre-exists. The only present specs are `skill-ops.spec.ts` and the `skill-tools.harness.ts` harness. → Clarified inline in §8.

2. **Harness IV1–IV3 currently assert the *opposite* boundary.** `skill-tools.harness.ts:115-145` locks in today's unconditional, un-delimited repo-skill behaviour. Phase 2/3 must **update** those assertions, not merely add new ones. → Noted inline in §8.

3. **Threading site for `skillTrust` should be confirmed at implementation time.** The requestContext seeding site (the sibling pattern is `file-edit-tools.ts` `resolveRunFilesystem` / the bind-sandbox step) and the exact e2e-live/dogfood scenario config files were not pinned down in the pre-pass. `instruction-baselines.ts` also lives under `pipeline/agents/`, not `pipeline/tools/`. → Noted inline in §7.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10 — all sections present; OKF frontmatter (`type`, `description`, `tags`) complete; tracker `#347` linked and verified.
- Technical Accuracy: 10/10 — every claim verified to the line; zero hallucinations.
- Implementation Clarity: 9/10 — four phased plan with per-phase risk; only the threading site needs confirmation during build.
- Consistency: 9/10 — one minor spec-existence wording nuance (optional #1).
- Risk Management: 9/10 — strong; explicitly scopes the runtime-isolation gap to sibling #350 and marks the fail-closed default as a deliberate breaking change.

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, no critical or important issues.

---

## Review Metadata

- **Reviewer:** develop-task pipeline (Step 2 review-task, auto-mode)
- **Review Date:** 2026-07-06
- **Task File:** `docs/tasks/task.77.workspace-skill-trust-boundary/task.77.workspace-skill-trust-boundary.md`
- **Architecture Docs Consulted:** ADR 0001/0003/0004; `skill-tools.ts`, `skill-adapter.ts`, six agent files (via pre-pass)
- **Pre-pass summary:** `.summaries/review2-prepass.json`
