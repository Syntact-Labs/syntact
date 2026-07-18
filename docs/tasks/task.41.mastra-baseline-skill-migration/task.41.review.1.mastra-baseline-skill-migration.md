# Task Review Report: Task 41 — Migrate develop/QA-relevant skills into the Mastra baseline skill set

> **⚠️ Historical — superseded 2026-07-01.** This report reviewed the *skill-migration* approach
> (copy 15 skills into the baseline), which was **cancelled** when task.41 was re-scoped as a
> triage decision (baseline stays minimal) per ADR 0003/0004. Retained for lineage; the findings
> below apply to the abandoned migration plan, not the current task. See
> `task.41.mastra-baseline-skill-migration.md`.

**Reviewed:** 2026-07-01
**Review Depth:** Standard (with thorough codebase verification via 2 pre-pass agents)
**Task Status:** planned
**Overall Assessment:** GOOD (one critical factual error; resolvable via documentation edits)

> **Implementation Status**: ✅ All critical + important recommendations implemented in `task.41.mastra-baseline-skill-migration.md` and `task.41.plan.mastra-baseline-skill-migration.md` — 2026-07-01. (`code-smell-validator` excluded; 16→15 / 17→16 counts cascaded; develop-agent path fixed; `resources/`+`LICENSE.txt` copy scope added; registry 42→64 corrected.) Post-fix readiness: 9/10 — READY TO IMPLEMENT.

---

## Executive Summary

Task.41 is a well-structured, near-mechanical content-migration task: copy a curated set of develop/QA-relevant implementation skills from `.agents/skills/` into the host-resident Mastra baseline at `src/mastra/skills/`, add `version` frontmatter, update the README, and verify discovery. The infrastructure it builds on (task.28 per-run discovery, task.29 baseline provider) was verified to exist exactly as described, and 15 of the 16 named skills fully satisfy the task's stated premise (present, `name`+`description` match, `version` genuinely absent, zero harness coupling).

The task's **single most important claim** — that all source skills contain "zero Claude Code harness coupling" and can be copied verbatim — is **false for one skill (`code-smell-validator`)**, which embeds Claude Code sub-agent orchestration (8 references, including its frontmatter description). Per user decision, `code-smell-validator` is **excluded** (16→15), which cleanly resolves the issue but requires cascading count/scope corrections throughout the doc and plan. Four smaller inaccuracies (a wrong file path, an unaccounted-for `resources/` subdir, an extra `license` frontmatter field, and a stale registry number) round out the findings.

**Critical Issues:** 1 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered (output format; code-smell-validator handling)
**Implementation Readiness:** 7/10 (→ 9/10 after the documented fixes are applied)
**Recommendation:** NEEDS REVISION — apply the count/scope/path corrections, then READY TO IMPLEMENT.

---

## User Decisions & Clarifications

### Q1 (Output Format): Comprehensive report
- **User Decision:** Comprehensive report saved to this file.

### Q2 (code-smell-validator handling): Exclude it (16→15)
- **User Decision:** Drop `code-smell-validator` from the migration set. Its core workflow ("marshal `generalist` sub-agents for parallel scanning") is inoperable in the Mastra runtime, which has no subagent-spawning mechanism.
- **Impact:** All counts change (16→15 skills; 17→16 total baseline). Scope's "no harness-isms to strip / verbatim" statement must be corrected to record the exclusion and its reason. The Generic code-quality group drops from 4 to 3. The Testing Strategy `readSkillFile` example (which used `code-smell-validator`) must point at a different skill.

---

## Verification Method

