# Epic Review Report: Epic 15 — Develop-Task Pipeline (Second Work-Item Descriptor)

**Review Date**: 2026-06-13
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/epic.15.develop-task-pipeline.md`
**Review Branch**: `feature/epic.15.develop-task-pipeline`

---

## Executive Summary

**Overall Score**: 4.7 / 5.0 — **Excellent**
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 4
**Total Recommendations**: 4
**Story Writing Readiness**: ✅ Ready (stories are already drafted inline and well-formed; develop them only after epic.14 lands)
> **Implementation Status**: ✅ All actionable recommendations (M1–M3) implemented — 2026-06-13 (M4 is a no-action note)

This is an unusually well-grounded epic. Every codebase claim was verified true against the repo, and
every FR/NFR/CR it cites maps to a real, correctly-described requirement in the already-reviewed PRD. The
findings below are all minor and cosmetic; none block story development. The dominant reality — that
implementation is gated on epic.14 delivering the `createDevelopPipeline` factory — is correctly and
prominently disclosed by the epic itself.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                  |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------ |
| Template Compliance    | 4.5/5     | Brownfield `create-epic` structure; all required sections present, no placeholders. No explicit *Out of Scope* heading (scope bounded by "untouched/unmodified" language instead). |
| Registry Integrity     | 4.5/5     | Epic 15's own registry entry is accurate (title/status/domain match). Deduction is for the body's stale "epic.14 in progress" wording vs registry's "Planned". |
| Architecture Alignment | 5/5       | Descriptor-only, additive, reuses verified seams. `workspace-path-guard.isWritableRepoPath` already refuses `task.{id}.*` paths (verified). No new endpoints/services to conflict. |
| Scope Clarity          | 4.5/5     | Crystal-clear deliverables and per-axis differences; scope bounded by explicit "developStoryWorkflow untouched / contract consumed unmodified / escalate to epic.14". Would benefit from a named Out-of-Scope list. |
| Dependency Accuracy    | 4.5/5     | epic.14 dependency is real (verified: the abstraction does not exist yet) and correctly gated. Only the "in progress" wording is stale. |
| Story Coverage         | 5/5       | All 5 inline stories map to deliverables; every Success Criterion is covered by ≥1 story AC. |
| **Overall**            | **4.7/5** |                                                                                                        |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

None.

---

## Minor Issues / Suggestions

### M1 — Stale dependency-status wording: epic.14 "in progress" contradicts the registry

**Issue**: The prerequisite note states "This epic may be authored now **(epic.14 in progress)**", but
`docs/development/epic-registry.md` (line 34) lists Epic 14 as `📋 Planned`. User confirmed the registry is
authoritative: epic.14 is **not** yet in progress.
**Location**: `epic.15.develop-task-pipeline.md:62`
**Severity**: Minor
**Recommendation**: Change `(epic.14 in progress)` → `(epic.14 still 📋 Planned)` (or simply
`(epic.14 not yet started)`) so the gating reality is not understated.
**Reference**: `docs/development/epic-registry.md:34`

### M2 — No explicit "Out of Scope" section

**Issue**: The brownfield `create-epic` structure does not mandate an Out-of-Scope heading, and this epic
bounds scope effectively through "developStoryWorkflow is **untouched**", "contract consumed
**unmodified**", and "any genuine gap is escalated to epic.14, not patched locally". But there is no single
place a reader can see the exclusions enumerated.
**Location**: `epic.15.develop-task-pipeline.md` — Enhancement Details (lines 44–58)
**Severity**: Minor
**Recommendation**: Add a short **Out of Scope** bullet list, e.g.: (a) no modification to the epic.14
`pipeline/` layer or `WorkItemDescriptor` contract (gaps escalated, not patched); (b) no change to
`developStoryWorkflow` or `developStoryStateSchema`; (c) no new external dependency; (d) no tracker-adapter
transport changes (linkage policy only).
**Reference**: `docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md` (CR1/CR4 already
state these — the epic can mirror them as explicit exclusions).

### M3 — Source PRD link is an absolute GitHub URL pinned to `develop`

**Issue**: The body's **Source PRD** link points to
`https://github.com/Gamaroff/syntact/blob/develop/docs/.../prd.develop-task-workflow.md`. The `prd_source`
frontmatter field correctly uses the repo-relative path. The absolute `blob/develop/...` URL can rot if the
file moves or the default branch changes, and it doesn't resolve for local/offline readers.
**Location**: `epic.15.develop-task-pipeline.md:27`
**Severity**: Minor (cosmetic)
**Recommendation**: Either keep the GitHub link **and** add a repo-relative markdown link
(`[prd.develop-task-workflow.md](../../prd.develop-task-workflow.md)`), or replace it with the relative
link. The frontmatter `prd_source` is already correct, so this is body-text consistency only.
**Reference**: `prd_source` frontmatter (line 10) holds the canonical relative path.

