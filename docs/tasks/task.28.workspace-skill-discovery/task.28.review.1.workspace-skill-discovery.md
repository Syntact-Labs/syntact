# Task Review Report: Task 28 — Per-Run Workspace Skill Discovery

**Reviewed:** 2026-06-21
**Review Depth:** Thorough
**Task Status:** planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 6 recommendations implemented (4 Important + 2 Optional) — 2026-06-21

---

## Executive Summary

Task 28 is a well-scoped, architecturally consistent additive change that gives the develop/qa-fix
agents skill-discovery over a target repo's `.agents/skills/`. The core technical claim — that Mastra's
`Workspace` exposes a `skills` capability the hand-rolled tools can resolve off `requestContext` — was
**verified against the installed `@mastra/core@1.43.0`** and is correct, not hallucinated. Findings are
precision gaps where the plan's assumed shapes diverge slightly from the real Mastra API, plus two stale
factual references. No blockers.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (after applying the Important fixes below)

---

## User Decisions & Clarifications

### Q1 — Review output format
- **Decision:** Comprehensive report (this file).

### Q2 — `skillSearchTool` behaviour without a search engine
- **Decision:** **Defer `skillSearchTool` to Task 29.** Task 28 ships only `skillTool` (list/get) and
  `skillReadTool` (read). Real search (with a configured engine) lands alongside the baseline layer in Task 29.
- **Impact:** Removes the third tool throughout the task; drops `searchSkills` from the Task-28 ops/spec
  and the harness search assertion. Avoids shipping a `workspace.skills.search()` call that would return
  empty / throw with no engine configured.

### Q3 — `skillReadTool` read scope
- **Decision:** **Text only (references + scripts).** `readFile` dispatches by path prefix to
  `getReference` / `getScript` (both return `string`). Binary assets (`getAsset` → `Buffer`) are deferred.
- **Impact:** `SkillProvider.readFile(skill, relPath): Promise<string | null>` stays string-typed and honest;
  no base64 encoding needed in this task.

---

## Verification Log (what was checked against live code/deps)

| Claim in task/plan | Source | Verdict |
|---|---|---|
| `Workspace` accepts `skills: ['.agents/skills']` | `@mastra/core/dist/workspace/workspace.d.ts:295` (`skills?: SkillsResolver`) | ✅ accurate |
| `get skills(): WorkspaceSkills \| undefined`; undefined only when no paths configured | `workspace.d.ts:574` | ✅ accurate |
| `WorkspaceSkills` exposes `list/get/has/refresh/search` | `skills/types.d.ts`, `skills/workspace-skills.d.ts` | ✅ accurate |
| `@mastra/core@^1.43.0` installed | `node_modules/@mastra/core` = `1.43.0` | ✅ accurate |
| `createRunWorkspace` is the single construction site, no `skills` today | `workspace.ts:52` | ✅ accurate |
| `bind-sandbox-step` does `createRunWorkspace → init → requestContext.set('workspace')` | `pipeline/workspace/steps/bind-sandbox-step.ts` | ✅ accurate (path is `workspace/steps/`, not top-level `steps/`) |
| File-edit tools resolve `requestContext.get('workspace')` | `pipeline/tools/file-edit-tools.ts:37` | ✅ accurate |
| Agents list tools statically; no `workspace:` property | `develop-agent.ts:46`, `qa-fix-agent.ts:66` | ✅ accurate |
| `file-edit-ops.ts` is type-strip-safe | imports `@mastra/core` **as `import type` only** (erased at runtime) | ⚠️ see I4 |
| Plan "mirror `file-edit-tools.harness.ts`" | no `*.harness.ts` exists in `pipeline/tools/` | ⚠️ see I3 |
| Phase 5 "replace the 'intentionally no skills dir' note" | no such note exists in `dogfood-test-repo.md` | ⚠️ see I1 |

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan,
Progress Tracking, References). Filename follows `task.28.workspace-skill-discovery.md` convention.
Frontmatter complete (`id`, `title`, `status`, `category`, `priority`, `created`,
`estimated_effort_hours: 8`). No placeholders/TBDs.

**Tracker linkage:** ⚠️ No `github_issue:` / `jira_key:` in frontmatter (Important — see I5). Co-located plan,
QA-artifact stubs, and follow-on (Task 29) references all present.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

The Mastra workspace-skills API is real and matches the task's description. The constructor option, the
getter, and the `WorkspaceSkills` method set were all confirmed in the installed `1.43.0` type
definitions. The one place the task is *imprecise* (not wrong) is the skill content shape — see I2.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (minor)

Phases are concrete with explicit files, risk levels, and checkboxes. The gaps are the API-shape
mismatches captured below, all resolved by the user decisions and applied as fixes.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after `skillSearchTool` deferral applied)

Deferring the search tool requires consistent removal across Overview, Deliverables, Target Architecture,
Scope, Phases 1/3/4, Testing, and Success Criteria so the doc doesn't say "three tools" in one place and
"two" in another. Applied in Step 8.5.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Four Low risks identified with mitigations; rollback is realistic (revert the two agent registrations →
agents run exactly as before; config + new files are inert without registration). The deferral of
`skillSearchTool` further shrinks surface area.

---

## Findings

### Important

**I1 — Phase 5 instructs replacing a note that does not exist.**
- **Location:** Task §Implementation Plan Phase 5 (line ~135); Plan Phase 5 (line ~119).
- **Issue:** Both say "Replace the 'intentionally no `.skills/`/`.claude/skills/`' note". `docs/development/dogfood-test-repo.md`
  exists but contains no such note (grepped repo-wide).
