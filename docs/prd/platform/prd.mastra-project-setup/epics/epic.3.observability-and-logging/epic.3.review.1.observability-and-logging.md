# Epic Review Report: Epic 3 — Observability & Logging

**Review Date**: 2026-06-02
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `epic.3.observability-and-logging.md`

---

## Executive Summary

**Overall Score**: 4.2 / 5.0 — Good
**Critical Issues**: 0
**Major Issues**: 3
**Minor Issues**: 2
**Total Recommendations**: 5
**Story Writing Readiness**: ⚠️ Fix First (small, well-bounded fixes — no rework)
> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-02

The epic is well-formed, accurately scoped, and faithfully traces to **FR13 / NFR6 / NFR7** in the
source PRD. The codebase confirms it is genuinely unimplemented (no duplication), the registry entry is
accurate, and it aligns with the architecture concept docs. All findings are small consistency and
completeness fixes — none require structural rework.

---

## Score Card

| Dimension              | Score   | Notes                                                                                  |
| ---------------------- | ------- | -------------------------------------------------------------------------------------- |
| Template Compliance    | 4/5     | Body complete (brownfield format); frontmatter missing `dependencies` + `completion_percentage` that both siblings carry. |
| Registry Integrity     | 5/5     | Entry accurate, current, number unique (registry line 23).                             |
| Architecture Alignment | 5/5     | Consistent with `tech-stack.md` (pre-lists both pkgs) and `source-tree.md`; correctly defers core-version drift to Epic 5. |
| Scope Clarity          | 4/5     | Crystal-clear deliverables + rollback; only ding is the overstated "parallel with Epic 2" claim. |
| Dependency Accuracy    | 3/5     | `dependencies` frontmatter absent; prose "depends only on Epic 1" contradicts Story 3.1 AC1 (storage exporter needs Epic 2's store). |
| Story Coverage         | 4/5     | FR13/NFR6/NFR7 all mapped to the 2 stories; `.env.example` sub-requirement (FR8) uncaptured. |
| **Overall**            | **4.2/5** |                                                                                      |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Understated dependency: Story 3.1 AC1 requires Epic 2, but the epic claims Epic-1-only

**Issue**: The Epic Goal and Existing System Context state Epic 3 *"depends only on Epic 1 and may run in
parallel with Epic 2 — it lightly benefits from Epic 2's store… but can wire the platform/console
exporter independently."* However, **Story 3.1 AC1 mandates a `MastraStorageExporter`**, which writes to
a registered storage backend — specifically the DuckDB `observability` domain store delivered by **Epic
2**. Epic 1 alone provisions **no storage** (`src/mastra/index.ts` gains its composite store only in Epic
2). So Story 3.1 as written cannot complete without Epic 2.
**Location**: `epic.3.observability-and-logging.md` lines 20–21 (Goal), 30–33 (Existing System Context), 79–81 (Story 3.1 AC1)
**Severity**: Major
**Recommendation** (user-confirmed): Declare the dependency on Epic 2 — set frontmatter `dependencies: [1, 2]` and remove the "may run in parallel with Epic 2 / can wire the platform/console exporter independently" framing. Epic 2 is already ✅ Complete, so this matches reality and the AC1 requirement.
**Reference**: `src/mastra/index.ts:11-31` (composite store is an Epic-2 deliverable; comment at line 14 states "Exporters that populate the DuckDB store are Epic 3 (FR13)"); sibling `epic.2.composite-storage.md` frontmatter `dependencies: [1]`.

### M2 — Missing `dependencies` frontmatter field (breaks sibling convention)

**Issue**: Epic 3's frontmatter has no `dependencies` field. Both sibling epics carry it (`epic.1` →
`dependencies: []`, `epic.2` → `dependencies: [1]`). Its absence breaks the registry/dependency-tracking
convention the siblings establish and leaves the Epic 2 prerequisite (M1) unencoded.
**Location**: `epic.3.observability-and-logging.md` lines 1–11 (frontmatter)
**Severity**: Major
**Recommendation** (user-confirmed): Add `dependencies: [1, 2]` (per the M1 decision).
**Reference**: `epic.1.mastra-runtime-foundation.md` + `epic.2.composite-storage.md` frontmatter.

### M3 — `.env.example` documentation gap for `MASTRA_PLATFORM_ACCESS_TOKEN` (FR8)

**Issue**: Story 3.1 / FR13 gate the `MastraPlatformExporter` on `MASTRA_PLATFORM_ACCESS_TOKEN`, and the
epic says it is "read from the `.env`/`.env.example` established in Epic 1" (line 40) — but the actual
`.env.example` only documents `ANTHROPIC_API_KEY` and `OPENAI_API_KEY`; `MASTRA_PLATFORM_ACCESS_TOKEN` is
absent. **FR8** requires every env var the runtime reads to be documented in `.env.example`. No Story 3.1
AC covers adding it.
**Location**: `epic.3.observability-and-logging.md` line 40, Story 3.1 ACs (lines 79–83); `.env.example` (lines 6–7, token absent)
**Severity**: Major
**Recommendation** (user-confirmed): Add an acceptance criterion to Story 3.1 requiring `MASTRA_PLATFORM_ACCESS_TOKEN` to be documented (optional / commented) in `.env.example`, satisfying FR8.
**Reference**: PRD `prd.mastra-project-setup.md` FR8 (line 198–200) and NFR6 (secret hygiene); current `.env.example`.

