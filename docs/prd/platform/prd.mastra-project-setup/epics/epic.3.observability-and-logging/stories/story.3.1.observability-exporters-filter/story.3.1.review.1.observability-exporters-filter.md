# Story Review Report: Story 3.1 — Observability exporters + SensitiveDataFilter

**Reviewed:** 2026-06-02
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 3.1 is an exemplary, anti-hallucination-clean story. Every `[Source: ...]` reference was
verified against the actual codebase; epic alignment is verbatim-exact; FR/NFR/CR references all
resolve correctly; the predecessor (Story 2.2) handoff is accurately quoted. The one substantive
technical accuracy nit is a single omitted field name in the `SensitiveDataFilter` default list.
Otherwise this is ready to implement.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 0 questions required (no blocking ambiguities found)
**Implementation Readiness:** 9.6/10
**Recommendation:** ✅ READY TO IMPLEMENT

> **Implementation Status**: ✅ Optional recommendations implemented — 2026-06-02 (item 3 is project-wide, intentionally not actioned)

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes
  (with Testing + Manual Testing Steps subsections), Change Log, Dev Agent Record, QA Handoff, QA
  Report, Bug Reports.
- File naming correct: `story.3.1.observability-exporters-filter.md` (dots as structural
  separators, hyphens within the descriptive name).
- Story Statement uses the As-a / I-want / So-that format; ACs are a numbered list; Tasks use
  checkbox + `(AC: n)` mapping; Change Log is a table. ✅
- No unfilled placeholders in core sections. The `_To be filled by the dev agent._` placeholders in
  Dev Agent Record / QA Handoff are expected template scaffolding for a Draft story — not gaps.

### Optional

- **Tracker linkage absent** (frontmatter has no `github_issue:`). The repo is GitHub-backed
  (`project.yml`, `git@github.com:Gamaroff/syntact.git`), but **no story in this PRD carries a
  `github_issue:`** — including Story 2.2, which is `accepted` and was merged via PR #15. Treating
  this as a convention match, not a defect. No issue auto-created. If you want GitHub Issues linkage
  going forward, that's a project-wide decision, not a story-3.1 fix.

---

## 2. Epic Alignment

**Status:** ALIGNED (perfect)

- All 4 story ACs + IV1 match the epic's Story 3.1 definition **verbatim** (AC1–AC4, IV1). Zero
  additions, zero omissions. AC4's wording is a faithful subset of the epic's (epic adds the "every
  env var captured / graceful degradation" rationale; story preserves the same deliverable).
- `dependencies: [1, 2]` matches the epic frontmatter and is confirmed by the epic's "Existing
  System Context" (Epic 2's DuckDB observability store is a hard prerequisite for AC1's storage
  exporter) and by `epic.3.review.1...#M1`, which the story correctly cites.
- The epic's stated **Primary Risk (API drift)** is explicitly threaded through the story's Task 2
  ("VERIFY THE INSTALLED API before wiring — do this first").
- All FR/NFR/CR references resolve and match usage: FR13, FR8, FR16, NFR1, NFR5, NFR6, NFR7, CR2.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Source-by-source verification (high-trust findings):

| Claim | Result |
|---|---|
| `@mastra/observability` not yet installed (Task 1 installs it) | ✅ Correct — absent from `node_modules` and `package.json` |
| Classes live in `@mastra/observability`, not `@mastra/core` | ✅ Correct — `@mastra/core/dist/observability/index.d.ts` exports only utilities + a comment directing to install `@mastra/observability` |
| `index.d.ts:108-127` JSDoc shows `new Observability({ configs: { default: { serviceName, exporters }}})` | ✅ Verified verbatim (actual block at 106–126) |
| All 3 embedded reference docs + cited anchors exist | ✅ Verified (sensitive-data-filter, tracing-configuration, studio-observability) |
| `SensitiveDataFilter` defaults: `[REDACTED]`, `full`, auto-applied (`sensitiveDataFilter: true`) | ✅ Verified |
| Current `src/mastra/index.ts` shape (agents + composite storage, no `observability:` key, bare filenames) | ✅ Verified (lines 10–32) |
| `.env.example` lacks `MASTRA_PLATFORM_ACCESS_TOKEN` | ✅ Correct — that's exactly what AC4/Task 4 adds |
| Runbook + coding-standards + source-tree anchors | ✅ All verified |

### Optional

- **`SensitiveDataFilter` default field list is missing `bearertoken`.** Dev Notes (≈line 147–148)
  lists: `password, token, secret, key, apikey, auth, authorization, bearer, jwt, credential,
  clientsecret, privatekey, refresh, ssn`. The installed reference doc's default set also includes
  **`bearertoken`** (between `bearer` and `jwt`). Purely informational — it does not change the
  wiring — but worth correcting so the AC3 inspection checklist is exact.
- **`@mastra/core` version phrasing.** Dev Notes / Technical Constraints say "`@mastra/core` is
  `1.37.1` in `package.json`"; the actual pin is `^1.37.1` (caret). Trivial; meaning is unaffected.
  The `tech-stack.md` drift (`1.36.0` pinned vs `^1.37.1` installed, and `@mastra/observability
  ^1.13.0` vs `@latest`) is **correctly acknowledged by the story** and deferred to Epic 5 (FR16) —
  not a story-3.1 defect.

### Note on appropriately-hedged claims (not findings)