- **Fix:** Change "Replace … note" → "Add an opt-in `.agents/skills/` convention section". (Applied.)

**I2 — Skill content field is `instructions`, not `content`.**
- **Location:** Plan §Phase 1 `SkillProvider.get(): {name, content}`; Plan §Phase 3 "get→get".
- **Issue:** Mastra's `Skill` type carries the SKILL.md body as `instructions: string` (plus `references`/`scripts`/`assets`
  as `string[]` path lists and `source`). The adapter must map `skill.instructions → content`. "get→get" understates this.
- **Fix:** Note the `instructions → content` mapping in the adapter description so the implementer doesn't reach for `.content`/`.body`. (Applied.)

**I3 — `skillReadTool` read scope corrected to references + scripts (text only).**
- **Location:** Task §Target Architecture, §Phase 3; Plan §Phase 1/§Phase 3 `readFile`.
- **Issue:** Mastra exposes three typed accessors — `getReference`/`getScript` (`string`) and `getAsset` (`Buffer`) — plus
  `listReferences/Scripts/Assets`. A single string-returning `readFile` can't faithfully carry binary assets.
- **Decision (Q3):** Text only — dispatch by path prefix to `getReference`/`getScript`; defer assets.
- **Fix:** Update read-scope language to "references/ + scripts/ (text)"; drop "assets" from the read tool's surface; note `getAsset` deferred. (Applied.)

**I4 — `skillSearchTool` deferred to Task 29.**
- **Location:** everywhere the task says "three tools" / lists `skillSearchTool` / asserts search.
- **Issue:** `WorkspaceSkills.search()` is backed by an optional `searchEngine` that `createRunWorkspace` will not configure
  (BM25/vector are explicitly out of scope). With no engine, `.search()` returns empty or throws — an unguarded happy-path assumption.
- **Decision (Q2):** Defer the whole tool to Task 29.
- **Fix:** Remove `skillSearchTool` and `searchSkills` from Task 28's deliverables, architecture, phases, harness, and success
  criteria; add it to Out of Scope → Task 29. (Applied.)

**I5 — No tracker issue linked.**
- **Location:** frontmatter.
- **Issue:** Neither `github_issue:` nor `jira_key:` present. PM tooling can't track this task.
- **Fix:** Offered separately — not auto-created (no remote write without explicit opt-in). Run `/sync-github-task` or `/sync-jira-task` when ready.

### Optional

**I6 — Code-Quality criterion "imports no @mastra/core" vs the template.**
- The template `file-edit-ops.ts` *does* import `@mastra/core` — but as `import type` only (erased at runtime, strip-types-safe).
  Task 28's `skill-ops.ts` defines its own `SkillProvider`/`SkillSummary` contract, so it can genuinely avoid even a type import —
  the criterion is achievable as written. Recommend phrasing it "no *runtime* `@mastra/core` import (a type-only import is acceptable, as in `file-edit-ops.ts`)" to avoid a false-positive review flag later. (Applied as a clarifying parenthetical.)

**I7 — Plan's "mirror `file-edit-tools.harness.ts`" names a non-existent file.**
- No `*.harness.ts` exists under `pipeline/tools/`. The harness *mechanism* (`npm run harness` → `node --import tsx --test "src/**/*.harness.ts"`)
  and many precedents elsewhere (`qa-loop-body-step.harness.ts`, `gateway-smoke.harness.ts`, …) are real.
- **Fix:** Point the reference at an existing harness pattern rather than the missing file. (Applied.)

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 4
1. I4 — Remove `skillSearchTool`/`searchSkills` from Task 28; add to Out of Scope → Task 29. _(Q2)_
2. I3 — Constrain `skillReadTool` to references + scripts (text); defer assets. _(Q3)_
3. I1 — Phase 5: "Add" the `.agents/skills/` convention (no existing note to replace).
4. I2 — Document the `Skill.instructions → content` adapter mapping.

### Consider (Optional) — 2
1. I6 — Clarify the type-strip Code-Quality criterion ("no runtime import; type-only OK").
2. I7 — Fix the harness reference to an existing `*.harness.ts`.

(I5 — tracker linkage — left to the user to opt into via `/sync-*-task`.)

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 9/10 (core API verified; minor shape imprecisions)
- Implementation Clarity: 8/10
- Consistency: 7/10 (pre-deferral "three tools" language; fixed)
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ READY TO IMPLEMENT once the four Important fixes are applied (all applied in Step 8.5).

---

## Next Steps

1. Apply the Important fixes (done in Step 8.5).
2. Optionally link a tracker issue (`/sync-github-task` or `/sync-jira-task`).
3. Proceed to `/develop-task docs/tasks/task.28.workspace-skill-discovery/task.28.workspace-skill-discovery.md`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, thorough)
- **Review Date:** 2026-06-21
- **Task File:** docs/tasks/task.28.workspace-skill-discovery/task.28.workspace-skill-discovery.md
- **Deps/Docs Consulted:** `@mastra/core@1.43.0` (`dist/workspace/workspace.d.ts`, `dist/workspace/skills/{types,workspace-skills}.d.ts`), `workspace.ts`, `bind-sandbox-step.ts`, `file-edit-{tools,ops}.ts`, `develop-agent.ts`, `qa-fix-agent.ts`, `dogfood-test-repo.md`, `package.json`