---

## Minor Issues / Suggestions

### N1 — Missing `completion_percentage` frontmatter field

**Issue**: Both siblings carry `completion_percentage` in frontmatter; Epic 3 does not (though its
Completion Tracking body section already states `[0%]`).
**Location**: frontmatter (lines 1–11)
**Severity**: Minor
**Recommendation** (user-confirmed): Add `completion_percentage: 0`.
**Reference**: `epic.1`/`epic.2` frontmatter.

### N2 — No `last_reviewed` field

**Issue**: Siblings carry `last_reviewed`; Epic 3 does not (expected — not yet reviewed).
**Severity**: Minor
**Recommendation**: Add `last_reviewed: 2026-06-02` as part of this review (Step 10).

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry line 23 — *"3 | Observability & Logging | platform | 📋 Planned"* — matches the
epic's `title`, `domain`, and `status` exactly. Epic number 3 is unique. Dependency references (Epic 1,
Epic 2) both exist in the registry.

### Codebase Duplication

**No existing implementation found.** `grep` for `Observability` / `PinoLogger` / `@mastra/loggers` /
`SensitiveDataFilter` / `MastraStorageExporter` across `src/` returns only comments and the Epic-2 DuckDB
store binding. `@mastra/observability` and `@mastra/loggers` are **not** in `package.json`. The
composition root (`src/mastra/index.ts:14`) explicitly reserves this wiring for Epic 3.

### Architecture Violations

None. The epic aligns with `tech-stack.md` (which already lists `@mastra/observability ^1.13.0`,
`@mastra/loggers ^1.1.1`, and the exporter/`SensitiveDataFilter` design in "Storage & observability") and
with `source-tree.md` (additive registration on `index.ts`). The epic correctly notes that the
`@mastra/core` version drift (`tech-stack.md` says `1.36.0`; `package.json` has `^1.37.1`) is reconciled
in **Epic 5**, not here.

---

## Architecture Audit

| Doc                                        | Status | Notes                                                                          |
| ------------------------------------------ | ------ | ------------------------------------------------------------------------------ |
| `docs/architecture/concepts/tech-stack.md` | ✅     | Pre-lists both Epic-3 packages + exporter/filter design; core-version drift deferred to Epic 5 (correct). |
| `docs/architecture/concepts/source-tree.md`| ✅     | Additive single-composition-root registration matches the epic's integration approach. |
| `docs/architecture/concepts/coding-standards.md` | ✅ | ESM/additive/named-export conventions honored by the epic's plan.              |
| `src/mastra/index.ts` (actual root)        | ✅     | Comment at line 14 explicitly anticipates Epic 3 exporter wiring; storage in place. |
| `.env.example`                             | ⚠️     | Missing `MASTRA_PLATFORM_ACCESS_TOKEN` — see M3.                                |

> Note: the skill's default arch docs (`.claude/*.md`, `docs/standards/naming-conventions.md`,
> `docs/templates/epic-template.md`) do not exist in this repo; the architecture source of truth is
> `docs/architecture/concepts/*`. Could not verify against the named defaults because they are absent.

---

## Story Coverage Matrix

| Epic Deliverable                                         | Story        | Status      |
| ------------------------------------------------------- | ------------ | ----------- |
| `Observability` + `MastraStorageExporter` (+ token-gated `MastraPlatformExporter`) registered (FR13) | Story 3.1    | ✅ Covered  |
| `SensitiveDataFilter` redacts secrets from spans (NFR6) | Story 3.1 AC3| ✅ Covered  |
| Traces visible in Studio / exporter (NFR7)              | Story 3.1 AC2| ✅ Covered  |
| `PinoLogger` structured logs on `mastra dev` (FR13)    | Story 3.2    | ✅ Covered  |
| `MASTRA_PLATFORM_ACCESS_TOKEN` documented in `.env.example` (FR8) | —    | ❌ No AC (see M3) |

---

## Recommended Actions (Prioritised)

1. ✅ **[Major / M1]** Reconcile the Epic 2 dependency: set `dependencies: [1, 2]` and remove the "parallel with Epic 2 / wire independently" framing in the Goal and Existing System Context.
2. ✅ **[Major / M2]** Add the `dependencies: [1, 2]` frontmatter field.
3. ✅ **[Major / M3]** Add a Story 3.1 AC requiring `MASTRA_PLATFORM_ACCESS_TOKEN` to be documented (optional) in `.env.example` (FR8).
4. ✅ **[Minor / N1]** Add `completion_percentage: 0` to frontmatter.
5. ✅ **[Minor / N2]** Add `last_reviewed: 2026-06-02` to frontmatter.

---

## User Decisions Captured

1. **Epic 2 dependency** → *Declare dep on Epic 2*: set `dependencies: [1, 2]`, drop the "parallel with Epic 2" framing.
2. **Frontmatter fields** → Add **both** `dependencies` and `completion_percentage`.
3. **`.env.example`** → *Add AC to Story 3.1* documenting `MASTRA_PLATFORM_ACCESS_TOKEN` (FR8).

---

## Epic Split Recommendation

Not applicable — 2 stories, 1 feature domain, well within bounds. No split warranted.
