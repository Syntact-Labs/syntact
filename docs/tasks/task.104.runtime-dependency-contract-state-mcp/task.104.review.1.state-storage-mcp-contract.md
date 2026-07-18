# Task Review Report: Task 104 — Storage/state backend contract + selection seam & MCP surface

**Reviewed:** 2026-07-11
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 104 was reframed from a company-specific "runtime dependency audit" (which backend to provision for a
named deployment target, gated on external stakeholder answers) into a **portable framework task**: build an
additive `resolveStorageBackend` selection seam with a local-file default, document the storage/state backend
contract generically in the new neutral `docs/deployment/` tree, and keep the MCP-surface audit as an in-repo
deliverable. The reframe resolves the prior build-vs-spec ambiguity toward **BUILD** and removes every
dependency on infrastructure specifics by pushing them to the deployer.

> **Scope note (post-review):** The `docs/deployment/` scope was subsequently tightened to pure Docker/Kubernetes
> deployment — sibling tasks 102, 106, and 107 were removed, and source control and a project tracker are treated
> as **optional** framework integrations, never deployment requirements. The remaining `docs/deployment/` tree is
> exactly `index.md`, `deployment-contract.md`, `model-provider-contract.md`, `storage-state-contract.md` (this
> task), `observability-metrics-contract.md`; `tracker-provider-contract.md`, `approval-policy.md`, and
> `acceptance-criteria.md` no longer exist and are not referenced.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all resolved in this revision)
**Optional Improvements:** 2 💡

**User Clarifications:** 1 governing decision (the portability reframe, applied verbatim)
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Primary User Decision — Portability Reframe (2026-07-11, applied verbatim)

**Decision:** syntact is a portable Mastra workflow framework deployable to any cloud or local
infrastructure. Portable seams + documented contracts stay in-repo; company/infrastructure specifics are
pushed to the deployer.

- **D1 — Reframe.** Retarget the task from "audit which backend a specific deployment needs" to "expose a
  portable, documented storage-backend seam + contract". **Impact:** Overview, Motivation, Scope, and all
  three phases rewritten; the deliverable is now a code seam + a generic contract doc, not a stakeholder-gated
  written decision.
- **D2 — Neutral deployment tree.** Portable deployment docs live in a new `docs/deployment/` tree; task 104
  authors `docs/deployment/storage-state-contract.md`. **Impact:** Files Summary, Phase 3, and References now
  target `docs/deployment/storage-state-contract.md` and reference the sibling contract files without creating
  them.
- **D3 — Delete company specifics entirely.** Remove 'Daniel' / company-platform-backend specifics, the
  named deployment target, the fixed platform-backend set, the "seven MCP servers" framing, the RAPP/T14/T15
  card IDs, and any single-cluster / k8s-Secret-vs-Vault assumption. **Impact:** all such references removed;
  connection-detail injection and backend choice are now stated as deployer decisions. `MASTRA_PLATFORM_ACCESS_TOKEN`
  is kept **only** as a generic optional Mastra Cloud exporter toggle (a stock Mastra feature), explicitly
  called out as orthogonal and untouched.
- **D4 — Build the seam.** Resolve build-vs-spec toward BUILD: land the additive `resolveStorageBackend`
  selection seam (`SYNTACT_STORAGE_BACKEND`, `local` default, byte-for-byte unchanged when unset) + a unit
  test. **Impact:** Phase 1 is now a code deliverable with a concrete resolver signature and a regression test;
  Testing Strategy and Success Criteria updated accordingly.
