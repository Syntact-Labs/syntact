# Epic Review Report: Epic 1 — Mastra Runtime Foundation

**Review Date**: 2026-06-01
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/platform/prd.mastra-project-setup/epics/epic.1.mastra-runtime-foundation/epic.1.mastra-runtime-foundation.md`

---

## Executive Summary

**Overall Score**: 4.5 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 5
**Total Recommendations**: 5
**Story Writing Readiness**: ✅ Ready
> **Implementation Status**: ✅ Epic-file fixes applied 2026-06-01 — M2 (`dependencies: []`) and M5 (`completion_percentage: 0`) added to frontmatter, plus `last_reviewed: 2026-06-01`. M1/M3/M4 are track-only or PRD-side (no epic-file edit).

This is a high-quality, traceable epic. Every story carries FR/NFR/CR citations, Integration Verification
steps, and a per-story rollback. The 6 stories match the source PRD's Epic 1 stories 1:1. The repo state
was independently verified to match the epic's "Existing System Context" (no `src/`, no `tsconfig.json`,
no dependencies). All findings below are Minor — none block story writing.

---

## Score Card

| Dimension              | Score   | Notes                                                                                      |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------ |
| Template Compliance    | 4/5     | Conforms to the brownfield create-epic format; no placeholders. Baseline template absent + minor frontmatter field gaps. |
| Registry Integrity     | 5/5     | Entry accurate and current; number `1` unique; location matches exactly.                   |
| Architecture Alignment | 4/5     | Conforms to `source-tree.md` + tsconfig shape. One deliberate, documented version deviation. |
| Scope Clarity          | 5/5     | Explicit deliverables, success criteria, and a pre-emptive "Note on size" for the 6-story count. |
| Dependency Accuracy    | 4/5     | Story-level deps consistent (mermaid + prose). No structured frontmatter `dependencies` field. |
| Story Coverage         | 5/5     | All deliverables map to stories; stories mirror the PRD 1:1.                                |
| **Overall**            | **4.5/5** |                                                                                          |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

None.

---

## Minor Issues / Suggestions

### M1 — Reference epic template is absent (informational)

**Issue**: The review skill's compliance baseline `docs/templates/epic-template.md` does not exist in the
repo (`docs/templates/` is absent). Template compliance was therefore assessed against the brownfield
`create-epic` structure the epic actually follows, which it satisfies.
**Location**: repo-wide (missing `docs/templates/epic-template.md`)
**Severity**: Minor
**Recommendation**: Either add the canonical `docs/templates/epic-template.md` so future epic reviews have
a concrete baseline, or document in the repo that the brownfield `create-epic` output is the governing
format. No change to this epic is required.
**Reference**: `.claude/skills/review-epic/SKILL.md` (Step 2), `docs/templates/epic-template.md` (absent)

### M2 — No structured `dependencies` / `blocked_by` frontmatter field

**Issue**: Epic 1 is the spine that Epics 2–5 and the `prd.develop-story-workflow` PRD depend on. That
relationship is stated only in prose ("unblocks the downstream `prd.develop-story-workflow` PRD"); the
frontmatter has no machine-readable `dependencies` / `blocked_by` field. Epic 1 itself correctly depends
on nothing.
**Location**: `epic.1.mastra-runtime-foundation.md` lines 1–11 (YAML frontmatter)
**Severity**: Minor
**Recommendation**: Add `dependencies: []` (Epic 1 has none) for explicitness, and optionally a `blocks:`
note that Epics 2–5 layer on this one. Keeps the dependency graph queryable rather than prose-only.
**Reference**: `docs/development/epic-registry.md` (cross-epic relationships), PRD §"Cross-epic dependency map" (lines 472–475)

### M3 — Deliberate contradiction with `tech-stack.md`'s hard version pin (by design; verify the mitigation lands)

**Issue**: `docs/architecture/concepts/tech-stack.md` pins `@mastra/core` to **exactly `1.36.0` (no
caret)** and declares it "the API contract … Re-verify if the pin is bumped." The epic instead installs
`@mastra/*` at **`@latest`** (Story 1.1 AC1) and treats the pin as "aspirational … reconciled later in
Epic 5." Until Epic 5 runs, an always-load architecture doc and the runtime disagree.
**Location**: epic lines 31–33, 259–266; `tech-stack.md` lines 26, 36–38
**Severity**: Minor (intentional + mitigated — **not** a defect)
**Recommendation**: No change to Epic 1. This is a locked, elicited PRD decision (PRD Change Log decision
#3) with Story 1.5 (operator/version verification) + Epic 5 (`tech-stack.md` reconciliation, FR16/NFR8) as
the closing mitigation. Recommendation is to ensure the Epic 5 / Story 5.1 reconciliation actually closes
the loop so the docs stop contradicting the lockfile, and that Story 1.5's findings feed it.
**Reference**: `tech-stack.md` lines 26/36–38; PRD lines 78–80 & 156–160 (locked decision); epic Story 1.5

### M4 — PRD over-claims Epic 1's NFR coverage (NFR7); epic file is correct

**Issue**: The PRD's Epic 1 line claims coverage of "FR1–FR11, **NFR1–NFR7**, NFR9, CR1–CR5" (PRD line
461), but **NFR7** (the smoke-test invocation must emit visible traces) cannot be satisfied until
observability is installed in **Epic 3**. The epic file itself is correct — it does **not** claim NFR7
in its Definition of Done, and Story 1.6 only asserts "listed and invocable," not "traced."
**Location**: PRD line 461 (mapping overstatement); epic lines 271–281 (DoD — correctly omits NFR7)
**Severity**: Minor (PRD-level mapping note; no epic defect)
**Recommendation**: When the PRD is next touched, narrow Epic 1's NFR parenthetical to the NFRs actually
achievable without observability (e.g. NFR1–NFR6, NFR9), moving NFR7 to Epic 3's mapping. No action needed
on the epic.
**Reference**: PRD lines 261–263 (NFR7 definition), 464–465 (Epic 3 = observability); epic DoD lines 271–281

### M5 — `completion_percentage` lives in the body, not frontmatter (cosmetic)

**Issue**: Progress is tracked in the body ("**Epic Progress**: [0%]", line 285) rather than a
frontmatter `completion_percentage` field. The frontmatter uses `estimated_stories: 6` (which correctly
matches the 6-story breakdown).
**Location**: epic lines 1–11 (frontmatter) vs line 285 (body)
**Severity**: Minor
**Recommendation**: Optionally add `completion_percentage: 0` to frontmatter for tooling consistency with
the registry/automation. Not required.
**Reference**: epic-registry workflow (machine-readable status)

---

## Conflict Analysis

### Registry Conflicts

**None.** Epic 1's registry entry (`docs/development/epic-registry.md` line 21) is accurate and current:
- Title "Mastra Runtime Foundation" matches the epic `title` field. ✅
- Domain `platform` matches frontmatter `domain`. ✅
- Status `📋 Planned` matches frontmatter `status`. ✅
- Location matches the actual directory. ✅
- Epic number `1` is unique; Epics 2–5 (Composite Storage, Observability & Logging, Memory/Evals/Editor,
  Docs Reconciliation) are distinct layers with **no scope overlap** — the epic explicitly scopes them out
  (lines 41–50). ✅

### Codebase Duplication

**No existing implementation found** for anything the epic plans to build:
- No `src/` tree, no `src/mastra/` — confirmed (nothing to duplicate for Story 1.4). ✅
- No `tsconfig.json` — confirmed (Story 1.2 is net-new). ✅
- No dependencies in `package.json` (only `"type": "module"` + stub `test`) — confirmed (Story 1.1 is
  net-new). ✅
- No `.env.example` / `.gitignore` runtime entries — Story 1.3 is net-new. ✅
- `provider-registry.mjs` referenced by FR7 / Story 1.4 AC2 **exists** at
  `.agents/skills/mastra/scripts/provider-registry.mjs` — the reference is valid. ✅

### Architecture Violations

**One deliberate, documented deviation** (see M3) — the `@latest` vs pinned-`1.36.0` policy. No
unintentional violations. Conformance is otherwise strong:
- `src/mastra/{index.ts, agents/, tools/, public/}` layout matches `source-tree.md`. ✅
- Kebab-case `<name>-agent.ts` / `<name>-tool.ts`, named exports, additive registration — matches
  `source-tree.md` §Registration and §"Where things go". ✅
- `.gitignore` patterns `src/mastra/public/{*.db,*.duckdb,*-memory.db}` match `source-tree.md` line 17. ✅
- tsconfig shape (ES2022 / `bundler` / strict / `noEmit` / extension-less imports) matches `tech-stack.md`
  §Languages exactly. ✅

---

## Architecture Audit

> Note: the generic `.claude/*.md` backend/database/testing docs and `routing-and-file-structure.md` from
> the review skill's default list **do not apply** to this repo — `syntact` is the Mastra setup repo, not
> the NestJS/RN app. The governing architecture sources are the concept docs the epic itself cites.

| Doc                                              | Status | Notes                                                                          |
| ------------------------------------------------ | ------ | ------------------------------------------------------------------------------ |
| `docs/architecture/concepts/source-tree.md`      | ✅     | Layout, naming, registration, gitignore patterns all conform.                  |
| `docs/architecture/concepts/tech-stack.md`       | ⚠️     | tsconfig/zod/scripts conform; `@mastra/core` version policy deliberately deviates (M3). |
| `docs/architecture/concepts/coding-standards.md` | ✅     | ESM-only, zod-on-every-tool, named exports, additive registration honored.     |
| `docs/development/git-strategy.md`               | ✅     | CR4/NFR9 require Gitflow + Conventional Commits; exists and is referenced.      |
| `docs/development/epic-registry.md`              | ✅     | Entry accurate; number unique; no overlap.                                     |

---

## Story Coverage Matrix

(Pre-story review — no `story.*.md` files exist yet; coverage assessed at the Stories Breakdown level.)

| Epic Deliverable (FR)                                  | Story | Status     |
| ------------------------------------------------------ | ----- | ---------- |
| Runtime deps + scripts + engines (FR1/FR2/FR3)         | 1.1   | ✅ Mapped  |
| Strict ESM tsconfig (FR4)                              | 1.2   | ✅ Mapped  |
| `.env.example` + `.gitignore` (FR7/FR8/FR9)            | 1.3   | ✅ Mapped  |
| `src/mastra/` root + weather agent/tool (FR5/FR6/FR10) | 1.4   | ✅ Mapped  |
| Operator/version verification spike (FR11)             | 1.5   | ✅ Mapped  |
| Studio smoke test + sign-off (FR17)                    | 1.6   | ✅ Mapped  |

All Epic 1 functional requirements are mapped. NFR7 (trace visibility) is correctly **not** mapped here —
it belongs to Epic 3 (see M4).

---

## Mermaid Diagram Audit (Step 5.5)

**Verdict: Pass.** One ` ```mermaid ` block ("Epic 1 — Mastra Runtime Foundation: Value Stream", lines
216–239):
- Syntactically valid `flowchart TD` with valid `config:` frontmatter.
- All six nodes (S1–S6) map to real stories 1.1–1.6; no orphan or phantom nodes.
- Edges (`S1→S2`, `S1→S5`, `S2→S4`, `S3→S4`, `S4→S6`, `S5→S6`) exactly match the prose "Architectural
  assumptions" (lines 241–245), including S3 (1.3) as an independent parallel track with no inbound edge.
- The diagram **adds information** beyond the table (parallelism + the analysis-only styling of S5) — keep
  it; do not remove.

---

## Internal Consistency Check

| Check                                              | Result                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| `estimated_stories: 6` vs stories defined          | ✅ 6 stories                                                     |
| Stories Overview table vs detailed story sections  | ✅ 1.1–1.6 consistent                                            |
| Mermaid edges vs prose dependency map              | ✅ Match                                                         |
| Success criteria covered by stories                | ✅ boots/invocable/builds → 1.6; type-clean → 1.2/1.4; reproducible → 1.1 |
| DoD references all 6 stories                        | ✅                                                               |
| Out-of-scope items implemented by a story          | ✅ None (clean)                                                  |
| Frontmatter `status` vs registry `status`          | ✅ Both `📋 Planned`                                             |
| Filename vs `epic_number`/title                    | ✅ `epic.1.mastra-runtime-foundation` ↔ `epic_number: 1`         |

---

## Epic Split Assessment

**No split needed.** 6 stories exceeds the usual 1–3 brownfield guideline but stays ≤ 8; the epic
pre-empts the concern with an explicit "Note on size" (lines 60–62) framing it as the indivisible
"minimal runnable runtime" increment. Single domain (runtime foundation), ~2-week timeline. The 6-signal
complexity rubric that produced the 5-epic split lives in the PRD (lines 443–455) and is sound.

---

## Recommended Actions (Prioritised)

All Minor — none block story writing. In rough priority order:

1. **(M3)** Ensure Story 1.5 findings feed Epic 5 / Story 5.1 so the `tech-stack.md` `@mastra/core`
   version is reconciled to the lockfile and the docs stop contradicting the runtime. *(track, not edit)*
2. ✅ **(M2)** Add `dependencies: []` to the epic frontmatter. *(applied 2026-06-01)*
3. **(M4)** When the PRD is next edited, narrow Epic 1's NFR parenthetical (move NFR7 to Epic 3). *(PRD edit, not epic)*
4. **(M1)** Add `docs/templates/epic-template.md` (or document the governing format) for future reviews.
5. ✅ **(M5)** Add `completion_percentage: 0` to frontmatter for tooling consistency. *(applied 2026-06-01)*

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).
- **Branching**: Stay on `develop` — no feature branch created; epic frontmatter left untouched unless
  explicitly requested.
- **Tech-stack version deviation (M3)**: Treated as accepted-by-design per the PRD's locked Change Log
  decision #3; surfaced as an observation, not re-litigated.

---

## Epic Split Recommendation

Not applicable — see Epic Split Assessment above.
