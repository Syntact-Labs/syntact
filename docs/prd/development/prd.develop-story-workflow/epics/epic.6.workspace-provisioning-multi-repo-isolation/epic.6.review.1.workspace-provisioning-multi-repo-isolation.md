# Epic Review Report: Epic 6 — Workspace Provisioning & Multi-Repo Isolation

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/epic.6.workspace-provisioning-multi-repo-isolation.md`

---

## Executive Summary

**Overall Score**: 4.5 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 2
**Minor Issues**: 3
**Total Recommendations**: 5
**Story Writing Readiness**: ✅ Ready (the two Major issues are documentation-accuracy fixes, not structural blockers — fix them before or alongside story authoring)

> **Implementation Status**: ✅ All actionable recommendations implemented — 2026-06-05 (m3 required no action)

This epic is a faithful transcription of the already-approved `develop-story-workflow` PRD's relative Epic 0. Its structure, requirement traceability, and codebase claims are overwhelmingly accurate — every cited FR/NFR/CR ID (FR12a, FR13, FR16, FR21, FR22, FR23, NFR3, NFR8, NFR9, CR6, D2) resolves to a real, correctly-summarised PRD requirement, and the load-bearing Mastra primitives it depends on (`Workspace`, `LocalFilesystem`, `LocalSandbox`) are confirmed present in the installed `@mastra/core@1.38.0`. The two Major findings are both the same root cause: a handful of **PRD-relative epic numbers left unresolved in prose**, which collide with this document's own global identity (it *is* global Epic 6) and contradict the epic's own stated numbering convention.

---

## Score Card

| Dimension              | Score   | Notes                                                                                                  |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| Template Compliance    | 5/5     | All brownfield-epic sections present; no unfilled placeholders; filename/dir match DOTS convention      |
| Registry Integrity     | 5/5     | Registry entry (row 6) matches title, domain, status, and location exactly; number is unique           |
| Architecture Alignment | 4.5/5   | Additive approach matches `index.ts`'s own stated intent; one minor "registers … one tool" inaccuracy   |
| Scope Clarity          | 4.5/5   | Deliverables and success criteria crystal-clear; no explicit "Out of Scope" header (brownfield style)   |
| Dependency Accuracy    | 3.5/5   | Downstream (Epic 7) references this epic correctly, but two relative-number cross-refs are ambiguous     |
| Story Coverage         | 4.5/5   | All 6 lifecycle deliverables map 1:1 to the 6 enumerated stories; no story files written yet (expected) |
| **Overall**            | **4.5/5** |                                                                                                        |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Self-colliding cross-reference: "Epic 6 of the PRD" inside global Epic 6

**Issue**: Story 6.5's Integration Verification ends with "…composes with the resume-detector, **Epic 6 of the PRD**". The PRD-relative Epic 6 is the resume/durability epic, which is filed globally as **Epic 11 — Resume, Durability & Observability** (specifically Story 11.3; the PRD phrases the same IV at line 728 as "composes with Story 11.3"). Because *this* document is global **Epic 6**, the phrase "Epic 6 of the PRD" reads as a self-reference and is actively misleading. It also violates this epic's own numbering note (lines 16–22), which states the epic "defers real, globally-unique numbers" and keeps PRD-relative IDs **only in the Stories Overview for traceability**.
**Location**: `epic.6.…md`, Story 6.5 → Integration Verification (lines 196–197)
**Severity**: Major
**Recommendation**: Replace "Epic 6 of the PRD" with the global reference: "…composes with the resume-detector (**global Epic 11 — Resume, Durability & Observability**, Story 11.3)". This matches how sibling Epic 7 cross-references (it uses global numbers throughout, e.g. "global Story 6.4", "Story 11.3").
**Reference**: Relative→global map verified from sibling `prd_source` frontmatter — relative Epic 6 = global Epic 11 (`epic.11.resume-durability-and-observability.md`); PRD `prd.develop-story-workflow.md:728`.

### M2 — Stale "global number assigned at generation time" for the developStoryWorkflow

**Issue**: The Epic Description (lines 40–41) says "the new `developStoryWorkflow` (PRD relative Epic 1 — **global number assigned at generation time**…)". Generation is complete — all sibling epics 6–13 are filed and the registry's Next Available Number is 14. PRD-relative Epic 1 has a concrete home: **global Epic 12 — Workflow Foundation & State Model** (`epic.12.…`). Leaving a "TBD-at-generation-time" parenthetical when the target now concretely exists strands the cross-reference and, paired with M1, shows an unresolved relative→global reference pattern unique to this epic among its siblings.
**Location**: `epic.6.…md`, Epic Description → Existing System Context (lines 40–41)
**Severity**: Major
**Recommendation**: Resolve to the global number: "the new `developStoryWorkflow` (**global Epic 12 — Workflow Foundation & State Model**; global Epic 7 is the Deterministic Tool Layer)". Drop the "assigned at generation time" clause.
**Reference**: `epic.12.workflow-foundation-and-state-model.md` frontmatter `prd_source: "… (relative Epic 1)"`; epic-registry.md row 12.

---

## Minor Issues / Suggestions

### m1 — "Registers … one tool" overstates the composition root

**Issue**: The Existing System Context says the composition root "registers one agent (`weatherAgent`), two scorers, **one tool**, a composite LibSQL+DuckDB store, …". The Mastra root constructor in `src/mastra/index.ts` has **no `tools:` key** — the single tool (`weatherTool`) is wired into the agent (`src/mastra/agents/weather-agent.ts:13`, `tools: { weatherTool }`), not registered at the root. The agent/scorers/store/logger/observability/editor parts are all accurate.
**Location**: `epic.6.…md`, line 38
**Severity**: Minor
**Recommendation**: Reword to "…registers one agent (`weatherAgent`, which wires one tool, `weatherTool`), two scorers, a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor`". Keeps the "zero workflows" point (verified accurate) intact.
**Reference**: `src/mastra/index.ts` (no `tools:` key); `src/mastra/agents/weather-agent.ts:13`.