Two read-only Explore agents verified every concrete claim against the codebase:
- **Agent B (infrastructure + source skills):** confirmed provider wiring, dedup/precedence, packaging, agent tool surface, and per-skill frontmatter for all 16.
- **Agent C (already-implemented scan):** confirmed the task is not started, the README scaffolding + registry row + harness/specs exist, and there is no prior migration attempt.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References). Co-located plan file present.
- Filename follows `task.{id}.{descriptive-name}.md` (dots as separators, hyphens within name). ✅
- Frontmatter (`id`, `title`, `status`, `category`, `priority`, `created`, `estimated_effort_hours`) matches the established project convention (verified against `task.34`). The generic OKF `type:`/`description` frontmatter fields are **not** used by this project's task convention — **not flagged**.
- No unfilled placeholders / TBD markers.
- Tracker linkage: no `github_issue`/`jira_key` in frontmatter (see §2 Important #4).

---

## 2. Technical Accuracy (Anti-Hallucination)

**Status:** ISSUES FOUND — 1 critical, 3 important. Infrastructure claims otherwise fully accurate.

### Confirmed accurate
- `resolveRunSkills` returns `[...repo, baseline]` (`skill-tools.ts:56`). ✅
- `listSkills` de-dupes by name, first (repo) provider wins (`skill-ops.ts:57–64`). ✅
- `skill-baseline.ts` `resolveBaselineDir()` + `SYNTACT_SKILL_BASELINE_DIR`; baseline root `src/mastra/skills/`. ✅
- `scripts/copy-baseline-skills.ts` wired as `postbuild` (`package.json:36`); copies baseline → `.mastra/output/skills/`. ✅
- Develop/QA agent has skill tools + workspace file tools and **no git tools**. ✅ (path caveat below)
- Baseline currently holds only `repo-conventions` (+ README). ✅
- All 16 source dirs exist; every one has `name` matching its dir + `description`, and every one **lacks `version`**. ✅

### 🚨 Critical
- **`code-smell-validator` violates the "zero harness coupling / copy verbatim" premise.**
  - **Location:** Technical Background (line 56: "contain **zero** Claude Code harness coupling"); Scope › Out of Scope (line 94: "the scan found no harness-isms to strip; content is copied verbatim"); Files Summary (line 140, item 1).
  - **Evidence:** 8 `sub-agent` references in `.agents/skills/code-smell-validator/SKILL.md`, including the frontmatter `description` ("It utilizes sub-agents for parallel scanning…", line 3) and repeated body instructions to "marshal `generalist` sub-agents for parallel scanning" (lines 43, 44, 63, 65, 66, 123, 126, 127). The Mastra develop/QA agent cannot spawn sub-agents, so the skill's core workflow is inoperable and the copied content would instruct the agent to do something impossible.
  - **Resolution (per Q2):** exclude `code-smell-validator` (16→15). Apply the cascading corrections in §Recommendations.

### ⚠️ Important
1. **Wrong file path.** Technical Background (line 55) cites `develop-agent.ts:55-67`, and References imply `src/mastra/agents/develop-agent.ts`. Actual path: **`src/mastra/agents/develop-story/develop-agent.ts`** (verified: the flat path does not exist; line range ~55-68 is accurate).
2. **`resources/` subdir unaccounted for.** `nestjs-debug` and `react-native-debug` each carry a `resources/` directory in addition to `references/`. Phase 1 (line 110) and Files Summary (line 137) enumerate only "`SKILL.md` + `references/`/`scripts/`". The `cp -R` in the plan copies whole directories (so the files come across), **but** Phase 4's grep-based verification only checks for `references/`, so a missing `resources/` would go undetected. Broaden the copy/verify wording to "the whole directory (incl. `resources/` and any bundled files)".
3. **`offline-first-enforcer` extra frontmatter + bundled file.** Its frontmatter carries a `license: Complete terms in LICENSE.txt` field (implying a bundled `LICENSE.txt`). Phase 2's "insert `version`, leave `name`/`description` unchanged" doesn't anticipate the extra field, and the copy plan doesn't mention `LICENSE.txt`. Note it so the developer preserves both.
4. **No tracker issue linked.** Frontmatter has no `github_issue`. Not blocking (dedup + create is offered at sync time), but flag so it is created/linked before or during development.

### 💡 Optional
- **A4 provider shape (informational).** `getBaselineSkillProvider()` returns a `Promise<SkillProvider>` (must be `await`ed) and the provider also exposes `has()` alongside `list()/get()/readFile()`. The plan's discovery pseudocode already awaits correctly; the doc's shorthand `getBaselineSkillProvider().list()` (Success Criteria line 191) is fine as prose. No change required.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE — phases are specific, risk-rated, and actionable. Only the count/scope corrections above are needed. The plan file mirrors the task and needs the same edits (skill table, `cp` loop, discovery check `expect 17`→`16` and `code-smell-validator` example, next-available number).

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND — count consistency only.

- The number **16** (and derived **17**) appears in the Overview, Motivation, Technical Background, Scope, Mermaid, all five phases, Files Summary, Testing Strategy, Success Criteria, and Progress Tracking. Excluding one skill requires updating **every** occurrence to **15** (and **17→16**) in both the task and plan files. This is the bulk of the fix work — mechanical but easy to miss an instance.
- **Registry staleness (⚠️ Important):** Phase 5 (line 131) and the plan (line 93) state "**Next Available Task Number** is already `42`". The live registry value is **64** (`docs/tasks/task-registry.md:7`). The task.41 row already exists (status `📋 Planned`), so Phase 5's real remaining work is just "flip status + `npm run sync-registry`" — there is **no** next-available bump to perform (Files Summary line 162's "next-available bump" is misleading). Correct the number and the wording.
- Testing Strategy, Success Criteria, and Risk sections are otherwise well aligned with the deliverables.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE — among the stronger parts of the doc.

