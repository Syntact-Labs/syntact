# Task Review Report: Task 105 — In-run cost/rate controls & observability metric contract

**Reviewed:** 2026-07-11
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** GOOD (post-revision)

---

## Executive Summary

Task 105 was structurally sound but framed for a single company deployment: it baked in an
infrastructure-specific sink decision (routed "→ Daniel"), a "no-CRD" cluster constraint, named a specific
monitoring stack (Loki / Grafana / Metabase / vLLM), committed to a "conservative production default"
ceiling, and — critically — instructed the implementer to "mirror the loop-cap HALT return exactly," which
would have wired the budget kill through the **interactive** `suspendOnHalt` path rather than task.96's
**non-interactive** `infra-error` preserve-return. This review applies the user's 2026-07-11 reframe:
syntact is a portable framework, so portable seams + documented contracts stay in-repo and company/infra
specifics are pushed to the deployer. All company references were deleted, the halt-shape conflict was
resolved to a clean non-interactive terminal, the mechanism was set to ship uncapped-by-default, and the
metrics contract was retargeted to a new portable `docs/deployment/observability-metrics-contract.md`.

**Critical Issues:** 2 (both resolved) 🚨
**Important Issues:** 4 (all resolved) ⚠️
**Optional Improvements:** 2 (applied) 💡

**User Clarifications:** 1 governing decision (the reframe) applied verbatim; no interactive Q&A (directed revision)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Primary User Decision — Portability Reframe (2026-07-11)

**Decision (applied verbatim):** syntact is a portable Mastra workflow framework deployable to ANY cloud
or local infrastructure. Therefore:

1. **Reframe** — portable seams + documented contracts stay in-repo; company/infra specifics are pushed to
   the deployer.
2. **New neutral deployment tree** — portable deployment docs live in a new `docs/deployment/` tree
   (index.md + deployment-contract.md + model-provider-contract.md + storage-state-contract.md +
   observability-metrics-contract.md). Task 105 authors **only** `observability-metrics-contract.md`.

   > **Scope tightened (2026-07-11):** the deployment target is now pure Docker/Kubernetes, with source
   > control and a project tracker treated as optional framework integrations rather than deployment
   > requirements. Sibling tasks 102, 106, and 107 were removed, and the `tracker-provider-contract.md`,
   > `approval-policy.md`, and `acceptance-criteria.md` docs no longer exist — the tree above is the full
   > canonical set of five.
3. **Delete company specifics entirely** — remove 'Daniel' / the company sink decision, the 'no-CRD'
   constraint, and any specific monitoring-stack wiring (Loki / Grafana / Metabase / vLLM / RAPP-544 / T8).

**Impact:** governs every section. The "Open Questions & Inputs Needed (→ Daniel / → stakeholders)" block
became "Deployer-Owned Configuration"; the "exporter/sink decision" became an "exporter/sink
recommendation (ADR-note)"; the metric contract target moved from `docs/production/` to
`docs/deployment/observability-metrics-contract.md`.

### Governing constraints (applied)

- Budget breach = a **clean, non-interactive INCONCLUSIVE terminal** (`budget-exceeded`, modelled on
  task.96 `infra-error` — a plain `setState`+return), NOT an interactive suspend. The "mirror the loop-cap
  HALT verbatim" instruction was removed and the conflict resolved explicitly.
- Budget checks fire at **loop-body checkpoints only**; intra-agent-call wedge bounding is OUT of scope —
  Motivation #1 / Benefit #1 softened to match.
- **Ship uncapped-by-default** — `PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS` unset by default; a
  deployer derives a ceiling from their own baseline trend (documented, no baked company number).
- Metrics contract is **provider-neutral** — recommend a Prometheus-text `/metrics` route as the generic
  contract; scrape/sink wiring is the deployer's; exporter/sink recorded as an ADR-note.
- Mechanical fixes: `## Progress Tracking` + `## References` sections; body cross-reference to issue #402;
  reuse `state.startedAt` (pipeline-state.ts:261) for the duration bound; add the `steps/` directory path
  to `finalise-step.ts` / `commit-step.ts` citations.

---

## 1. Template Structure Compliance

**Status:** PASS (post-revision)

### Issues (pre-revision)

#### Important
- **Missing `## Progress Tracking` section** — required by the task template; absent.
- **Missing `## References` section** — required by the task template; absent.
- **No body cross-reference link to GitHub issue #402** — frontmatter carried `github_issue: 402` and the
  Change Log mentioned `(#402)`, but the body had no linked reference, which a review pass would flag.

### Recommendations (applied)
1. Added `## Progress Tracking` (phase + test + docs checklist) — _mechanical fix._
2. Added `## References` with the issue link, plan link, roadmap source, deployment-tree target, task.96
   precedent, accounting anchors, `state.startedAt`, and loop-cap position precedent — _mechanical fix._
3. Added `**GitHub issue:** [#402](https://github.com/Gamaroff/syntact/issues/402)` to `## References`
   — _mechanical fix._

