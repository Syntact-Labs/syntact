# Epic Review Report: Epic 2 — Composite Storage

**Review Date**: 2026-06-01
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `epic.2.composite-storage.md`

---

## Executive Summary

**Overall Score**: 4.3 / 5.0 — Good
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 4
**Total Recommendations**: 5
**Story Writing Readiness**: ⚠️ Fix First (minor, mechanical — frontmatter + two small sections; no scope rework)

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-01

This epic is well-scoped, architecturally faithful, and genuinely additive. It is the second layer
on the green Epic 1 foundation and maps 1:1 to the parent PRD's Epic 2 (FR12). All findings are
structural/consistency gaps against the already-reviewed Epic 1 exemplar — none touch scope or
correctness.

---

## Score Card

| Dimension              | Score   | Notes                                                                                              |
| ---------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| Template Compliance    | 4/5     | All body sections present; frontmatter missing `dependencies` + `completion_percentage`; no `Story Flow` section that the Epic 1 exemplar has. |
| Registry Integrity     | 5/5     | Registry entry accurate and current (title, domain, status, location all match).                   |
| Architecture Alignment | 5/5     | Fully consistent with `tech-stack.md` / `source-tree.md`; correctly defers version reconcile to Epic 5. |
| Scope Clarity          | 4/5     | Crystal-clear deliverables; no explicit Out-of-Scope boundary vs Epic 3 (observability exporters). |
| Dependency Accuracy    | 3/5     | Hard dependency on Epic 1 is prose-only, not encoded in frontmatter `dependencies`.                |
| Story Coverage         | 5/5     | Both deliverables mapped to stories (2.1, 2.2); matches the PRD verbatim.                           |
| **Overall**            | **4.3/5** |                                                                                                  |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Hard dependency on Epic 1 not encoded in frontmatter

**Issue**: The epic body states repeatedly that Composite Storage is "layered additively onto the green
Epic 1 foundation" (Epic Goal, Epic Description), yet the YAML frontmatter has no `dependencies` field.
The already-reviewed Epic 1 established the convention (`dependencies: []`). Without the field, the
Epic 1 → Epic 2 sequencing is not machine-readable and is inconsistent with the sibling exemplar.
**Location**: `epic.2.composite-storage.md` — YAML frontmatter (lines 1–11)
**Severity**: Major
**Recommendation**: Add `dependencies: [1]` to the frontmatter.
**Reference**: `epic.1.mastra-runtime-foundation.md` frontmatter (`dependencies: []`); PRD
"Cross-epic dependency map" — "Epics 2, 3, and 4 each depend only on Epic 1."
**User decision**: ✅ Confirmed — add `dependencies: [1]`.

---

## Minor Issues / Suggestions

### m1 — Missing `completion_percentage` frontmatter field

**Issue**: Epic 1 carries `completion_percentage: 0` in frontmatter; Epic 2 omits it even though the
body's Completion Tracking already states `Epic Progress: [0%]`.
**Location**: frontmatter (lines 1–11) / Completion Tracking (line 153)
**Severity**: Minor
**Recommendation**: Add `completion_percentage: 0` to frontmatter for consistency with Epic 1.
**Reference**: `epic.1.mastra-runtime-foundation.md` frontmatter.

### m2 — No `## Story Flow` section (Epic 1 exemplar has one)

**Issue**: Epic 1 includes a `## Story Flow` Mermaid value-stream diagram documenting story sequencing.
Epic 2 has no such section. With two strictly sequential stories (2.1 LibSQL default → 2.2 DuckDB
composite) the table conveys order, but the project has established the diagram as part of epic
structure.
**Location**: between `## Stories Breakdown` and `## Compatibility Requirements`
**Severity**: Minor
**Recommendation**: Add a small `## Story Flow` Mermaid diagram (`2.1 --> 2.2`) matching Epic 1's
format (neutral theme, value-stream title).
**Reference**: `epic.1.mastra-runtime-foundation.md` lines 218–249 (`## Story Flow`).
**User decision**: ✅ Confirmed — add a Story Flow diagram.

### m3 — No explicit Out-of-Scope boundary vs Epic 3 (observability)

**Issue**: Epic 2 binds a DuckDB store to the **`observability` domain**, but the observability
*exporters* that write into it (`MastraStorageExporter`, `SensitiveDataFilter`, `PinoLogger`) are
Epic 3's deliverables (FR13). There is no explicit Out-of-Scope note marking this boundary, leaving a
scope-creep seam between the two epics that both touch the word "observability".
**Location**: `## Epic Description` → Enhancement Details (after line 50)
**Severity**: Minor
**Recommendation**: Add an Out-of-Scope line stating Epic 2 only *creates* the DuckDB store bound to
the observability domain; wiring the observability exporters / filter / logger that populate it is
Epic 3.
**Reference**: PRD Epic 3 ("Observability & Logging", FR13); PRD cross-epic dependency map
("Epic 3 lightly benefits from Epic 2's store for the storage exporter").
**User decision**: ✅ Confirmed — add an Out-of-Scope note.

### m4 — DB git-ignore is already satisfied; ACs read as new work

**Issue**: Story 2.1 AC2 and Story 2.2 AC2 require the generated `*.db` / `*.duckdb` to be git-ignored
(FR9). The `.gitignore` shipped in Epic 1 (Story 1.3) **already** covers `src/mastra/public/*.db`,
`*.duckdb`, and `*-memory.db`. The ACs are therefore *verification*, not new gitignore authoring; an
implementer could redundantly edit `.gitignore`.
**Location**: Story 2.1 AC2 (line 78), Story 2.2 AC2 (line 97)
**Severity**: Minor
**Recommendation**: Optionally reword the ACs to "verify the generated DB is git-ignored (already
covered by the Epic 1 `.gitignore`; no new entry needed)". Non-blocking.
**Reference**: `.gitignore` lines 33–35; `epic.1` Story 1.3 AC2.

