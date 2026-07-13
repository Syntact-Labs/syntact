# Story Review Report: Story 6.4 — GitAuth + credentials resolver

**Reviewed:** 2026-06-06
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 6.4 is an unusually well-constructed, deeply-sourced story: every PRD and architecture
citation was verified against the source documents and **none were hallucinated**. Scope matches the
parent epic exactly, template compliance is complete, and the security design (reference-to-state,
secrets-to-requestContext, redaction via `SensitiveDataFilter`) is correct and well-grounded in NFR8.
The single material defect is a **stale codebase-state claim**: the story repeatedly asserts that
sibling stories 6.2 and 6.3 are "Draft (not yet implemented)" and that `provision.ts` is "not on
disk" — both are in fact **accepted and merged** (PRs #57, #58) and `provision.ts` / `cloneRepo()`
exist. This misstates the codebase a developer will encounter and changes Task 6's active path.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** NEEDS REVISION → resolved via Step 9.5 fixes → READY TO IMPLEMENT

> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-06. Status promoted Draft → Ready for Development.

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Since 6.2 has landed (accepted/merged) and `provision.ts` + `cloneRepo()` exist, how should
Task 6's credential→clone wiring be scoped?**

- **User Decision:** **Wire `cloneRepo` now.** Correct the stale dependency narrative AND make Task 6
  actively extend the existing `cloneRepo()` in `provision.ts` to accept an optional `credential` (via
  `toAuthenticatedUrl`), with a spec.
- **Impact:** Task 6 is rewritten from a conditional/deferred form to an active wiring task; the
  Dependency note and Previous Story Insights are corrected to reflect that 6.2/6.3 are accepted.
  Completes the credentialed-clone seam within this story rather than punting it to the assembly epic.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As-a/I-want/So-that), Acceptance Criteria (numbered, 4 +
5 IVs), Tasks/Subtasks (checkbox format, all mapped to ACs), Dev Notes (Scope decision, Dependency
note, Previous Story Insights, Data Models, API Specs, Component Specs, File Locations, Testing, Manual
Testing Steps, Rollback Plan, Technical Constraints, Git History Insights, Flow w/ Mermaid), QA Handoff,
QA Report, Bug Reports, Change Log. File naming follows the `story.{epic}.{story}.{name}.md` DOTS
convention. Tracker linkage present: `github_issue: 54` with a matching body cross-reference link.
Mermaid `sequenceDiagram` present and syntactically valid; appropriate for a multi-party
resolve→credential→state flow.

### Issues
**Critical:** none · **Important:** none · **Optional:** none

---

## 2. Epic Alignment

**Status:** ALIGNED

Story 6.4 is listed in the epic stories breakdown (`| 6.4 | 0.4 | … | GitAuth + credentials resolver |`)
with an exact title match. All four story ACs map 1:1 onto the epic's AC for 6.4 (per-run scoped git
credential for clone+push; tracker token via the resolver seam; reference-only persistence + redaction
NFR8; env-namespace MVP backend; missing-tracker-token degrades non-blocking FR16). **No scope creep,
no omissions.** The "introduced only in the story that first needs them" incremental-setup guidance is
quoted accurately. Deliberate scope boundaries (full `TrackerAdapter` → Epic 8; production secret
backend → deferred; actual push → Story 7.2) are all consistent with the epic and PRD.

### Issues
**Critical:** none · **Important:** none · **Optional:** none

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (stale codebase state — not hallucination)
**Hallucinations Detected:** 0

Every `[Source: …]` citation was verified against the actual source and found accurate:

- **PRD anchors (all confirmed):** NFR8 (per-run creds, reference-only persistence, redaction via
  `SensitiveDataFilter`, MVP env-map vs deferred secret-manager), FR16 (tracker side-effects
  non-blocking), FR21 (re-root at per-run working dir / no `process.cwd()`), FR6 (coverage = target-repo
  policy, not framework constant), #integration-approach (Credentials + Tracker `resolveTracker()`
  subsections), #state-model (`credentialsRef` row present), #story-8.1 (resolves provider token from
  `credentialsRef` (Story 6.4)), #story-7.2 (Commit & push tool using GitAuth credential),
  #code-organization-and-standards (exact `tools/develop-story/auth/git-auth.ts` +
  `tracker/{…,creds.ts}` tree), #deployment-and-operations (.env secret-backend wiring),
  #risk-assessment (API-grounding rule against installed `@mastra/core` 1.38.0).