### m2 — No explicit "Out of Scope" header

**Issue**: Scope exclusions are conveyed implicitly (e.g. "The single per-repo lock file is retired entirely", FR22) rather than under a dedicated heading. The brownfield-epic template uses Compatibility Requirements + prose instead of an Out-of-Scope section, so this is stylistic, not a defect — but an explicit one-line exclusion list would sharpen scope clarity for story authors (e.g. "Out of scope: the remote sandbox *implementations* (E2B/Modal/Daytona/Blaxel) — only the swappable interface is in scope; the resume-detector itself (Epic 11)").
**Location**: `epic.6.…md`, Epic Description
**Severity**: Minor (suggestion)
**Recommendation**: Optionally add a short "Out of Scope" bullet list to the Enhancement Details to pre-empt scope creep when stories are written.

### m3 — Dependency relationship is prose-only (no machine-readable field)

**Issue**: The epic's "blocks Epic 7 / blocked-by nothing" relationship lives only in prose; the frontmatter has no `dependencies`/`blocked_by` field. This is **consistent with all sibling epics** (none carry the field), so it is not a conformance defect — noted only for awareness. Epic 7 *does* document the reverse direction explicitly ("Every tool depends on Epic 6 (global) provisioning…").
**Location**: `epic.6.…md` frontmatter
**Severity**: Minor (informational)
**Recommendation**: No action required unless the team decides to standardise a `dependencies:` frontmatter field across the whole PRD's epic set.

---

## Conflict Analysis

### Registry Conflicts

**None.** Registry row 6 (`Workspace Provisioning & Multi-Repo Isolation | development | 📋 Planned | docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/`) matches the epic file's title, domain, status, and location exactly. Epic number 6 is unique. No semantic title overlap with siblings.

### Codebase Duplication

