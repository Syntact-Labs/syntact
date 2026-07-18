# Epic Review Report: Epic 5 — Docs Reconciliation & Verification

**Review Date**: 2026-06-03
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `epic.5.docs-reconciliation-and-verification.md`

---

## Executive Summary

**Overall Score**: 4.6 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 2
**Minor Issues**: 4
**Total Recommendations**: 6
**Story Writing Readiness**: ✅ Ready (apply the two Major fixes first — both are precision improvements, not blockers)

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-06-03

A clean, well-scoped, doc-only brownfield epic. Its premise is factually correct: `tech-stack.md`
genuinely pins `@mastra/core 1.36.0` while the lockfile resolves `1.38.0`, so real drift exists. The
epic structurally matches the de-facto template set by sibling Epics 1–4 (no formal
`docs/templates/epic-template.md` exists in this repo — the skill's NestJS/Expo template schema does
**not** apply here, so its frontmatter fields like `epic_type`/`estimated_sprints` are intentionally
absent and are **not** flagged). The two Major findings are both *staleness in the upstream inputs* the
epic consumes (the PRD's recorded version and operator verification), not defects in the epic itself.

---

## Score Card

| Dimension              | Score | Notes |
| ---------------------- | ----- | ----- |
| Template Compliance    | 5/5   | All de-facto sections present (Goal, Existing-System-Context, Enhancement-Details, Stories Breakdown, Compatibility, Risk Mitigation, DoD, Completion Tracking). Matches Epic 4 exactly. |
| Registry Integrity     | 5/5   | Registry row 5 accurate — title, domain, status, location all match the file. Next-number counter (6) correct. |
| Architecture Alignment | 4/5   | "Architecture" here = `tech-stack.md`/`source-tree.md` (the epic's own subjects). Premise verified against the real lockfile. −1: the PRD Reconcile "Version row" the epic consumes is itself stale (1.37.1 vs installed 1.38.0). |
| Scope Clarity          | 5/5   | Crystal-clear deliverables; explicit doc-only / runtime-untouched boundary; CR5 (don't silently edit develop-story PRD) stated repeatedly. |
| Dependency Accuracy    | 4/5   | Depends on Epics 1–4 + Story 1.5 — all exist and are valid. −1: dependency is body-only prose; no machine-readable frontmatter field (consistent with siblings, so not a true defect). |
| Story Coverage         | 5/5   | All 4 deliverables map to the 3 defined stories (5.1 versions, 5.2 source-tree + flag, 5.3 procedure). |
| **Overall**            | **4.6/5** | |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — The PRD's recorded version (1.37.1) is already stale; Story 5.1 must reconcile to the live lockfile (1.38.0)

**Issue**: Story 1.5 recorded `@mastra/core` as **1.37.1** (2026-06-01) and the PRD's
`#reconcile-findings` → **Version row** points Story 5.1 at `1.37.1`. The current `package-lock.json`
resolves **`1.38.0`** — Epics 2–4 re-installed `@latest` after Story 1.5 ran. If Story 5.1 trusts the
recorded finding, it writes `1.37.1` into `tech-stack.md` and re-introduces drift — the exact debt this
epic exists to remove, and its own stated **Primary Risk**.
**Location**: `epic.5...md` Story 5.1 AC1; cross-ref `prd.mastra-project-setup.md#reconcile-findings`
(Version row).
**Severity**: Major
**Recommendation**: Story 5.1 AC1 already says "matches the committed `package-lock.json`" (correct).
Add an explicit instruction that the **lockfile read at reconcile time is authoritative over the PRD's
recorded Version row**, and note the recorded `1.37.1` as superseded by `1.38.0`.
**Reference**: `package-lock.json` (`@mastra/core` → `1.38.0`); epic Primary Risk paragraph.
**User decision**: ✅ "Lockfile is authoritative."

### M2 — Operator checklist was verified against 1.37.1, not the installed 1.38.0

**Issue**: Story 1.5's "zero breaking divergences" verdict was produced against `1.37.1`. The runtime
now ships `1.38.0`, so the develop-story operators (`.branch`, `.dountil`, `suspend`/`run.resume`,
`structuredOutput`, `createRun`/`startAsync`, `@mastra/core/workspace` exports) have **not** been
re-checked against the version that actually shipped. Story 5.2's "verified-or-flagged" outcome would
otherwise propagate a stale "verified" claim.
**Location**: `epic.5...md` Story 5.2 AC2 / DoD "verified-or-flagged" line.
**Severity**: Major
**Recommendation**: Story 5.2 should re-run the FR11 operator checklist against the installed `1.38.0`
before flagging, so the verified-or-flagged claim reflects what shipped.
**Reference**: `prd.mastra-project-setup.md#reconcile-findings` (recorded against 1.37.1); lockfile
(1.38.0).
**User decision**: ✅ "Re-verify against 1.38.0."

---

## Minor Issues / Suggestions

### m1 — Name the concrete develop-story flag item in Story 5.2 AC2

**Issue**: The single concrete divergence Story 1.5 surfaced is the **`createRunAsync` →
`createRun()` + `run.startAsync()`** rename (flagged for the develop-story PRD). Story 5.2 AC2 is
generic ("any develop-story PRD assumption invalidated"), giving the implementer no concrete target.
**Severity**: Minor
**Recommendation**: Cite the `createRunAsync` rename explicitly in AC2 as the known flag-and-follow-up.
**User decision**: ✅ "Name it in AC2."

### m2 — Drift is broader than `@mastra/core`; confirm Story 5.1 scope is read as "all rows"

**Issue**: `tech-stack.md` drift is not limited to core. Against the lockfile:
`@mastra/memory` 1.19.0→**1.20.1**, `@mastra/observability` 1.13.0→**1.14.0**, `@mastra/editor`
0.9.0→**0.11.0**, `@mastra/evals` 1.2.2→**1.2.4**, `mastra` CLI 1.10.0→**1.10.2**. (`libsql`, `duckdb`,
`loggers`, `zod`, `@types/node`, `typescript` match.)
**Severity**: Minor (already covered — Story 5.1 says "and any other drifted versions")
**Recommendation**: No change required; this is confirmation that "every version row" is the correct
scope. The reviewer verified the full table.

### m3 — The "pinned — no caret" narrative is doubly wrong

**Issue**: `tech-stack.md` says `@mastra/core` is "**pinned — no caret**" and "Re-verify if the pin is
bumped." `package.json` now uses **`^1.38.0`** (caret), and the PRD Reconcile summary says "`@latest` is
safe to retain." So both the version *and* the pinning policy narrative are stale.
**Severity**: Minor (already covered — Story 5.1 AC2 targets the "pinned 1.36.0 narrative")
**Recommendation**: Ensure Story 5.1 AC2 flips the policy text from "pinned/no-caret" to the
caret/`@latest`-with-lockfile policy that actually landed — not only the version number.

### m4 — Missing `github_issue` frontmatter (tracker gap)

**Issue**: Sibling epics carry a tracker key (Epic 4: `github_issue: 21`); Epic 5 has none.
**Severity**: Minor
**Recommendation**: Sync to GitHub and write `github_issue` to frontmatter.
**User decision**: ✅ "Sync to GitHub now." (applied during this review — see Change note)

---

## Conflict Analysis

### Registry Conflicts
None. Epic 5's registry entry is present and accurate; number 5 is unique; the Next-Available counter (6)
is correct. No title or deliverable overlap with Epics 1–4 (this is the only docs-reconciliation epic;
PRD complexity check confirms 5 distinct concerns).

### Codebase Duplication
N/A — doc-only epic. No services/components/endpoints are introduced. The on-disk tree
(`src/mastra/{index.ts,agents,tools,scorers,public}`) is the *reconciliation target* for Story 5.2, not
something the epic builds.

### Architecture Violations
None. The epic's premise was verified against the real repository:
- `tech-stack.md:25` pins `@mastra/core 1.36.0`; lockfile = `1.38.0` → drift confirmed (the epic is the
  paydown, not a violation).
- All FR/NFR/CR references resolve in `prd.mastra-project-setup.md` (FR11, FR16, FR17, NFR5, NFR8, NFR9,
  CR4, CR5).
- `git-strategy.md` and `documentation-standards.md` exist and are cited correctly.

---

## Architecture Audit

> The skill's default architecture docs (`.claude/backend-patterns.md`, `database-redis.md`, etc.) do
> **not** exist in this repo — it is a Mastra/docs project, not the NestJS/Expo project the skill
> assumes. Audited against the docs that actually govern this repo:

| Doc                                              | Status | Notes |
| ------------------------------------------------ | ------ | ----- |
| `docs/development/epic-registry.md`              | ✅     | Row 5 accurate; counter at 6. |
| `docs/development/documentation-standards.md`    | ✅     | DOTS naming, frontmatter, directory layout all conform. |
| `docs/development/naming-conventions.md`         | ✅     | Filenames + slug conform. |
| `docs/development/git-strategy.md`               | ✅     | Cited correctly (CR4/NFR9). |
| `docs/architecture/concepts/tech-stack.md`       | ⚠️     | Stale by design — this is the *target* Story 5.1 reconciles (1.36.0→1.38.0 + 5 other rows). |
| `docs/architecture/concepts/source-tree.md`      | ⚠️     | Target Story 5.2 reconciles against on-disk `src/mastra/`. |
| `prd.mastra-project-setup.md#reconcile-findings` | ⚠️     | Authoritative input, but its Version row (1.37.1) is itself stale vs lockfile (1.38.0) — see M1. |

---

## Story Coverage Matrix

| Epic Deliverable                                       | Story | Status |
| ------------------------------------------------------ | ----- | ------ |
| Reconcile `tech-stack.md` version rows to lockfile     | 5.1   | ✅ Covered |
| Rewrite "pinned 1.36.0" policy narrative               | 5.1   | ✅ Covered (AC2) |
| Reconcile `source-tree.md` to on-disk layout           | 5.2   | ✅ Covered |
| Flag develop-story divergences (Story 1.5 findings)    | 5.2   | ✅ Covered (AC2) |
| Document repeatable verification procedure             | 5.3   | ✅ Covered |

No stories exist on disk yet (`stories/` not created) — no story-drift to assess. Coverage is of the 3
defined breakdown stories, all mapped.

---

## Recommended Actions (Prioritised)

1. ✅ **M1** — Story 5.1 AC1: assert the live lockfile is authoritative over the PRD's recorded Version
   row; note 1.37.1 superseded by 1.38.0. *(Major)*
2. ✅ **M2** — Story 5.2 AC2: re-verify the FR11 operator checklist against installed 1.38.0 before
   flagging. *(Major)*
3. ✅ **m1** — Story 5.2 AC2: name the `createRunAsync → createRun()/run.startAsync()` rename as the
   concrete flag item. *(Minor)*
4. ✅ **m3** — Story 5.1 AC2: flip the policy narrative from "pinned/no-caret" to caret/`@latest`. *(Minor)*
5. ✅ **m4** — Sync the epic to GitHub; write `github_issue` to frontmatter. *(Minor)*
6. ✅ **m2** — Confirmed: "any other drifted versions" correctly scopes the 5 additional drifted rows.
   No edit required. *(Minor / confirmation)*

---

## User Decisions Captured

| # | Question | Decision |
| - | -------- | -------- |
| 1 | Version reconcile target (1.37.1 recorded vs 1.38.0 locked) | **Lockfile is authoritative** |
| 2 | Operator re-verification against 1.38.0 | **Re-verify against 1.38.0** |
| 3 | Name the develop-story flag item in AC2 | **Name it in AC2** (`createRunAsync` rename) |
| 4 | Tracker sync for unlinked epic | **Sync to GitHub now** |

---

## Epic Split Recommendation

Not needed. 3 stories, single domain (docs reconciliation), doc-only, `estimated_stories: 3`. None of the
split triggers (>8 stories, >4 sprints, >2 feature domains) are met.

## Mermaid Diagram

None present, and none recommended. The 3 stories are largely independent doc edits with trivial
sequencing already conveyed by the Stories Overview table; a diagram would restate it without adding
information.