- **Architecture anchors (all confirmed):** coding-standards #patterns-to-avoid (no hard-coded secrets),
  #modules-imports (extensionless relative imports; named exports), #workflows (`createStep`), #tools
  (throw `Error`), #naming, #schemas-zod (`.describe`); tech-stack #runtime, #languages, #tooling-ops.
- **Codebase facts (confirmed):** `input-schema.ts` already defines `credentialsRef`; `state.ts` is the
  partial schema without `credentialsRef` (correctly additive here); `tsconfig` has
  `allowImportingTsExtensions: true` + `moduleResolution: bundler`; `package.json` test script is exactly
  `node --experimental-strip-types --test "src/**/*.spec.ts"`, Node `>=22.13.0`, `@mastra/core@^1.38.0`,
  and **no** `octokit`/`jira.js` (correctly absent); `parse-repo-url-step.ts` uses the
  `discriminatedUnion('ok', …)` halt pattern the story mirrors; `index.ts` documents `Observability`
  auto-applying `SensitiveDataFilter` (~line 45).

### Issues

#### Important
- **Stale sibling-story status (the one material defect).** Dev Notes → *Dependency note* (and *Previous
  Story Insights*) state: "**6.2 and 6.3 are both `Draft` (not yet implemented)** — `provision.ts` is not
  on disk." Verified against the current branch: **6.2 is `accepted` (PR #57)** and **6.3 is `accepted`
  (PR #58)** — both merged (see recent commits `a1a30d6`, `e31e7e4`, `20a815e`). On disk:
  `src/mastra/workspace/develop-story/provision.ts` exists with `cloneRepo({ repoUrl, baseBranch,
  workingDir })` (its docstring literally reads *"Story 6.4 adds credentialsRef-resolved auth"*),
  `sandbox.ts` exists, and `steps/provision-step.ts` + `steps/bind-sandbox-step.ts` are present.
  - **Impact:** The Dependency note misrepresents the codebase the developer will encounter, and Task 6
    is written defensively around an "if 6.2 has landed" conditional whose deferred branch is now wrong.
  - **Recommendation:** Correct the narrative to "6.2/6.3 accepted & merged; `provision.ts`/`cloneRepo()`
    on disk" and convert Task 6 into the active wiring task (per Q1). *(Applied in Step 9.5.)*

#### Optional
- The "API grounding rule" callout cites version `1.38.0` consistently; note that
  `coding-standards.md#patterns-to-avoid` still says "verify against the pinned `1.36.0`" — the **story**
  is correct (1.38.0 matches `package.json`), but the architecture doc is stale. Out of this story's
  scope; flagged for a separate doc fix.

### Recommendations
1. Correct the 6.2/6.3 status throughout (Dependency note + Previous Story Insights). *(Step 9.5)*
2. Rewrite Task 6 to actively extend `cloneRepo()` with an optional `credential`. *(Step 9.5)*

---

## 4. Completeness & Gaps

**Status:** COMPLETE (one task re-scoped)

Dev Notes are exceptionally complete — data model delta, MVP env-namespace contract
(`CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN` etc.), resolved-credential shapes, file locations (exact paths),
testing strategy (hermetic env seeding, stubbed `resolveSecret`, spy git runner, the explicit IV2
redaction test), rollback plan, technical constraints, and edge cases (partial env vars → host-default
username; URL-encoding reserved token chars; the two distinct error paths). Every AC maps to ≥1 task;
every task is annotated with `(AC: …)`. IV1–IV5 give crisp, testable verification.

### Issues
#### Important
- Task 6 (pre-fix) leaves the credential→clone consumption ambiguous/deferred. Resolved by Q1: it
  becomes the active wiring of `cloneRepo()`. *(Applied in Step 9.5.)*
#### Optional
- Consider a one-line note in Task 6 that `cloneRepo`'s optional `credential` must default to
  `undefined` so 6.2's existing unauthenticated `file://` fixture spec keeps passing (backward-compat).

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (one internal-vs-reality conflict, covered in §3)

ACs ↔ tasks ↔ Dev Notes are internally aligned; file paths are consistent across File Locations, Tasks,
and the Mermaid diagram; naming conventions are uniform (`GitCredential`, `SecretResolutionError`,
kebab-case files, kebab-case `id`s). The success-variant discipline (`{ ok: true }`, secret never in
output) is consistent with the 6.1 QA lesson. The only conflict is the narrative-vs-codebase staleness
already captured as the Important issue in §3.

### Issues
**Critical:** none · **Important:** see §3 · **Optional:** none

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 9/10 (measurable, source-backed, IV-paired)
- Tasks/Subtasks: 9/10 (granular, AC-mapped; Task 6 re-scoped via Q1)
- Dev Notes: 10/10 (among the most thorough reviewed)
- Testing Guidance: 10/10 (the IV2 redaction test is called out as security-critical and unmissable)

**Overall Clarity:** 9.5/10

**Scope/size:** 7 tasks, `estimated_effort_hours: 8`, `risk_level: medium`. Appropriately sized — **no
split recommended**. Tasks are cleanly layered (backend → git-auth → tracker creds → thin step → state →
consumption → tests), enabling a natural implementation order.

### Issues
**Critical:** none · **Important:** none · **Optional:** none

---

## 7. Previous Story Context

**Status:** ISSUES FOUND (stale predecessor status — see §3)

The story correctly carries forward 6.1's patterns (discriminated halt union, explicit success variant,
`node:test` relative-import caveat, `allowImportingTsExtensions` already set) and 6.3's
`requestContext.set(...)` ephemeral-handle pattern — all citations resolve to real content
(`story.6.1.qa.1…`, `story.6.2…` scope-split text, `story.6.3…` Task 3). The only defect is the stale
"6.2/6.3 are Draft" status, corrected in Step 9.5.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. Correct the stale 6.2/6.3 status (Dependency note + Previous Story Insights) and rewrite Task 6 to
   actively wire `cloneRepo()` with an optional `credential`, per Q1. *(Applied in Step 9.5.)*

