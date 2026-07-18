# Story Review Report: Story 6.1 — Run-Input Contract + repo-URL parsing

**Reviewed:** 2026-06-06
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 6.1 is an exceptionally well-grounded document. Every technical claim was cross-referenced against the installed codebase (`@mastra/core@1.38.0`, `zod ^4.4.3`, `typescript ^6.0.3`, Node `>=22.13`) and all verified. The scope decision (importable modules only, no workflow assembly or registration) is coherent, explicit, and consistently stated across every relevant section. One Important gap was found: the parse step's `outputSchema` success member is underspecified — only the error discriminant (`{ ok: false, blockingIssues }`) is named; the success member needs an explicit `{ ok: true, repo: RepoInfo }` literal. Per user decision this will be applied as a fix.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after Important fix applied)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-06

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: AC4/Task 5 — Step `outputSchema` success-member shape**

> The error path is named as `{ ok: false, blockingIssues: [...] }` but the success path is described only as "return the parsed RepoInfo". A Zod `discriminatedUnion` requires a literal discriminant key on BOTH members.

- **User Decision:** Tighten to `{ ok: true, repo: RepoInfo }` — make the success discriminant explicit in AC4, Task 5, and the Dev Notes Flow description.
- **Impact:** AC4 updated to specify `outputSchema: z.discriminatedUnion('ok', [{ ok: true, repo: RepoInfo }, { ok: false, blockingIssues: [...] }])`; Task 5 gains a subtask for the success member; the Mermaid diagram prose is already consistent (no change needed there).

---

## 1. Template Structure Compliance

**Status:** PASS

### Issues

#### Critical
_None._

#### Important
_None._

#### Optional
- QA Handoff section uses standard developer-fill placeholders — expected at Draft stage and not a blocker; noted for completeness.

### Recommendations

1. _(No fixes required in this section.)_

---

## 2. Epic Alignment

**Status:** ALIGNED

### Analysis

The story maps exactly to Epic 6's "Story 6.1: Run-Input Contract + repo-URL parsing" entry. The epic's condensed Given/When/Then AC is faithfully expanded by the story's four detailed ACs, sourced to the PRD contract table. The story adds two fields (`approvalGates`, `repoHost` override) beyond the epic's summary listing — both are correctly sourced to `prd.develop-story-workflow.md#run-input-contract` and consistent with the PRD contract table reproduced in Dev Notes.

The scope constraint (no workflow assembly or `src/mastra/index.ts` registration) is consistent with IV2 in the epic and the epic guidance: "the `Workspace`, sandbox, and credential resolver are introduced only in the story that first needs them."

### Issues

#### Critical
_None._

#### Important
_None._

#### Optional
- Epic Stories Overview table lists 6.1 as "❌ Not Started" while the story frontmatter reads `status: Draft` — these are different lifecycle concepts (epic progress tracker vs. story development status) and the divergence is expected; no fix needed.

### Recommendations

1. _(No fixes required in this section.)_

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

### Verification Results

Every technical claim was checked against the installed code and repository state:

| Claim | Verified |
|---|---|
| `@mastra/core ^1.38.0` installed | ✅ `1.38.0` |
| `zod ^4.4.3` | ✅ confirmed |
| `typescript ^6.0.3` | ✅ confirmed |
| `strict: true`, `module: ES2022`, `target: ES2022`, `moduleResolution: bundler`, `noEmit: true` | ✅ all match tsconfig.json |
| `package.json#type: module` (native ESM) | ✅ confirmed |
| `engines.node >= 22.13` | ✅ `>=22.13.0` |
| `test` script is the stub `echo "Error: no test specified"` | ✅ confirmed — story correctly describes replacing it |
| `@mastra/core/workflows` subpath export exists | ✅ confirmed |
| `@mastra/core/workspace` subpath export exists | ✅ confirmed |
| `createStep`, `setState`, `stateSchema`, `bail` exist in dist | ✅ all confirmed |
| `src/mastra/workflows/` does not exist yet | ✅ confirmed — story correctly claims it breaks ground |
| Architecture concept files exist (coding-standards.md, source-tree.md, tech-stack.md) | ✅ all three present |
| No `testing-strategy.md` in `docs/architecture/` | ✅ confirmed absent — story correctly states there is no project-level coverage threshold |

### Issues

#### Critical
_None._

#### Important
_None._

#### Optional
- The Mermaid metadata block uses a `---`-fenced YAML header rather than the `<!-- mermaid-architect: ... -->` comment convention. This does not affect rendering but is inconsistent with the `mermaid-architect` skill's expected metadata format. Consider converting to a comment-style header on the next edit pass.

### Recommendations

1. _(No blocking fixes required.)_

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (1 Important)

### Issues

#### Critical
_None._

#### Important

- **Underspecified `outputSchema` success member (AC4 / Task 5).**
  The story names the error path as `{ ok: false, blockingIssues: [...] }` but describes the success path only as "return the parsed `RepoInfo` (output)". A Zod `discriminatedUnion('ok', [...])` requires a literal `ok` key on the success member too. A developer reading the current text could reasonably implement a union shape that does not include an `ok: true` literal, making the discriminated union non-functional at runtime.
  - **Location:** AC4 second clause ("return the parsed `RepoInfo`"); Task 5 bullet "On success: … return the parsed `RepoInfo` (output)"
  - **Recommendation (per user decision):** Specify the success member as `{ ok: true, repo: RepoInfo }` explicitly in both locations. See fix in Step 9.5 below.
  - **Impact of fix:** Developer has a fully specified discriminated union contract; no ambiguity about the step's output shape.

#### Optional
_None._

### Recommendations