The `MastraPlatformExporter` constructor signature and the exact `@mastra/observability` export
shapes could not be verified (package not yet installed). The story handles this **exemplarily** —
Task 2, the API Specifications italic caveat, and the plan's `grep`/`sed` verification commands all
instruct the dev to confirm against the installed `.d.ts` before wiring. This is the correct
treatment of the epic's Primary Risk, not a hallucination.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- Every AC maps to at least one task; tasks carry explicit `(AC: n)` / `IV1` tags.
- File locations are concrete and singular: `src/mastra/index.ts` (the only source edit),
  `.env.example`, `package.json`/`package-lock.json`.
- Testing requirements are clear and honest about the no-test-runner reality (type-check gate +
  manual Studio verification + manual span inspection). Manual Testing Steps include Prerequisites,
  Navigation Path, per-AC Verification Steps, and Edge Cases/Key Risks. ✅
- Rollback Plan is present and complete (what to revert, steps, impact, complexity).
- `estimated_effort_hours: 4` — consistent with the rubric for a net-new dependency + one additive
  registration key + manual verification. No divergence flag.

No gaps identified.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Internal: ACs ↔ tasks ↔ Dev Notes ↔ Manual Testing Steps are mutually reinforcing; `serviceName:
  'syntact'` is used consistently in the story body and the plan's actual change block.
- Additive-only discipline (CR2) is stated in the story, the plan, and Technical Constraints, and
  matches the verified current `index.ts`.

### Optional

- **Plan reference snippet uses `serviceName: 'mastra'`.** The plan's "Known-good reference" block
  (copied from the `@mastra/core` JSDoc) shows `serviceName: 'mastra'`, while the plan's actual
  change block and the story both use `'syntact'`. Not a conflict (the reference is explicitly the
  upstream example), but a one-word tweak to the reference snippet would remove any ambiguity.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 10/10 (specific, measurable, each tied to an FR/NFR)
- Tasks/Subtasks: 10/10 (sequenced, AC-mapped, sourced)
- Dev Notes: 10/10 (rich, sourced, includes verified API shapes + caveats)
- Testing Guidance: 9/10 (clear; honest about no automated runner)

**Overall Clarity:** 9.8/10

Scope is appropriately small (one additive key + dependency + doc line) — no split needed. No vague
or unmeasurable language detected.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Story 2.2's handoff is accurately incorporated: the DuckDB `observability` domain store was created
and bound, and 2.2's explicit "Exporters that populate the DuckDB store are Epic 3 (FR13) — not
here" comment is quoted correctly. The verify-before-wire discipline (from Story 1.4's 1.36.0→1.37.1
drift and re-applied in 2.2) is carried forward. No contradictions.

### Step 6.5 — Mermaid Diagrams

No diagram present; none needed. The change is a single additive config key whose flow (spans →
storage exporter → DuckDB observability domain; platform exporter gated on env) is conveyed clearly
in prose + the code block. Not flagged.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 0

_None._

### Consider (Optional) — 3

1. ✅ **Add `bearertoken` to the `SensitiveDataFilter` default field list** in Dev Notes — applied.
2. ✅ **Tweak the plan's reference snippet** `serviceName: 'mastra'` — applied (added an NB note
   clarifying it's the upstream example vs the project's `'syntact'`).
3. ⏭️ skipped — project-wide, not story-scoped: **Decide whether stories in this PRD should carry
   `github_issue:` frontmatter.** Current convention: none do. No action taken.

---

## Implementation Readiness Assessment

**Score:** 9.6/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 9/10 (single omitted default field name; trivial version phrasing)
- Completeness: 10/10
- Consistency: 9/10 (plan reference-snippet serviceName)
- Quality & Clarity: 10/10
- Previous Story Continuity: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical and zero important issues.

**Justification:** All technical claims are verified against the installed codebase, epic alignment
is verbatim-exact, and the Primary Risk (API drift) is handled with explicit verify-before-wire
discipline. The three optional items are cosmetic/informational and do not block implementation.

---

## Next Steps

Story is ready for implementation. The developer should:

1. Run Task 2 first — verify the installed `@mastra/observability` export surface and the
   `MastraStorageExporter` / `MastraPlatformExporter` constructor signatures against the `.d.ts`
   before wiring (the epic's Primary Risk).
2. Record the installed `@mastra/observability` version in the Dev Agent Record (FR16 note).
3. Follow the additive-registration discipline (CR2): never mutate `agents` or `storage`.

Optionally apply the 2 cosmetic doc fixes above before/while implementing.

---

## Review Metadata

- **Reviewer:** review-story (interactive mode)
- **Review Date:** 2026-06-02
- **Review Depth:** Standard
- **Story File:** docs/prd/platform/prd.mastra-project-setup/epics/epic.3.observability-and-logging/stories/story.3.1.observability-exporters-filter/story.3.1.observability-exporters-filter.md
- **Parent Epic:** docs/prd/platform/prd.mastra-project-setup/epics/epic.3.observability-and-logging/epic.3.observability-and-logging.md
- **Architecture Docs Consulted:** tech-stack.md, coding-standards.md, source-tree.md, run-mastra-server.md, prd.mastra-project-setup.md, epic.3.review.1, story.2.2 (predecessor)
- **Verification:** All `[Source: ...]` references checked against the live codebase (node_modules `.d.ts` + embedded reference docs + project source)