### Consider (Optional) — 3
1. Add a Task 6 backward-compat note: `cloneRepo`'s `credential` param defaults to `undefined` so 6.2's
   unauthenticated fixture spec is unaffected.
2. Separately update `coding-standards.md#patterns-to-avoid` ("pinned 1.36.0" → 1.38.0) — arch-doc fix,
   not this story.
3. Separately update `tech-stack.md#tooling-ops` ("`npm test` is a stub") to reflect the test runner 6.1
   wired — arch-doc fix, not this story.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10 (stale codebase-state claim; all source citations accurate)
- Completeness: 9/10
- Consistency: 9/10
- Quality & Clarity: 9.5/10
- Previous Story Continuity: 8/10

**Confidence Level for Successful Implementation:** High

**Recommendation:**
- ⚠️ **NEEDS REVISION** as-written (one Important accuracy fix) → **✅ READY TO IMPLEMENT** once the
  Step 9.5 fixes are applied. No floor-gate trigger (Technical Accuracy and Completeness both ≥ 6).

**Justification:** The story is structurally excellent with zero hallucinations; the only blocker to a
clean GO is the stale 6.2/6.3 status and the consequent Task 6 path, both of which are corrected in
Step 9.5 per the user's Q1 decision.

---

## Next Steps

Apply the Important fix (status correction + Task 6 rewrite), then the story is ready for `/develop`.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-06
- **Review Depth:** Standard
- **Story File:** story.6.4.gitauth-credentials-resolver.md
- **Parent Epic:** epic.6.workspace-provisioning-multi-repo-isolation.md
- **Architecture Docs Consulted:** coding-standards.md, tech-stack.md
- **Codebase Verified:** input-schema.ts, state.ts, provision.ts, steps/*, index.ts, tsconfig.json, package.json