---

## Conflict Analysis

### Registry Conflicts

**None.** Epic 2's registry entry —
`| 2 | Composite Storage | platform | 📋 Planned | .../epic.2.composite-storage/ |` — matches the epic
file's title, domain, status, and location exactly. Epic number 2 is unique. No title or deliverable
overlap with Epics 1, 3, 4, or 5: storage (Epic 2) is distinct from observability wiring (Epic 3),
memory/evals/editor (Epic 4), and docs reconciliation (Epic 5).

### Codebase Duplication

**No existing storage implementation found.** `src/mastra/index.ts` currently registers only
`agents: { weatherAgent }` with no `storage` option — confirming Epic 2 is genuinely additive. Neither
`@mastra/libsql` nor `@mastra/duckdb` is installed (`node_modules/@mastra` contains only `core`,
`deployer`, `loggers`, `schema-compat`, `server`). No `LibSQLStore`, `DuckDBStore`, or
`MastraCompositeStore` reference exists anywhere in `src/`.

### Architecture Violations

**None.** The composite-store design (LibSQL default + DuckDB `observability` domain), the
`src/mastra/public/` DB location, and the `*.db` / `*.duckdb` naming all match `tech-stack.md`
(Storage & observability) and `source-tree.md` (`public/` — "generated runtime DBs"). The epic installs
at `@latest` while `tech-stack.md` pins `@mastra/libsql ^1.11.1` / `@mastra/duckdb ^1.4.0`; this is the
**intended** locked policy (PRD Change Log decision #3 — install `@latest`, reconcile docs in Epic 5
via FR16), not a violation.

> **Note for Epic 5 (FR16)**: `tech-stack.md` documents the LibSQL default as `file:./mastra.db`, but
> FR12 / `source-tree.md` place generated DBs under `src/mastra/public/`. The actual LibSQL connection
> string in Epic 2 should resolve under `src/mastra/public/`; the `tech-stack.md` path is a
> reconciliation item, already in Epic 5's scope. Not an Epic 2 blocker.

---

## Architecture Audit

> The skill's default audit targets a NestJS/React-Native stack; this repo is a headless Mastra/TypeScript
> project, so the relevant always-load concept docs were audited instead.

| Doc                                          | Status | Notes                                                                       |
| -------------------------------------------- | ------ | --------------------------------------------------------------------------- |
| `docs/architecture/concepts/tech-stack.md`   | ✅     | Composite store + LibSQL/DuckDB packages match; `@latest` deferral intended. |
| `docs/architecture/concepts/source-tree.md`  | ✅     | `public/` DB location + naming + additive `index.ts` registration all match. |
| `docs/architecture/concepts/coding-standards.md` | ✅  | Additive registration, ESM, named-export conventions respected by the plan.  |
| `docs/development/epic-registry.md`          | ✅     | Entry present, accurate, current.                                            |
| Codebase (`src/mastra/`, `.gitignore`, deps) | ✅     | Additive; no duplication; gitignore pre-covers DBs.                          |

---

## Story Coverage Matrix

| Epic Deliverable                                          | Story                                   | Status     |
| -------------------------------------------------------- | --------------------------------------- | ---------- |
| LibSQL default store registered on the instance (FR12)   | Story 2.1 (Install & wire LibSQL)       | ✅ Covered |
| DuckDB `observability` store in `MastraCompositeStore`   | Story 2.2 (Add DuckDB composite)        | ✅ Covered |

No stories exist on disk yet (`epics/epic.2.composite-storage/` has no `stories/` directory). Coverage is
assessed against the epic's own Stories Breakdown, which matches the PRD's Epic 2 (Stories 2.1/2.2).

---

## Mermaid Diagram Validation (Step 5.5)

No Mermaid diagram present in Epic 2. Epic 1 established a `## Story Flow` value-stream diagram as part of
epic structure. With 3+ stories the absence would be flagged; here there are 2 strictly sequential
stories, so a diagram is **recommended for consistency** rather than required for clarity (see m2). The
user confirmed adding one.

---

## Recommended Actions (Prioritised)

1. ✅ **[Major]** Add `dependencies: [1]` to frontmatter (M1). *(also added `completion_percentage: 0` and `last_reviewed: 2026-06-01`)*
2. ✅ **[Minor]** Add `completion_percentage: 0` to frontmatter (m1).
3. ✅ **[Minor]** Add a `## Story Flow` Mermaid diagram (`2.1 --> 2.2`) (m2).
4. ✅ **[Minor]** Add an Out-of-Scope note delimiting Epic 2 (store) from Epic 3 (exporters) (m3).
5. ✅ **[Minor]** Reword Story 2.1/2.2 AC2 to frame git-ignore as verification (already covered) (m4).

---

## User Decisions Captured

- **Output mode**: Co-located report.
- **Branch**: Create `feature/epic.2.composite-storage` from `develop` — confirmed.
- **M1 / Dependencies**: Add `dependencies: [1]` — confirmed.
- **m2 / Story Flow**: Add a Story Flow Mermaid diagram — confirmed.
- **m3 / Scope boundary**: Add an Out-of-Scope note (Epic 2 store vs Epic 3 exporters) — confirmed.

---

## Epic Split Recommendation

**Not needed.** 2 stories, `estimated_stories: 2`, single feature domain (storage), `target_completion`
within one sprint window. None of the split signals (>8 stories, >4 sprints, >2 feature domains) apply.
</content>
</invoke>