1. **Apply fix to AC4 and Task 5** to add `{ ok: true, repo: RepoInfo }` as the explicit success member of the discriminated `outputSchema`. _(Per user decision — applied in Step 9.5.)_

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

### Analysis

- File paths are consistent across Tasks, Dev Notes > File Locations, and the file tree diagram.
- The "no assembly / no `index.ts` registration" scope decision is stated in the Scope Decision section, in IV2, in Task 1, and implicitly confirmed by IV2 in every manual testing step — no contradiction found.
- The plan file (`story.6.1.plan.run-input-contract-repo-url-parsing.md`) referenced in the Tasks preamble exists on disk.
- Naming conventions (kebab-case files, named exports, camelCase symbols) are stated once and not contradicted elsewhere.
- The Mermaid flowchart accurately reflects the code path described in AC3/AC4/Task 5 — the only note is that the success leaf says "return `RepoInfo` → proceed" while the Important fix above clarifies it as `{ ok: true, repo: RepoInfo }`. The diagram prose remains correct after that fix.

### Issues

#### Critical
_None._

#### Important
_None._

#### Optional
_None._

---

## 6. Quality & Clarity

**Clarity Scores:**

| Section | Score | Notes |
|---|---|---|
| Story Statement | 9/10 | Clear persona, action, benefit. Concise. |
| Acceptance Criteria | 8/10 | Excellent technical precision; Important gap on discriminated union success member. |
| Tasks / Subtasks | 9/10 | Specific, actionable, concrete file paths, sourced. |
| Dev Notes | 9/10 | Exceptionally thorough: data models, file tree, testing caveats, constraints, rollback. |
| Testing Guidance | 10/10 | Best-in-class: framework, runner wiring, extensionless-import caveat, coverage rationale all documented. |
| Manual Testing Steps | 9/10 | Comprehensive for a headless story; edge cases explicitly listed. |

**Overall Clarity:** 9/10

### Issues

#### Critical
_None._

#### Important
_(Covered under Completeness — discriminated union success member)_

#### Optional
_None beyond the items already noted._

### Scope and Complexity

- **6 tasks** — within the single-sprint threshold.
- All tasks are tightly scoped to one module directory; no cross-concern mixing.
- Natural dependency chain (scaffold → schema → parser → step → tests) is correctly ordered.
- **No split recommended.**

---

## 7. Previous Story Context

**Status:** N/A — Story 6.1 is the first story in Epic 6; no predecessor exists.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0 issues
_None._

### Should Fix (Important) — 1 issue

1. **Specify `outputSchema` success discriminant as `{ ok: true, repo: RepoInfo }`**
   - **Location:** AC4 (success-return clause) + Task 5 (subtask "On success")
   - **Fix:** Add `ok: true` literal to the success member so the `outputSchema` is a well-formed Zod `discriminatedUnion('ok', [{ ok: z.literal(true), repo: repoInfoSchema }, { ok: z.literal(false), blockingIssues: z.array(z.string()) }])`.
   - **User Decision:** Tighten to `{ ok: true, repo: RepoInfo }` _(Q1)_

### Consider (Optional) — 2 items

1. Convert the Mermaid metadata block from `---`-fenced YAML to `<!-- mermaid-architect: ... -->` comment syntax for consistency with the mermaid-architect skill convention.
2. QA Handoff placeholders are standard at Draft stage — no action needed until implementation completes.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

| Dimension | Score | Notes |
|---|---|---|
| Template Compliance | 9/10 | All required sections present; no unfilled placeholders in core sections |
| Epic Alignment | 10/10 | Precise match to epic AC; additional PRD fields correctly sourced |
| Technical Accuracy | 10/10 | Zero hallucinations; every claim verified against installed code |
| Completeness | 8/10 | One Important gap — success discriminant underspecified |
| Consistency | 9/10 | Fully consistent internally and with epic |
| Quality & Clarity | 9/10 | Exceptionally clear; one Important gap on union shape |
| Previous Story Continuity | N/A | First story in epic |

**Overall:** 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:**

✅ **READY TO IMPLEMENT** — score 9/10, zero critical issues. The one Important fix (success discriminant) is applied below in Step 9.5 before handing off to `/develop`.

**Justification:** All load-bearing technical claims verify against installed code. The story breaks new ground on `src/mastra/workflows/` with full concrete file paths, a correct Node built-in test runner setup, and a well-reasoned scope boundary. The single Important gap is a targeted two-line clarification that, once applied, leaves no implementor ambiguity.

---

## Next Steps

Story is ready for implementation after the Important fix (applied in Step 9.5 below). Developer should:

1. Read the Scope Decision section first — importable modules only, do not touch `src/mastra/index.ts`.
2. Verify `createStep` / `setState` API shapes against the installed `@mastra/core` (`1.38.0`) using the `mastra` skill as flagged in Technical Constraints.
3. Note the spec-file-only `.ts`-extension import exception before writing `repo-url.spec.ts`.
4. Follow task sequence 1 → 2 → 3 → 4 → 5 → 6 (each task builds on the previous).

---

## Review Metadata

- **Reviewer:** Claude Code (review-story skill)
- **Review Date:** 2026-06-06
- **Review Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/stories/story.6.1.run-input-contract-repo-url-parsing/story.6.1.run-input-contract-repo-url-parsing.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/epic.6.workspace-provisioning-multi-repo-isolation.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/coding-standards.md`, `docs/architecture/concepts/source-tree.md`, `docs/architecture/concepts/tech-stack.md`
- **Code Verified Against:** `@mastra/core@1.38.0` (installed), `package.json`, `tsconfig.json`, `src/mastra/` tree