Frontmatter conformance is otherwise good: `type: task`, `description`, `status: planned`, priority,
effort, and `github_issue` all present. The `description` was rewritten to reflect the uncapped-default +
provider-neutral stance.

---

## 2. Technical Accuracy

**Status:** ACCURATE (post-revision)
**Hallucinations Detected:** 0

### Issues (pre-revision)

#### Critical
- **Halt-shape conflict (contradicts the non-interactive requirement).** The plan instructed: "mirror the
  loop's existing HALT return/`setState` shape verbatim" and "mirror the `MAX_ITER` / `MAX_QA_CYCLES` halt
  return exactly." Verified against source: those loop-cap HALTs route through `onHaltAt` → `suspendOnHalt`
  (`qa-loop-body-step.ts:497–568`), an **interactive suspend/resume** that waits for an operator
  continue/override/abort decision. Copying that shape would make the budget kill interactive — the exact
  opposite of the required clean, non-interactive terminal. task.96's `infra-error`, by contrast, is a
  plain `setState`+return (a preserve-RETURN, not a `bail`; confirmed by
  `qa-loop-body-step.harness.ts:601–650`).
  - **Location:** plan Phase 1, Exact changes step 3 (code block + notes); task doc Technical Background.
  - **Resolution:** rewrote the plan code block and added an explicit "Conflict resolution — halt shape"
    note directing the implementer to copy the task.96 `infra-error` preserve-return and NOT route through
    `suspendOnHalt`. The task doc's Technical Background and Design Considerations now state the same
    distinction; Files Summary / Success Criteria reinforce "plain `setState`+return."

#### Important
- **Wrong duration-bound source.** The plan invented a `runStartedAt` variable "seeded at run start."
  Verified that `state.startedAt` (ISO run-start, `pipeline-state.ts:261`) already exists for exactly this
  purpose (audit report NFR7).
  - **Resolution:** replaced all `runStartedAt` references with `state.startedAt` / `Date.parse(...)`;
    added it to the anchor points, References, and both risk mitigations (duration bound survives resume).
- **Incomplete file citations.** `finalise-step.ts:342` and `commit-step.ts:248` were cited without their
  directory; both live in `src/mastra/pipeline/steps/`.
  - **Resolution:** added the `steps/` path to every citation in both files.

### Verified-correct anchors (unchanged)
`readRunTokenUsage` / `RunTokenUsage` (`usage-accounting.ts`), `INFRA_ERROR_TERMINAL_REASON` +
`classifyRunOutcome` (`run-outcome.ts`), the enum-sync contract (`pipeline-state.ts:78–95`), and the
observability wiring (`index.ts:111–121`) all check out. No invented libraries or APIs.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (post-revision)

### Issues (pre-revision)

#### Important
- **"Conservative production default" ceiling** contradicts the portability stance — it bakes an
  implicit company number and makes the mechanism fire out of the box.
  - **Resolution:** reworded to **ship uncapped by default** (`undefined` bounds, no `DEFAULT_MAX_*`
    number). Env resolution now yields `undefined` when a var is absent; `isRunOverBudget` returns `false`
    on undefined bounds; a deployer opts in. Applied across deliverables, Scope, Breaking Changes, Phase 1,
    Success Criteria, Risk 1, and Testing.

#### Optional
- **Intra-call wedge over-claim.** Motivation #1 and Benefit #1 implied the cap bounds a "wedged agent
  inside a single iteration." The mechanism checks only at loop checkpoints.
  - **Resolution:** softened both to "bounds cost at loop checkpoints; a single in-flight call still runs
    to its own timeout," and added an explicit Out-of-Scope bullet for intra-agent-call wedge bounding.

The three phases remain well-scoped with concrete files, checkbox changes, and a typed predicate example.
Phase 2/3 now target `docs/deployment/observability-metrics-contract.md`.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (post-revision)

### Issues (pre-revision)

#### Important
- **Company-specific "Open Questions & Inputs Needed"** (Daniel × 3, no-CRD, Loki, Grafana vs Metabase,
  stakeholder thresholds) is inconsistent with a portable framework.
  - **Resolution:** replaced with a "Deployer-Owned Configuration (pushed to the deployer)" section
    covering scrape mechanism, log sink & dashboards, and cost ceiling + thresholds — all deferred to the
    deployer and pointed at `docs/deployment/observability-metrics-contract.md`.

#### Optional
- **Doc-target drift.** The contract/ADR deliverables pointed at `docs/production/`, mixing the roadmap
  location with the new portable contract location.
  - **Resolution:** all contract/ADR deliverables now name `docs/deployment/observability-metrics-contract.md`;
    `docs/production/` is retained only for the legitimate roadmap-source citations (A9/A10/R4) and the
    A9/A10 status update. Added a Files-Summary note describing the full `docs/deployment/` tree and
    clarifying task 105 authors only the observability file (the sibling files are other tasks'
    deliverables — consistent with the canonical five-doc layout after the scope was tightened to pure
    Docker/K8s deployment and tasks 102/106/107 were removed).