### M4 — Mermaid Story-Flow diagram has no `mermaid-architect` metadata header

**Issue**: The Story Flow `flowchart LR` is valid, adds genuine information beyond the Stories table
(parallel 15.1–15.3 tracks converging on 15.4, hard `epic.14 →` prerequisite edges), and every node maps to
a real story — so it earns its place. It lacks the `<!-- mermaid-architect: ... -->` metadata header.
**Location**: `epic.15.develop-task-pipeline.md:161–180`
**Severity**: Minor (by design)
**Recommendation**: No action required. The sibling `prd.pipeline-framework` and the PRD review both
deliberately omitted the metadata header for precedent consistency (see PRD change log, 2026-06-13). Noted
for completeness only.
**Reference**: PRD change log entry "Skipped (optional): Mermaid metadata header — left to match sibling
`prd.pipeline-framework` precedent."

---

## Conflict Analysis

### Registry Conflicts

No scope or numbering conflicts. Epic 15's registry entry (line 35: "Develop-Task Pipeline (Second
Work-Item Descriptor) | development | 📋 Planned") matches the epic file's title, domain, and status. Epic
number 15 is unique. The single declared dependency — epic.14 — exists in the registry (line 34). The only
registry-related issue is the body's stale "in progress" descriptor for epic.14 (M1).

### Codebase Duplication

No duplication. The epic builds **new** code under `pipelines/develop-task/` (verified absent today) and
explicitly reuses the existing develop-story seams unmodified. Verified against the repo:

- `developStoryWorkflow` → `src/mastra/workflows/develop-story/develop-story-workflow.ts` (exists; untouched by this epic)
- `resolve-story-step.ts` → `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` (exists; mirrored, not modified)
- `resumeDevelopStoryRun` → `src/mastra/workspace/develop-story/resume-run.ts` (exists; mirrored by new `resume-run.ts`)
- `workspace-path-guard.isWritableRepoPath` → `src/mastra/tools/develop-story/workspace-path-guard.ts` (exists; **already** refuses `task.{id}.*` paths via `TASK_DOC_RE` — confirms the epic's FR6/CR4 "no guard code added" claim)
- Tracker adapters → `src/mastra/tools/develop-story/tracker/{github,jira,bitbucket}-adapter.ts` (+ specs; reused unmodified)
- Composition root → `src/mastra/index.ts` (registers `developStoryWorkflow`; epic adds `developTaskWorkflow` additively)

**The epic.14 abstraction does NOT exist yet** — `createDevelopPipeline`, `WorkItemDescriptor`,
`pipelineStateSchema`, and any top-level `pipeline/` / `pipelines/` layout were searched for and **not
found**. This is exactly as the epic states: it is authored against a contract epic.14 must first deliver.
Not a defect — the prerequisite is correctly disclosed.

### Architecture Violations

None found. The enhancement is descriptor-only and additive; naming (`task.{id}.*`,
`feature/task.{id}.{name}`, branch-from/PR-into `develop`) is consistent with existing conventions and the
`/develop-task` skill. No platform-separation, routing, or endpoint concerns apply (no API/UI surface).

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                       |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | ✅     | No new endpoints/controllers; descriptor-only. Tool/pure-helper split asserted (CR3).        |
| `.claude/database-redis.md`                  | ✅     | No DB/Redis changes — same LibSQL state store + DuckDB spans (Compatibility Requirements).    |
| `.claude/testing.md`                         | ✅     | Co-located `*.spec.ts` mandated per task-specific unit; 56 specs + 12 harnesses as regression oracle. Count verified exact. |
| `docs/architecture/routing-and-file-structure.md` | ✅ | N/A to this epic (no Expo routing surface); file layout follows existing `develop-story/` precedent. |
| `docs/standards/naming-conventions.md`       | ✅     | `task.{id}.*` / `feature/task.{id}.{name}` kebab + DOTS conventions consistent.               |

---

## Story Coverage Matrix

| Epic Deliverable (Enhancement axis)                              | Story              | Status      |
| --------------------------------------------------------------- | ------------------ | ----------- |
| Task-extended pipeline state (`developTaskStateSchema` via `.extend()`) | story 15.1   | ✅ Covered  |
| Task resolve (`docs/tasks/` + registry) + branch-from-`develop`  | story 15.2         | ✅ Covered  |
| `task.{id}.*` artifact naming + standalone tracker linkage       | story 15.3         | ✅ Covered  |
| Agent fragments + descriptor assembly + factory wiring + registration + cold-resume | story 15.4 | ✅ Covered  |
| Dogfood end-to-end proof (real task) + new harness               | story 15.5         | ✅ Covered  |

All five deliverables map to a story; all stories are in user-story format with Given/When/Then ACs plus a
per-story Integration Verification (IV) clause. No unmapped deliverables, no scope creep.

*Note*: stories are drafted **inline** in the epic; no separate `story.*.md` files exist yet, so Step 5
(existing-story drift) is N/A.

---

## Consistency Check

- **`estimated_stories` (5) vs stories defined (5)**: ✅ consistent.
- **Deliverables → stories**: ✅ every primary deliverable maps to exactly one story.
- **Success Criteria → story ACs**: ✅ run/resume, dogfood, 56+12 unchanged, `tsc --noEmit` clean all appear as story ACs/IVs.
- **Out of Scope vs stories**: ✅ no story implements an excluded item (the "untouched/unmodified" boundaries hold across all 5 stories).
- **Risk coverage**: ✅ Primary Risk (contract insufficiency) is mitigated by the NFR7 escalation discipline, which Story 15.4's AC explicitly carries.
- **Frontmatter Schema A consistency**: ✅ uses `depends_on` + `estimated_stories` (no `blocked_by`/`estimated_sprints`), internally consistent.
- **Title format**: ✅ H1 uses canonical bracket form `[Epic 15] …`; `title` frontmatter carries no `Epic N:` colon prefix.
- **`prd_source` resolves**: ✅ `docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md` exists.

---

## Recommended Actions (Prioritised)

1. ✅ **(Minor)** Fix the stale epic.14 status wording — `(epic.14 in progress)` → `(epic.14 still 📋 Planned)`. *[M1 — applied 2026-06-13]*
2. ✅ **(Minor)** Add an explicit **Out of Scope** bullet list to the Enhancement Details section. *[M2 — applied 2026-06-13]*
3. ✅ **(Minor)** Add a repo-relative markdown link to the PRD alongside the absolute GitHub URL. *[M3 — applied 2026-06-13]*
4. ⏭️ **(Minor, no action)** Mermaid metadata header intentionally omitted to match sibling precedent — noted only. *[M4 — no action by design]*

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).
- **Epic 14 status discrepancy**: Registry is authoritative — epic.14 is `📋 Planned`, not "in progress". The epic body's "in progress" wording is to be flagged as stale (→ M1).

---

## Epic Split Recommendation

Not needed. `estimated_stories` = 5 (≤ 8 threshold), single feature domain (the develop-task pipeline),
shared infrastructure, no `estimated_sprints` overrun. Scope is appropriately sized for one epic.

---

## Verdict

✅ **Ready for story development** — pending epic.14 delivering the `createDevelopPipeline` factory,
`WorkItemDescriptor` contract, and `pipeline/` layer. The four minor recommendations are polish, not
blockers; apply M1–M3 at convenience.