**No existing implementation found.** `src/mastra/index.ts` registers **zero workflows** (verified) — there is no pre-existing provisioning, clone, sandbox, or credential-resolver code to collide with. The `Workspace` / `LocalFilesystem` / `LocalSandbox` primitives the epic plans to *use* are library exports from `@mastra/core/workspace`, not features to reimplement — so this is correct consumption, not duplication.

### Architecture Violations

**None found.** The skill's default architecture-doc set (`.claude/backend-patterns.md`, `.claude/database-redis.md`, `docs/standards/naming-conventions.md`, `docs/architecture/routing-and-file-structure.md`) **does not exist in this Mastra repo** — those are NestJS/React-Native conventions inapplicable here. The applicable normative docs (`docs/development/documentation-standards.md`, `docs/development/naming-conventions.md`, `docs/development/git-strategy.md`) all exist and ground the epic's CR6 "conforming `docs/` tree" HALT gate. The epic's additive-registration approach aligns with the composition root's own inline comment: "Later epics extend this constructor argument additively … without mutating the `agents` entry."

---

## Architecture Audit

| Doc                                                      | Status | Notes                                                                                   |
| -------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                            | n/a    | Does not exist — NestJS convention, inapplicable to this Mastra repo                     |
| `.claude/database-redis.md`                              | n/a    | Does not exist — inapplicable; epic reuses existing LibSQL run/snapshot store, no schema |
| `.claude/testing.md`                                     | n/a    | Does not exist; epic's per-story Integration Verification covers test intent             |
| `docs/development/documentation-standards.md`            | ✅     | Exists — grounds the CR6 conforming-`docs/`-tree assertion (Story 6.2)                   |
| `docs/development/naming-conventions.md`                 | ✅     | Exists — grounds CR6 story-artifact naming used by the HALT gate                         |
| `docs/development/git-strategy.md`                       | ✅     | Exists — referenced by branch/clone/push invariants (FR12a)                              |
| `src/mastra/index.ts` (composition root)                 | ✅     | Verified: 1 agent, 2 scorers, composite LibSQL+DuckDB store, Pino, Observability, Editor, **0 workflows** |
| `@mastra/core@1.38.0` `/workspace` subpath              | ✅     | Verified value exports: `Workspace` (workspace.d.ts:379), `LocalFilesystem`, `LocalSandbox` |

---

## Requirement Traceability Audit

Every requirement ID cited by the epic was resolved to its definition in `prd.develop-story-workflow.md` and confirmed to match the epic's summary:

| Cited ID | PRD line | Verdict | Note |
| -------- | -------- | ------- | ---- |
| FR12a (re-materialize on resume) | 228 | ✅ accurate | Story 6.5 re-clone + fetch + checkout + branch-absent HALT all match |
| FR13 (resume-detector / blockingIssues HALT) | 229 | ✅ accurate | Story 6.5 "before the resume-detector" ordering matches |
| FR16 (tracker side-effects non-blocking) | 232 | ✅ accurate | Story 6.4 "missing ref → log and continue" maps correctly |
| FR21 (re-root at working dir) | 237 | ✅ accurate | `repoRoot(requestContext)` accessor, no `process.cwd()` |
| FR22 (per-run isolation replaces lock file) | 238 | ✅ accurate | Lock-file retirement stated verbatim |
| FR23 (working-dir/sandbox cleanup) | 239 | ✅ accurate | Story 6.6 clean-completion vs suspend/HALT preservation matches |
| NFR3 (<2s warm resume) | 250 | ✅ accurate | Story 6.5 IV cites it correctly |
| NFR8 (per-run credentials, redaction) | 255 | ✅ accurate | Story 6.4 "only reference persisted" matches |
| NFR9 (sandbox isolation) | 256 | ✅ accurate | Story 6.3 LocalSandbox-default / remote-swappable matches |
| CR6 (docs-tree & artifact naming) | 266 | ✅ accurate | Story 6.2 HALT-if-no-`docs/` grounded in real normative docs |
| D2 (preserve halt snapshot) | 239 + changelog | ✅ accurate | Story 6.6 "do NOT clean on HALT" matches the D2 ruling |