Testing Strategy, Success Criteria, and Files Summary were all re-aligned to the uncapped-default +
provider-neutral + non-interactive terminal shape, including new assertions for the uncapped-default path
(no terminal fires when unset).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (post-revision)

### Adjustments applied
- **Risk 1 ("too-low ceiling kills healthy runs")** re-scored from Probability Medium to **Low (opt-in)**
  — with the ceiling unset by default, no healthy run is killed out of the box; the risk applies only to a
  deployer who sets a ceiling. Mitigation now points at deployer baseline-trend guidance rather than a
  baked default.
- **Risk 2 ("budget check fires on wrong path / resume")** mitigation rewritten to name the
  non-interactive `infra-error` preserve-return shape (not `suspendOnHalt`) and the durable `state.startedAt`
  baseline.
- **Low-risk items 3–5** reframed away from company/stakeholder specifics to deployer-owned scraping, an
  ADR-note recommendation (no committed sink), and uncapped-default guidance (the deployer derives any
  ceiling from their own baseline).
- **Rollback triggers** genericised ("a deployer-set ceiling" / "as a deployer wires their own stack").

Rollback plan remains sound: additive, no data migration, env-only or `git revert`.

---

## Summary of Recommendations

### Must Fix (Critical) — 2 issues (resolved)
1. Resolve the halt-shape conflict — budget kill uses the task.96 `infra-error` **non-interactive
   preserve-return**, NOT the loop-cap `suspendOnHalt` path. ✅
2. Strip all company/infra specifics (Daniel, no-CRD, Loki/Grafana/Metabase/vLLM, RAPP-544/T8) and push
   them to the deployer. ✅

### Should Fix (Important) — 4 issues (resolved)
1. Ship uncapped-by-default; document deployer ceiling derivation (no baked number). ✅
2. Retarget the metrics contract + ADR-note to `docs/deployment/observability-metrics-contract.md`. ✅
3. Reuse `state.startedAt` (pipeline-state.ts:261) for the duration bound (drop invented `runStartedAt`). ✅
4. Add `## Progress Tracking` + `## References`; add the #402 body cross-reference. ✅

### Consider (Optional) — 2 items (applied)
1. Soften Motivation #1 / Benefit #1 (loop-checkpoint bounding, not intra-call); add explicit out-of-scope
   bullet. ✅
2. Add `steps/` directory path to `finalise-step.ts` / `commit-step.ts` citations. ✅

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10 (Progress Tracking + References + issue link added)
- Technical Accuracy: 9/10 (halt-shape conflict resolved against verified source; anchors accurate)
- Implementation Clarity: 9/10 (uncapped-default + non-interactive terminal now unambiguous)
- Consistency: 9/10 (portable framing throughout; doc targets aligned)
- Risk Management: 9/10 (risks re-scored for opt-in default; rollback additive)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** The blocking contradiction (interactive vs non-interactive terminal) is resolved with
source-verified anchors, and the portability reframe is applied consistently. The one residual dependency
is authoring `docs/deployment/observability-metrics-contract.md` and its `index.md` link at implementation
time (out of scope for this revision, which is not permitted to create those files).

---

## Next Steps

Task is ready for implementation. The developer should:

1. Follow Phase 1 → 2 → 3; keep the budget kill as a plain `setState`+return (task.96 `infra-error` shape),
   never `suspendOnHalt`.
2. Resolve the ceiling to `undefined` when the env var is unset (uncapped); do not bake a default number.
3. Compute the duration bound from `state.startedAt`.
4. Author `docs/deployment/observability-metrics-contract.md` (contract + alert conditions + exporter/sink
   ADR-note + deployer ceiling-derivation guidance) and link it from `docs/deployment/index.md`.
5. Check off Progress Tracking as phases land; run typecheck / lint / tests (modulo documented pre-existing
   develop reds).

---

## Review Metadata

- **Reviewer:** review-task (Option A: Comprehensive Report)
- **Review Date:** 2026-07-11
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.105.in-run-cost-controls-metric-contract/task.105.in-run-cost-controls-metric-contract.md`
- **Plan File:** `docs/tasks/task.105.in-run-cost-controls-metric-contract/task.105.plan.in-run-cost-controls-metric-contract.md`
- **Source Anchors Verified:** `pipeline-state.ts:261` (`state.startedAt`), `qa-loop-body-step.ts:497–568`
  (`suspendOnHalt`), `qa-loop-body-step.harness.ts:601–650` (`infra-error` preserve-return),
  `src/mastra/pipeline/steps/{finalise,commit}-step.ts`, `run-outcome.ts`, `usage-accounting.ts`
- **Changes Applied:** both task documents revised in place (not on `develop` mutations beyond the task
  directory; no branch/commit/PR/tracker-sync per constraints)
