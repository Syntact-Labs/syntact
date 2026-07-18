# Epic Review Report: Epic 14 — Pipeline Framework Extraction & Work-Item Descriptor

**Review Date**: 2026-06-13
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/epic.14.pipeline-framework-extraction.md`

---

## Executive Summary

**Overall Score**: 4.7 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 3
**Total Recommendations**: 4
**Story Writing Readiness**: ✅ Ready (after the M1 numbering normalization — a mechanical edit)
> **Implementation Status**: ✅ Critical/Major recommendations implemented — 2026-06-13 (M1 normalized to 14.x; `last_reviewed` set). Optional minors (m1–m3, Task 7 pointer) left as notes.

This is a well-formed brownfield extraction epic. Every quantitative claim it makes was verified
against the live codebase and matches **exactly** (183/189 `.ts` files under develop-story paths, 56
specs, 12 integration harnesses). The registry entry is accurate, `prd_source` resolves and is linked
in the body, the title uses the canonical `[Epic 14]` bracket form, and the references to ADR 0001's
invariants are factually correct. The single material issue is an internal story-numbering
inconsistency (`14.x` vs `1.x`), resolved during review in favour of global `14.x`.

---

## Score Card

| Dimension              | Score   | Notes                                                                                       |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5     | All brownfield (`create-epic`) sections present; frontmatter complete; bracket title; no required placeholders. |
| Registry Integrity     | 5/5     | Entry exists and matches title/domain/status/path; number unique; highest in registry.       |
| Architecture Alignment | 5/5     | NestJS/RN arch docs N/A (not present in this Mastra repo); ADR 0001 invariants referenced accurately; move-only refactor respects existing tool/helper-split conventions. |
| Scope Clarity          | 5/5     | Crystal-clear deliverables; explicit out-of-scope (develop-task deferred to prd.B/Epic 15); byte-equivalence success bar; 6-vs-3-story deviation justified. |
| Dependency Accuracy    | 4/5     | Schema A epic (no `blocked_by`, fine); forward refs to Epic 15 / prd.B are aspirational (not yet in registry); implicit dependency on Epics 6–13 output is satisfied (code shipped & verified). |
| Story Coverage         | 4/5     | All 6 deliverables map 1:1 to planned stories (no stories authored yet — correct for pre-story review); −1 for the numbering inconsistency that created cross-reference ambiguity (M1). |
| **Overall**            | **4.7/5** |                                                                                           |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Mixed story numbering (`14.x` vs `1.x`) within the epic

**Issue**: The same six stories are referenced under two numbering schemes. The Stories Overview
table and all section headers use `14.x` (`Story 14.6`, `Story 14.1`, …), but the **Execution order**
note and the **Architectural assumptions** prose use the relative `1.x` form. Task 7 has already
picked up the relative form ("Story **1.6**").
**Location**:
- `epic.14.pipeline-framework-extraction.md:64` — `1.6 ... → 1.1 (state) → 1.2 ... → 1.3 → 1.4 → 1.5`
- `epic.14.pipeline-framework-extraction.md:276-278` — "introduce the factory (1.4) … parameterize agents last (1.5)"
- `docs/tasks/task.7.adr-porting-map/task.7.adr-porting-map.md:26` — "Relationship to epic.14 Story **1.6**"
**Severity**: Major
**Recommendation**: **Decision captured — normalize to global `14.x` everywhere.** Edit the prose at
lines 64 and 276–278 so `1.6→14.6`, `1.1→14.1`, `1.2→14.2`, `1.3→14.3`, `1.4→14.4`, `1.5→14.5`.
Story files will be named `story.14.1.*` … `story.14.6.*`. As a follow-up (outside this epic file),
correct Task 7's "Story 1.6" → "Story 14.6" so the reciprocal pointer stays exact.
**Reference**: `docs/development/epic-registry.md:34` (registry id is Epic 14); Stories Overview table
and section headers already use `14.x`.

---

## Minor Issues / Suggestions

### m1 — Forward references to Epic 15 / prd.B are aspirational

**Issue**: The epic repeatedly cites "Epic 15 / prd.B" as the future develop-task pipeline (Epic Goal,
Stories Breakdown note, Story 14.6 AC). Neither exists yet — Epic 15 is absent from the registry, and
the remediation plan confirms "epic.15 → a develop-task PRD, which does not exist today".
**Location**: `epic.14.pipeline-framework-extraction.md:22, 71, 109`; `docs/development/epic-registry.md` (no Epic 15 row).
**Severity**: Minor
**Recommendation**: Acceptable as deliberate, documented deferral (confirmed in the PRD review report,
`prd.review.1.pipeline-framework.md:200-201`). Keep the "planned"/"deferred" framing; no fix required.
Optionally add "(planned; not yet created)" on first mention for reader clarity.

### m2 — Source finding F10 figure is stale in the remediation plan (not an epic defect)

**Issue**: The remediation plan's F10 row still reads "~83 source files" while the verified, corrected
figure is **183** — which the epic uses correctly. The plan's own change log already records the
"183 of 189" correction.
**Location**: `docs/development/pipeline-review-remediation-plan.md:101` ("~83") vs `:443` (correction to 183).
**Severity**: Minor (external to this epic)
**Recommendation**: The epic is accurate — no change here. Optionally fix `:101` to `~183` for
traceability when next editing the plan.

### m3 — Completion-Tracking placeholders

**Issue**: `**Started**: [Date]`, `**Completed**: [Date]`, `**Epic Progress**: [0%]` remain as
template placeholders.
**Location**: `epic.14.pipeline-framework-extraction.md:323-329`.
**Severity**: Minor
**Recommendation**: Expected and acceptable for a `📋 Planned` epic — these fill in as work starts.
No action required now.

---

## Conflict Analysis

### Registry Conflicts

**None.** Epic 14's registry entry (`epic-registry.md:34`) matches the file's title
("Pipeline Framework Extraction & Work-Item Descriptor"), domain (`development`), status
(`📋 Planned`), and path. The epic number is unique and is the highest in the registry. No title or
deliverable overlap with Epics 1–13 — Epic 14 *extracts a generic framework from* the develop-story
pipeline that Epics 6–13 build; it is a refactor of existing shipped code, not a re-build.

> **Informational (not a conflict, not Epic 14's responsibility):** Epics 6–13 are largely
> `📋 Planned` / `🔄 In Progress` in the registry, yet their output (the `developStoryWorkflow`, 56
> specs, 12 harnesses) is shipped and present in `src/mastra/`. Epic 14's premise — extracting
> *already-built, tested* code — therefore holds regardless of those epics' registry statuses. The
> registry status for Epics 6–13 appears stale relative to the codebase.

### Codebase Duplication

**No premature implementation.** `src/mastra/pipeline/` does **not** yet exist (correct — it is the
extraction target). The develop-story code that will be extracted is confirmed present under
`src/mastra/workspace/develop-story/` and `src/mastra/workflows/develop-story/`. `developStoryWorkflow`
is confirmed in `src/mastra/index.ts` and `src/mastra/workflows/develop-story/develop-story-workflow.ts`.

### Architecture Violations

**None found.** The NestJS/React-Native architecture docs referenced by the generic review-epic
skill (`.claude/backend-patterns.md`, `.claude/database-redis.md`, `docs/standards/naming-conventions.md`,
etc.) **do not exist in this repo** — it is a Mastra/TypeScript pipeline project, so those checks are
N/A. The relevant architecture authority is **ADR 0001**, and the epic's references to it are accurate:
- "all four ADR 0001 invariants" — ADR 0001 defines exactly **four** invariants (`adr.0001…md:52`). ✓
- "ADR 0001 inv 4" (story 14.2 IV3 commit/push re-entry; story 14.3 tracker idempotency) — inv 4 is
  "Every mutating side-effect is single-owned and idempotent on re-entry" with marker-keyed tracker
  upsert (`adr.0001…md:70-72`). ✓

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                 |
| -------------------------------------------- | ------ | --------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | N/A    | Not present — Mastra/TS project, not NestJS. Check inapplicable.       |
| `.claude/database-redis.md`                  | N/A    | Not present. Durable state is LibSQL (covered by ADR 0001 / CR2).      |
| `.claude/testing.md`                         | N/A    | Not present. Test policy is `node --experimental-strip-types`; epic restates type-strip-safe helper requirement (CR3). |
| `docs/architecture/routing-and-file-structure.md` | N/A | Not present (no Expo Router in this repo).                            |
| `docs/standards/naming-conventions.md`       | N/A    | Not present.                                                          |
| `docs/architecture/decisions/adr.0001…md`    | ✅     | Invariant count (4) and inv 4 semantics referenced accurately by the epic. |
| `docs/templates/epic-template.md`            | Absent | No template file in repo; epic conforms to the brownfield `create-epic` schema, which is internally consistent and complete. |

---

## Story Coverage Matrix

| Epic Deliverable                                            | Planned Story | Status                         |
| ---------------------------------------------------------- | ------------- | ------------------------------ |
| `pipeline/state` base schema + `.extend()`                 | 14.1          | ✅ Mapped (not yet authored)    |
| `pipeline/workspace` + `pipeline/tools` (move-only)        | 14.2          | ✅ Mapped (not yet authored)    |
| `pipeline/tracker` + `pipeline/gates` + `pipeline/loops`   | 14.3          | ✅ Mapped (not yet authored)    |
| `WorkItemDescriptor` + `createDevelopPipeline` factory     | 14.4          | ✅ Mapped (not yet authored)    |
| Parameterized agent instructions                           | 14.5          | ✅ Mapped (not yet authored)    |
| ADR 0002 skill-to-workflow porting map                     | 14.6          | ✅ Mapped (authored by Task 7)  |

No stories are authored yet — correct for a pre-story review. Every primary deliverable has exactly
one owning story.

---

## Mermaid Diagram Validation (Story Flow)

**Verdict: pass with notes.** The `flowchart LR` correctly shows the strict dependency chain
`14.1 → 14.2 → 14.3 → 14.4 → 14.5` and the doc-only `14.6 -.-> 14.4` (independent, informs the
factory). Node labels use the `14.x` form, consistent with the table. The diagram adds dependency
information beyond the table (sequencing + the dashed independence of 14.6), so it is not a verbatim
restatement — keep it. No syntax issues.

---

## Consistency Check

- Story count consistent across frontmatter (`estimated_stories: 6`), Stories Overview table (6 rows),
  Story Completion list (6 entries), and DoD ("All 6 stories"). ✅
- All Compatibility Requirements (CR1–CR4) and NFRs (NFR1/NFR2/NFR4/NFR5) are referenced consistently
  in the per-story Integration Verification blocks. ✅
- "Out of Scope" (develop-task descriptor) does not appear in any planned story. ✅
- **Only** inconsistency: story numbering `14.x` vs `1.x` (see M1).
- Split detection: `estimated_stories = 6` (≤ 8 threshold) with explicit justification + PRD-review
  confirmation that no split is needed. No split flagged. ✅

---

## Recommended Actions (Prioritised)

1. ✅ **[Major]** Normalize story numbering to global `14.x` in the epic prose — lines 64 and 276–278
   (`1.x → 14.x`). **Applied 2026-06-13.**
2. ⏭️ skipped — **[Minor follow-up, outside this epic file]** Correct Task 7's "Story 1.6" → "Story 14.6"
   (`task.7.adr-porting-map.md:26`). User chose to apply M1 + `last_reviewed` only; Task 7 left for a later pass.
3. ⏭️ skipped — **[Minor, optional]** Add "(planned; not yet created)" on first mention of Epic 15 / prd.B.
4. ⏭️ skipped — **[Minor, optional, external]** Fix the stale "~83" F10 figure in the remediation plan
   (`:101 → ~183`).

---

## User Decisions Captured

- **Output mode**: Co-located report.
- **Branch**: User elected to stay on `develop` (no feature branch created for review artifacts).
- **Story numbering (M1)**: Normalize to **global `14.x`** everywhere; story files will be
  `story.14.1.*` … `story.14.6.*`.

---

## Epic Split Recommendation

Not applicable. Six stories with a single, sequenced, move-only extraction scope; the develop-task
consumer is deliberately deferred to prd.B / Epic 15. Confirmed by the PRD review
(`prd.review.1.pipeline-framework.md:200-201`). No split needed.