- Risks are correctly rated Low (additive, filesystem-based discovery, repo-override precedence).
- Rollback is realistic and layered: `git revert` the migration commit, or the operational off-switch `SYNTACT_SKILL_BASELINE_DIR=` (empty), plus per-skill partial rollback and in-place forward fix. Verified the off-switch exists.
- **Minor addition worth noting:** the `code-smell-validator` exclusion is itself a de-risking action (removes the one skill whose content would mislead the agent). Risk item #3 ("stack-specific noise") already covers advisory-only framing.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. **Exclude `code-smell-validator` and correct the premise.** Remove it from the skill list (Files Summary item 1; plan skill table + `cp` loop). Rewrite Technical Background line 56 and Scope line 94 to state that the source scan found harness coupling in `code-smell-validator` (sub-agent orchestration) and it was therefore excluded — the remaining **15** skills are verbatim-clean. Update the Overview/Motivation/deliverables prose accordingly.

### Should Fix (Important) — 4
2. **Cascade the counts:** every `16 → 15` and `17 → 16` across both task and plan files (Overview, Motivation, Technical Background, Scope, Mermaid, Phases 1–4, Files Summary group header "Generic code-quality (4)"→"(3)", Testing Strategy, Success Criteria, Progress Tracking).
3. **Fix the develop-agent path** → `src/mastra/agents/develop-story/develop-agent.ts` (Technical Background line 55; References line 258 area if applicable).
4. **Broaden copy/verify scope for whole directories** — mention `resources/` (nestjs-debug, react-native-debug) and bundled files; make Phase 4's spot-check verify `resources/` resolves via `readSkillFile`, not just `references/`.
5. **Note `offline-first-enforcer`'s `license` field + `LICENSE.txt`** in Phase 2 / Files Summary so both are preserved on copy.
6. **Correct registry staleness** — "Next Available Task Number is already `42`" → `64`; reword Phase 5 / Files Summary to "flip status + `sync-registry` (row already seeded; no next-available bump)".
7. **(Tracker)** Create/link a `github_issue` for task.41 before development.
8. **Change the Testing Strategy `readSkillFile` example** from `code-smell-validator` to a retained skill with `references/` (e.g. `platform-separation-validator` or `nestjs-debug`).

### Consider (Optional) — 2
9. Leave the `getBaselineSkillProvider()` prose as-is (already correct); no action.
10. Optionally add a one-line note in Scope that `code-smell-validator` may be re-added later if/when a Mastra-side parallel-scan mechanism exists — records the deferral intent.

---

## Implementation Readiness Assessment

**Score:** 7/10 (→ 9/10 after fixes)

- Template Compliance: 10/10
- Technical Accuracy: 6/10 (one false central claim + one wrong path; everything else verified accurate)
- Implementation Clarity: 8/10 (clear, but the exclusion ripples through many count references)
- Consistency: 6/10 (count consistency + stale registry number)
- Risk Management: 9/10

**Confidence Level:** High (after the count/scope/path corrections — the work is genuinely near-mechanical and the infrastructure is proven).

**Recommendation:** ⚠️ **NEEDS REVISION** → then READY TO IMPLEMENT.

**Justification:** The design is sound and the infrastructure is verified; the only blocker is documentation accuracy — a false "verbatim" premise (resolved by excluding `code-smell-validator`) plus cascading count corrections and four small fixes. None require rework of the approach.

---

## Next Steps

1. Apply the Must-Fix + Should-Fix edits to both `task.41.mastra-baseline-skill-migration.md` and `task.41.plan.mastra-baseline-skill-migration.md`.
2. Create/link the GitHub issue.
3. Flip status to `Ready for Development` and proceed with `/develop-task` (or `/develop`).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standard depth + 2 verification agents)
- **Review Date:** 2026-07-01
- **Task File:** `docs/tasks/task.41.mastra-baseline-skill-migration/task.41.mastra-baseline-skill-migration.md`
- **Plan File:** `docs/tasks/task.41.mastra-baseline-skill-migration/task.41.plan.mastra-baseline-skill-migration.md`
- **Codebase artifacts consulted:** `skill-tools.ts`, `skill-ops.ts`, `skill-baseline.ts`, `copy-baseline-skills.ts`, `develop-story/develop-agent.ts`, `src/mastra/skills/` (README + repo-conventions), all 16 `.agents/skills/<name>/`, `docs/tasks/task-registry.md`.
</content>
</invoke>