- **D5 — Generic observability requirement.** Name the multi-GB observability retention/rotation as a generic
  requirement in the contract (the deployer's backend concern) — do not design a specific policy. **Impact:**
  Performance success criterion and Phase 3 step 3 reworded to a requirement, not a policy.

---

## 1. Template Structure Compliance

**Status:** PASS (after revision)

### Issues

#### Important
- **Missing `## Progress Tracking` section** — the template requires it; the original doc had none. **Resolved:**
  added a phase-keyed Progress Tracking checklist.
- **Missing `## References` section** — the template requires it. **Resolved:** added a References section listing
  the audited source files, the sandbox precedent, the `docs/deployment/` tree, the roadmap lineage, and issue #401.
- **No body cross-reference to GitHub issue #401** — frontmatter carried `github_issue: 401` but no in-body link.
  **Resolved:** added `**GitHub Issue:** [#401](…/issues/401)` in the header and again in References (2 occurrences).

#### Optional
- OKF frontmatter conforms (`type: task`, `description`, `id`, `title` all present); `description` was updated to
  match the reframed scope.

### Recommendations (Based on User Decisions)
1. **Sections added** — Progress Tracking + References now present. _Per mechanical-fix directive._
2. **#401 body link inserted** — passes the tracker-linkage cross-reference check. _Per mechanical-fix directive._

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

All technical claims were verified against the live codebase during review:

- `MastraCompositeStore` with LibSQL `file:./mastra.db` default + DuckDB `./observability.duckdb` observability
  domain — confirmed in `src/mastra/index.ts`.
- `MASTRA_PLATFORM_ACCESS_TOKEN` gates `MastraPlatformExporter` only — confirmed; correctly described as a generic
  optional Mastra Cloud toggle.
- `resolveProvider` / `SYNTACT_SANDBOX_PROVIDER` / `local` default precedent — confirmed in
  `src/mastra/pipeline/workspace/sandbox.ts`.
- MCP grep over `src/` returns no matches; `package.json` declares no MCP dependency — confirmed.
- **Phase-2 audit note tightened (Important, resolved):** the original claimed the analysis agents are "pure-reasoning
  nodes with no tools". Review found that three agents — `develop-agent`, `finalise-task-agent`, `qa-fix-task-agent`
  — **do** declare non-empty `tools`. Verified those tools are `readFileTool`/`writeFileTool`/`editFileTool` from
  `src/mastra/pipeline/tools/file-edit-tools.ts`, backed by the Mastra `WorkspaceFilesystem` — **filesystem, not
  MCP**. The revised note states this explicitly and confirms none proxy MCP, closing the one seam where a
  superficial grep could have been wrong.

### Recommendations (Based on User Decisions)
1. **Audit note now names the tool-bearing agents** and their filesystem tools — the "none" MCP conclusion is
   falsifiable and complete. _Per mechanical-fix directive._

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Phase 1 (build the seam) has a concrete resolver signature, the routing change, and the regression test.
- Phase 2 (MCP audit) has the exact reproducible commands + the tool-bearing-agent inspection step.
- Phase 3 (contract doc) enumerates the backend requirements traced to code, the seam documentation, the generic
  observability requirement, and the MCP result.
- The plan file mirrors the task doc phase-for-phase and adds the resolver code sketch and sequencing.

### Recommendations
1. **Sequencing clarified** — Phases 1 and 2 are parallel; both feed Phase 3. The prior external-stakeholder gate
   is removed (every decision is settled by in-repo evidence).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary, phases, Testing Strategy, Success Criteria, and Progress Tracking all agree on the three
  deliverables (seam + unit test, MCP audit result, contract doc).
- Breaking Changes / Rollback correctly reduced to "additive `local`-defaulting seam + documentation".
- No residual references to the removed company specifics (verified by grep: `daniel|rebirth|rapp-|helm|gitops|vault|namespace|t14|t15|k8s secret|seven mcp` → none).

#### Optional
- 💡 The contract file itself (`docs/deployment/storage-state-contract.md`) is intentionally **not** created by this
  review (out of the task-dir edit scope). It is referenced as the Phase-3 deliverable.
- 💡 A tiny risk remains that the sibling `docs/deployment/index.md` link target does not exist yet at implementation
  time; the task references it as "authored elsewhere", which is the correct decoupling.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- The dominant risk (seam changing default behaviour) is pinned by the `local` default + a unit test.
- The MCP-under-count risk is closed by the explicit tool-bearing-agent inspection.
- A new, reframe-specific risk was added: "over-documenting a specific managed backend leaks infrastructure choice
  back into the repo" — mitigated by the contract stating only what a backend must *provide*.
- Rollback is low-cost and cannot silently alter local-file behaviour.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied in this revision)
1. Add `## Progress Tracking` + `## References` sections. **Applied.**
2. Add the #401 body cross-reference link. **Applied.**
3. Tighten the Phase-2 audit note to name the tool-bearing agents (`develop-agent`/`finalise-task-agent`/`qa-fix-task-agent`)
   and confirm their filesystem tools do not proxy MCP. **Applied.**

### Consider (Optional) — 2
1. When authoring `docs/deployment/storage-state-contract.md`, ensure the `index.md` link target is created (or
   stub it) so the tree resolves.
2. Consider a one-line note in the contract on how a deployer maps `SYNTACT_STORAGE_BACKEND` values to concrete
   backends (kept out of the repo, but a naming convention helps deployers).

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**
- Template Compliance: 9/10 (sections + tracker link added)
- Technical Accuracy: 9/10 (all claims code-verified; audit note tightened)
- Implementation Clarity: 8/10 (concrete resolver + test; contract doc scoped)
- Consistency: 8/10 (no residual company specifics; deliverables aligned)
- Risk Management: 8/10 (local default pinned; portability leak risk added)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and no critical issues. The task is now a portable,
self-contained BUILD with in-repo evidence for every decision.

**Justification:** The portability reframe removed all external gating and hallucination surface; the seam mirrors
an existing, tested precedent (`resolveProvider`), and the MCP audit is fully falsifiable against the live tree.

---

## Next Steps

Task is ready for implementation. The developer should:
1. Build `resolveStorageBackend` in `src/mastra/index.ts`, routing the `MastraCompositeStore` through it with a
   `local` default identical to today's construction.
2. Add the co-located unit test pinning the `local` default and unchanged composite-store construction.
3. Re-run the MCP audit (grep + `package.json` scan + tool-bearing-agent inspection) and record the empty surface.
4. Author `docs/deployment/storage-state-contract.md` (backend contract + seam + observability retention requirement
   + MCP result), ensuring the `docs/deployment/index.md` link target resolves.
5. Keep `npm test` / `npm run typecheck` / `npm run lint` green.

---

## Review Metadata

- **Reviewer:** review-task (automated, Option A comprehensive report)
- **Review Date:** 2026-07-11
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.104.runtime-dependency-contract-state-mcp/task.104.runtime-dependency-contract-state-mcp.md`
- **Plan File:** `docs/tasks/task.104.runtime-dependency-contract-state-mcp/task.104.plan.runtime-dependency-contract-state-mcp.md`
- **Source Consulted:** `src/mastra/index.ts`, `src/mastra/pipeline/workspace/sandbox.ts`, `src/mastra/pipeline/tools/file-edit-tools.ts`, `src/mastra/agents/develop-task/*`, `src/mastra/agents/develop-story/*`, `src/mastra/pipeline/tracker/*`, `package.json`, `docs/production/production-roadmap.md`
</content>