---

## Mermaid Diagram Validation (Step 5.5)

**Verdict: pass.** The Story Flow `flowchart TD` is syntactically valid. All six nodes (S61–S66) map 1:1 to the six stories with matching labels. Edges (`6.1→6.2→{6.3,6.4}→6.5→6.6`) correctly encode the stated sequencing — sandbox (6.3) and auth (6.4) fan out in parallel atop the clone (6.2), and both feed the re-materialize gate (6.5). The YAML metadata header's assumptions ("6.5 reuses 6.4's credential resolver to re-clone") are consistent with FR12a. The diagram adds genuine sequencing information beyond the Stories Overview table (the parallel 6.3/6.4 tracks) — it is **not** a redundant restatement, so it should be kept.

---

## Story Coverage Matrix

| Epic Deliverable (Enhancement Details)                    | Story | Status            |
| --------------------------------------------------------- | ----- | ----------------- |
| Run-Input Contract + repo-URL parser                      | 6.1   | ✅ Mapped (planned) |
| Phase -1 clone into per-`runId` working dir + `docs/` HALT | 6.2   | ✅ Mapped (planned) |
| Pluggable per-run sandbox (`LocalSandbox` default)        | 6.3   | ✅ Mapped (planned) |
| `credentialsRef`→token resolver (GitAuth + tracker)       | 6.4   | ✅ Mapped (planned) |
| Re-materialize-on-resume gate                             | 6.5   | ✅ Mapped (planned) |
| Working-dir/sandbox cleanup + orphan TTL GC               | 6.6   | ✅ Mapped (planned) |

No story files exist yet (`stories/` is empty) — expected for a pre-story review. All deliverables are enumerated as in-epic stories with ACs and Integration Verification. **No story-drift analysis performed (Step 5 skipped — no stories to compare).**

---

## Epic Split Assessment (Step 7)

**No split recommended.** Split triggers: >8 stories (this has 6 ✅), `estimated_sprints` >4 (no sprints field; ~6-week window 2026-06-05 → 2026-07-17), or >2 distinct feature domains (this is a single cohesive domain — workspace provisioning lifecycle). The 6-story count exceeds the `create-epic` 1–3 guideline, but the epic explicitly and correctly justifies this (lines 78–81) as a faithful multi-epic-PRD transcription rather than a fresh small enhancement. Keep as one epic.

---

## Recommended Actions (Prioritised)

1. ✅ **[Major — M1]** Story 6.5 IV: replace "Epic 6 of the PRD" → "global Epic 11 — Resume, Durability & Observability (Story 11.3)". *(applied 2026-06-05)*
2. ✅ **[Major — M2]** Epic Description (lines 40–41): resolve "PRD relative Epic 1 — global number assigned at generation time" → "global Epic 12 — Workflow Foundation & State Model"; drop the TBD clause. *(applied 2026-06-05)*
3. ✅ **[Minor — m1]** Line 38: reword "registers … one tool" so the tool is attributed to the agent (`weatherTool` via `weatherAgent`), not the composition root. *(applied 2026-06-05)*
4. ⏭️ skipped — **[Minor — m2]** Explicit "Out of Scope" header: left as an optional suggestion (brownfield-template style uses Compatibility Requirements + prose); not applied to avoid restructuring an approved-PRD transcription.
5. ⏭️ skipped — **[Minor — m3]** Prose-only dependency: no action required (consistent with all sibling epics; informational only).

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).
- **Branch setup**: User elected to write the report on `develop` rather than create `feature/epic.6.workspace-provisioning-multi-repo-isolation`.
- **Question Points 1–3**: No clarifying questions raised — all findings are objective documentation-accuracy items with unambiguous correct values determined by the epic's own numbering convention, the sibling `prd_source` frontmatter, and the live codebase. Nothing required user adjudication.

---

## Epic Split Recommendation

Not applicable — see Epic Split Assessment above. Keep as a single 6-story epic.
