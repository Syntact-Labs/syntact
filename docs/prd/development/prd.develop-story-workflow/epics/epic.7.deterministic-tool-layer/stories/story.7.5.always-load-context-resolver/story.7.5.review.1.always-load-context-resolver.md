# Story Review Report: Story 7.5 — Always-load context resolver (FR20)

**Reviewed:** 2026-06-08
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 7.5 is a high-quality, implementation-ready draft. It is the fifth and final story of Epic 7 and faithfully repeats the module/wrapper split established by siblings 7.1–7.4, with thorough ACs, concrete file locations, a correct Mermaid flow, and hermetic test guidance. An anti-hallucination sweep verified ~15 technical claims against the codebase; all but one are confirmed. The single defect is a stale meta-claim in Dev Notes (it says `coding-standards.md` names `@mastra/core 1.36.0`, when that file actually names `1.38.0`).

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 questions required (no ambiguities — the one fix is mechanical)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-08. Status promoted Draft → Ready for Development.

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were raised. All findings are either confirmations or a single unambiguous factual fix; none required a design decision from the user. Output format selected: **Comprehensive report**.

---

## 1. Template Structure Compliance

**Status:** PASS

- File naming `story.7.5.always-load-context-resolver.md` ✓ (DOTS for structural separators, hyphens within the descriptive name).
- Required sections present: Status, Story (As a/I want/So that), Acceptance Criteria (numbered), Tasks/Subtasks (checkboxes with AC mappings), Dev Notes, Testing, Manual Testing Steps, QA Handoff, QA Report, Bug Reports, Change Log.
- Tracker linkage present and consistent: `github_issue: 67`, body link `[#67]`, parent epic `[#43]` — GitHub path, no dedup/creation needed.
- Placeholders in QA Handoff (`[Date]`, `[Name]`, `[branch-name]`, `[PR link]`) are expected-at-dev-time, not gaps.

### Issues

#### Optional

- No explicit `## Dev Agent Record` heading (the template lists one). The QA Handoff section captures the developer-summary content, and siblings 7.1–7.4 use the same structure, so this is convention-consistent rather than a true gap. Mentioned only for completeness.

### Recommendations

1. Leave as-is unless the epic adopts an explicit Dev Agent Record header across all stories.

---

## 2. Epic Alignment

**Status:** ALIGNED

- Story maps cleanly to **FR20** (always-load context resolution as a deterministic, non-agent tool) and reuses the **FR21** re-rooting seam (`repoRoot(requestContext)`), both confirmed in `prd.develop-story-workflow.md`.
- Scope is one epic story item; no scope creep. Wiring into `src/mastra/index.ts` is explicitly deferred to global Epic 10 (additive, IV3), consistent with the epic's "importable-only" framing.
- Dependency on `story.6.2.phase-minus-1-provisioning` (the clone must exist) is declared in frontmatter.

### Issues

None.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 1 (low-impact, self-referential)

Verified against the codebase — all CONFIRMED unless noted:

| Claim | Result |
|---|---|
| `repo-root.ts` exports `repoRoot(requestContext)` (lines 18–28) | ✅ |
| `repo-root.spec.ts` uses `node:test` + `.ts`-extension SUT import | ✅ |
| `weather-tool.ts` `createTool` shape; input first arg, requestContext second | ✅ (matches the `@mastra/core@1.38.0` API; weather-tool simply doesn't consume the 2nd arg, but `repo-root.ts` does) |
| `auth/git-auth.ts` relative-import-free / local-symbol convention (lines 4–7) | ✅ |
| `@mastra/core` pinned `1.38.0` in package.json + lockfile | ✅ |
| Root `skills-config.yaml` lists **only** `coding-standards.md` under `devLoadAlwaysFiles` | ✅ (story's own Dev Note acknowledges this) |
| Three `docs/architecture/concepts/*` defaults exist | ✅ |
| `source-tree.md:46` "A tool → `src/mastra/tools/<name>-tool.ts`" | ✅ |
| Siblings 7.1–7.4 follow core + `*-tool.ts` wrapper + injected reader split | ✅ |
| `state.ts` carries `workingDir`; "Later stories extend this schema additively" | ✅ |
| `package.json` test script `node --experimental-strip-types --test "src/**/*.spec.ts"` | ✅ |
| PRD FR20 / FR21 wording | ✅ |

### Issues

#### Important

- **Stale source meta-claim (Dev Notes, line ~170):** The story states *"Coding-standards still names the pinned version as `1.36.0` — verify the API shape against the lockfile (`1.38.0`), not memory."* The actual `docs/architecture/concepts/coding-standards.md:86` reads: *"verify against the pinned `1.38.0` (the lockfile is the source of truth)."* The doc does **not** say `1.36.0`.
  - **Impact:** Low. The actionable guidance (use `1.38.0`, trust the lockfile) is correct; only the claim about what the doc currently says is wrong. Left unfixed, it is a misleading breadcrumb for the developer and a future reviewer.
  - **Recommendation:** Replace the "still names the pinned version as `1.36.0`" clause with a statement that coding-standards already pins `1.38.0`, keeping the "verify against the lockfile, not memory" guidance.

### Recommendations

1. Correct the `1.36.0` reference in Dev Notes → `1.38.0` (see Important above).

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- Every AC (1–6) is referenced by at least one task; tasks carry explicit `(AC: …)` annotations and `[Source: …]` citations.
- File locations are concrete (`src/mastra/tools/develop-story/always-load-context{,.spec,-tool}.ts`); no vague paths.
- Testing section specifies runner, co-location, type-stripping constraint, injected-reader fixtures, and the exact IV1/IV2/AC4 assertions.
- Manual Testing Steps present and appropriate (headless tool → scratch-fixture run), with copy-pasteable shell.
- Error/edge handling explicit: missing config → defaults; missing listed file → `skipped` + warn; inline flow sequence → out-of-scope → defaults; all-three-defaults-missing → `files: []`, `skipped` length 3, no throw.
- `estimated_effort_hours: 4` present; consistent with a single read-only tool + spec (rubric-aligned).

### Issues

None blocking.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Internal consistency is strong: ACs ↔ tasks ↔ Dev Notes ↔ Flow diagram all agree on the resolve→parse→read→skip control flow and the no-top-up rule for present-but-short lists.
- The one place the story diverges from a source (the PRD source-tree sketch groups this under a shared `context-tools.ts`) is **explicitly called out and justified** in the Naming note, electing the per-tool convention used by 7.1–7.4 and `source-tree.md:46`. This is a documented, defensible deviation, not a conflict.

### Issues

#### Optional

- The Naming note justifies deviating from the PRD's `context-tools.ts` grouping. Consider a one-line forward-note in the Epic 10 wiring story (or the PRD) so the grouping expectation there is reconciled. Non-blocking.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 10/10 (each Given/When/Then, measurable, FR-tagged)
- Tasks/Subtasks: 10/10 (granular, sourced, AC-mapped)
- Dev Notes: 9/10 (excellent; one stale version reference)
- Testing Guidance: 10/10

**Overall Clarity:** 9.5/10

- Scope is right-sized: 4 tasks, one read-only tool + spec; no split needed.
- Mermaid flowchart is syntactically valid and matches the prose contract.

### Issues

None beyond the version reference already captured in §3.

---

## 7. Previous Story Context

**Status:** CONSISTENT

- "Previous Story Insights" thoroughly carries forward the 7.1–7.4 decisions: module/wrapper split, the `repoRoot` re-rooting seam (reuse, don't re-implement), injectable reader for hermetic specs, and the line-based YAML-parse precedent from 7.3's `story-status.ts`. All four sibling patterns were verified present in `src/mastra/tools/develop-story/`.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 1

1. **Dev Notes version meta-claim:** change "Coding-standards still names the pinned version as `1.36.0`" to reflect that coding-standards already pins `1.38.0` (keep the verify-against-the-lockfile guidance).

### Consider (Optional) — 2

1. Optionally add an explicit `## Dev Agent Record` header if the epic standardizes on it (currently convention-consistent without it).
2. Add a forward-note reconciling the per-tool naming with the PRD's `context-tools.ts` grouping at the Epic 10 wiring point.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10
- Completeness: 10/10
- Consistency: 10/10
- Quality & Clarity: 10/10
- Previous Story Continuity: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:**

- ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues. The single Important issue is a one-line factual correction that does not block implementation.

**Justification:** The story is precise, well-sourced, and pattern-consistent with four completed siblings; the only defect is a self-referential version-number error in Dev Notes that is trivially correctable.

---

## Next Steps

Story is ready for implementation once the Important fix is applied. The developer should:

1. Read Dev Notes and the Flow diagram before starting.
2. Follow the 4-task sequence (core module → wrapper → spec → verification).
3. Treat the lockfile (`@mastra/core 1.38.0`) as the API source of truth.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-08
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.7.deterministic-tool-layer/stories/story.7.5.always-load-context-resolver/story.7.5.always-load-context-resolver.md
- **Parent Epic:** epic.7.deterministic-tool-layer
- **Architecture Docs Consulted:** coding-standards.md, source-tree.md, tech-stack.md; PRD FR20/FR21; siblings 7.1–7.4; repo-root.ts, weather-tool.ts, git-auth.ts, state.ts, skills-config.yaml
