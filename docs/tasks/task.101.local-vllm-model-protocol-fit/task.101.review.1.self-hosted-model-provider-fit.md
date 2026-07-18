# Task Review Report: Task 101 — Self-hosted / OpenAI-compatible model-provider fit

**Reviewed:** 2026-07-11
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** GOOD (post-revision)

> **Scope tightened (2026-07-11, post-review):** sibling tasks 102/106/107 (and their `tracker-provider-contract.md` / `approval-policy.md` / `acceptance-criteria.md` docs) were removed; task.101 was kept and scrubbed for pure Docker/K8s deployment readiness. Latency/cost threshold-setting is now the deployer's, task.105 owns any in-run ceiling, and the "Related deployment-contract tasks" list is narrowed to 103/104/105. Historical mentions of task.107 below record the earlier review.1 pass and are retained as an audit trail.

---

## Executive Summary

Task 101 was originally scoped as "Local vLLM model & protocol fit" — a single-company, single-cluster deliverable that baked in a specific production endpoint, a named platform owner, roadmap-track identifiers, and a hard dependency on one deployment's infrastructure. Because syntact is a **portable** Mastra workflow framework that must deploy to any cloud or local infrastructure, that framing made the task un-shippable as repo content. This review applies the user's 2026-07-11 infra-agnostic reframe: the portable seam + documented contract stay in-repo; all company/infra specifics are pushed to the deployer as env config. The task now delivers a generic, env-driven OpenAI-compatible model-provider seam (vLLM as one reference example among Ollama / TGI / LM Studio / any OpenAI-compatible or cloud endpoint) plus a deploy-time contract at `docs/deployment/model-provider-contract.md`, with the input-gated live capability run de-scoped to a PENDING follow-up so the seam + contract + unit work is autonomously finalisable.

**Critical Issues:** 4 🚨 (all resolved in this revision)
**Important Issues:** 5 ⚠️ (all resolved in this revision)
**Optional Improvements:** 2 💡

**User Clarifications:** 1 governing decision (infra-agnostic reframe) applied verbatim across both documents
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (seam + contract + unit + connectivity are autonomously finalisable; the live capability run is an explicit deployer-gated follow-up)

---

## User Decisions & Clarifications

### Primary Decision: Infra-agnostic reframe (2026-07-11)

**Decision (applied verbatim):**
- **Reframe** — portable seams + documented contracts stay in-repo; company/infra specifics are pushed to the deployer.
- **Portable deployment docs** live in a NEW neutral `docs/deployment/` tree (NOT `docs/production/`, which is the company roadmap).
- **DELETE company-specific references ENTIRELY** (no example appendix): remove all mentions of the company platform product, the specific hosting provider / cluster names, the artifact registry, the Helm/Argo deployment tickets, the named platform owner, company tenant/wallet identifiers, specific model endpoints/catalogues, the "no-CRD" constraint, and any single-company/single-cluster assumption. Replace with generic env-driven contracts.

**Impact:** This is the governing decision. Every section of the task doc and plan was rewritten around it. "Local vLLM" is generalised to a generic OpenAI-compatible / self-hosted model-provider seam: a configurable base-URL provider mapper (keyless-friendly, default keyless passthrough like `viaDeepSeek`), with vLLM as one reference example. The specific endpoint URL / auth / model catalogue becomes deploy-time env config, not repo content. The in-repo deliverable retargets from a company roadmap artifact to `docs/deployment/model-provider-contract.md`.

### Secondary Decision: Filename slug

**Decision:** Keep the existing filename slug (`task.101.local-vllm-model-protocol-fit`) to avoid churn; note an optional rename (e.g. `self-hosted-model-provider-fit`) as a follow-up.

**Impact:** The document `title` and `description` were updated to the portable framing; the filenames were left unchanged. The review report itself uses the descriptive name `self-hosted-model-provider-fit`.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND → RESOLVED

### Issues

#### Critical
- **[C1] Missing `## Progress Tracking` section.** The template requires a progress-tracking section mirroring the phases; it was absent. **Resolved** — added §12 Progress Tracking with one checkbox per phase, marking Phase 3 as PENDING/follow-up.
- **[C2] Missing `## References` section.** The template requires a references section; it was absent. **Resolved** — added §13 References (issue #398, plan, the deployment-contract deliverable, the seam templates, the provider-prefix enumerations, and the sibling deployment-contract tasks 103–105).

#### Important
- **[I1] Missing body cross-reference link to GitHub issue #398.** Frontmatter carried `github_issue: 398` but the body had no markdown link. **Resolved** — added `**GitHub Issue:** [#398](https://github.com/Gamaroff/syntact/issues/398)` immediately under the status line, and again in §13 References.

#### Optional
- **[O1]** OKF frontmatter (`type: task`, `description`) is present and now updated to the portable framing.

### Recommendations Applied
1. Added Progress Tracking + References sections — _per template requirements and the mechanical-fixes brief._
2. Added the #398 body link in two places — _per the mechanical-fixes brief._

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND → RESOLVED
**Hallucinations Detected:** 0 (the routing-architecture description was accurate; the issue was company-coupling, not invention)

### Issues

#### Critical
- **[C3] Company/infra specifics baked into repo content.** The Overview, Technical Background, Open Questions table, Scope, Files Summary, and Risk table referenced a specific production endpoint URL, a named platform owner ("Daniel"), roadmap track/gate identifiers, company deployment tickets, and the company roadmap file as the in-repo deliverable. For a portable framework these are non-portable and must not be committed. **Resolved** — all removed; verified by a term sweep (`RAPP`/hosting-provider/cluster/registry/Helm/Argo/owner-name/tenant/endpoint/"no-CRD"/roadmap/track-gate all absent; the only residual match is the substring "wrapper").

#### Important
- **[I2] In-repo deliverable pointed at the company roadmap.** The original Files Summary and Phase 4 wrote task status back into `docs/production/production-roadmap.md`. **Resolved** — retargeted to authoring `docs/deployment/model-provider-contract.md` (the neutral deployment-contract tree); the roadmap row was removed.
- **[I3] Provider-prefix enumerations not tracked as changed files.** The new provider prefix must be reflected in the two canonical enumerations. **Resolved** — added `docs/architecture/concepts/tech-stack.md` (§ model-routing) and `docs/architecture/concepts/coding-standards.md` (§ structured-output providers) as Files Summary rows and as explicit Phase 2 steps, generalised to the OpenAI-compatible seam (no company name).

### Recommendations Applied
1. Stripped every company-specific reference; replaced with generic env-driven contracts — _per the reframe decision._
2. Retargeted the deliverable to `docs/deployment/model-provider-contract.md` — _per the canonical deployment layout._
3. Added the two provider-prefix enumeration files to the Files Summary + plan — _per the mechanical-fixes brief._

**Accuracy note:** The retained technical background (the `resolveTierModel` mapper chain, `viaOpenRouter`/`viaDeepSeek`/`viaOpenModel`, the `jsonStructuredOutput`/`extractJsonObject` + `tool-call-repair` scar tissue, the task.96 transport-resilience seam) was verified against `src/mastra/agents/model-config.ts`, `src/mastra/pipeline/agents/require-agent-object.ts`, and `src/mastra/pipeline/tools/tool-call-repair.ts` — all correct and portable, so retained.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (post-revision)

### Issues

#### Critical
- **[C4] Live-endpoint validation blocked autonomous finalisation.** The original plan made the whole task un-finalisable until two external, company-supplied inputs (endpoint catalogue/auth + ratified mapping) landed, and surfaced this via a blocking banner naming a specific owner. **Resolved** — the seam + contract + unit + connectivity work (Phases 1, 2, 4) is now explicitly autonomously finalisable and can run against any stand-in OpenAI-compatible endpoint (local vLLM/Ollama/TGI/LM Studio or OpenRouter); the live capability run (Phase 3) is de-scoped as a PENDING follow-up gated only on a deployer supplying an endpoint. Deploy-time inputs are recast as an env-config table (D1–D4) documented in the contract doc, not a blocking owner-assignment table.

#### Important
- **[I4] Keyless default not specified.** The original left keyless-vs-throw as an open question tied to one deployment's auth stance. **Resolved** — the new mapper `viaOpenAiCompatible` defaults to **keyless passthrough** (mirroring `viaDeepSeek`), self-host friendly; throw only when the prefix is requested with no base URL set. Specified in Scope, Phase 2, plan, and unit-test coverage.
- **[I5] task.107-vs-task.105 cross-reference conflated.** The original routed all latency/cost concerns to task.107. **Resolved** — split per the mechanical-fixes brief: threshold **agreement** → task.107 (`acceptance-criteria.md`); in-run **enforcement / ceilings** → task.105 (`observability-metrics-contract.md`). Applied consistently in the deploy-time-inputs table (D4), Scope out-of-scope, Phase 3 step 4, Success Criteria, Risk table, and the plan.

### Recommendations Applied
1. De-scoped the live run as PENDING; made Phases 1/2/4 autonomously finalisable — _per the mechanical-fixes brief._
2. Defaulted the mapper to keyless passthrough — _per the mechanical-fixes brief._
3. Corrected the task.107/task.105 split — _per the mechanical-fixes brief._

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (post-revision)

### Issues

#### Important
- **[I-consistency]** The generic provider prefix/mapper/env-var/script names are now used identically across the task doc, the plan, the Files Summary, Progress Tracking, and References: prefix `openai-compatible/`, mapper `viaOpenAiCompatible`, env `OPENAI_COMPATIBLE_BASE_URL` / `OPENAI_COMPATIBLE_API_KEY`, lister `scripts/list-openai-compatible.ts`, run report `docs/testing/dogfood-run-<date>-openai-compatible.md`. **Resolved / verified.**

#### Optional
- **[O2]** The task references `docs/deployment/index.md` and `deployment-contract.md` (task 103) as sibling context. These files do not yet exist — this is intentional (the task describes future work and only *references* the canonical layout; it must not create those files). No action.

### Recommendations Applied
1. Naming made internally consistent across both documents — _reviewer normalization._

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (post-revision)

### Issues

#### Important
- The Risk table previously carried a company-input-dependency row ("External inputs late — Daniel") and an owner-named R1 escalation path. **Resolved** — generalised: R1 escalation is now provider-neutral (fall back to the committed default substrate; validation is per-deployment, not a repo blocker); the external-input row is replaced by a portable "auth-scheme variance (keyless vs bearer vs custom header)" row. The task.107/task.105 split is reflected in the latency/cost risk row.

### Recommendations Applied
1. De-companied the risk table; kept the substantive R1 capability risk and the task.96 transport-error row (both portable and real) — _per the reframe decision._

**Rollback:** unchanged in substance and already sound — additive opt-in prefix, config-level instant rollback (unset env), code-level revert is a pure passthrough for non-matching strings. Provider references genericised.

---

## Summary of Recommendations

### Must Fix (Critical) — 4 issues — ALL APPLIED
1. **[C3]** Strip all company/infra specifics; replace with env-driven contracts. ✅
2. **[C4]** De-scope the live capability run as PENDING; make seam + contract + unit autonomously finalisable. ✅
3. **[C1]** Add `## Progress Tracking`. ✅
4. **[C2]** Add `## References`. ✅

### Should Fix (Important) — 5 issues — ALL APPLIED
1. **[I1]** Add the #398 body cross-reference link. ✅
2. **[I2]** Retarget the deliverable to `docs/deployment/model-provider-contract.md`. ✅
3. **[I3]** Add the tech-stack.md + coding-standards.md provider-prefix enumerations to the Files Summary. ✅
4. **[I4]** Default the new mapper to keyless passthrough. ✅
5. **[I5]** Fix the task.107 (threshold agreement) vs task.105 (in-run enforcement) cross-reference. ✅

### Consider (Optional) — 2 items
1. **[O1]** Optionally rename the file slug to `self-hosted-model-provider-fit` in a future pass (slug kept for now to avoid churn).
2. **[O2]** `docs/deployment/index.md` / `deployment-contract.md` are referenced but not created here — correct, they are downstream tasks' deliverables.

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**
- Template Compliance: 10/10 (Progress Tracking + References added; #398 linked)
- Technical Accuracy: 9/10 (routing background verified against source; all company-coupling removed)
- Implementation Clarity: 8/10 (mapper is a verified clone of `viaOpenRouter` with `viaDeepSeek`'s keyless default; contract-doc content specified)
- Consistency: 9/10 (naming normalized across both docs)
- Risk Management: 8/10 (portable risk table; live-run correctly gated as a follow-up)

**Confidence Level for Successful Implementation:** High (for the autonomously finalisable seam + contract + unit + connectivity work). The live capability run is inherently deployer-gated and correctly de-scoped.

**Recommendation:**
- ✅ **READY TO IMPLEMENT** — score ≥ 8 and no unresolved critical issues. The in-repo scope (Phases 1, 2, 4 + the contract doc) can be implemented and finalised now; Phase 3 (capability validation) is an explicit PENDING follow-up runnable against a stand-in OpenAI-compatible endpoint or completed per-deployment.

**Justification:** The infra-agnostic reframe removes the un-shippability that blocked the original task, and the mapper is a low-risk clone of an existing, proven seam; the only genuinely gated work (the live run) is now clearly bounded and non-blocking.

---

## Next Steps

Task is ready for implementation. The developer should:
1. Implement Phase 1 (catalogue lister + smoke against a stand-in OpenAI-compatible endpoint) and draft `docs/deployment/model-provider-contract.md`.
2. Implement Phase 2 (`viaOpenAiCompatible` keyless-default mapper + `models:show` readout + provider-prefix enumeration updates in tech-stack.md / coding-standards.md + `.env.example`), with co-located unit tests.
3. Implement Phase 4 provider-neutrality regression; finalise the contract doc.
4. Treat Phase 3 (capability validation) as a PENDING follow-up — dry-run against a stand-in endpoint, or complete per-deployment once an endpoint is supplied; measure and surface latency/cost for the deployer to set any acceptance threshold (task.105 owns in-run enforcement / ceilings).

---

## Review Metadata

- **Reviewer:** review-task (Option A: Comprehensive Report)
- **Review Date:** 2026-07-11
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.101.local-vllm-model-protocol-fit/task.101.local-vllm-model-protocol-fit.md`
- **Plan File:** `docs/tasks/task.101.local-vllm-model-protocol-fit/task.101.plan.local-vllm-model-protocol-fit.md`
- **Sources Consulted:** `src/mastra/agents/model-config.ts`, `src/mastra/pipeline/agents/require-agent-object.ts`, `src/mastra/pipeline/tools/tool-call-repair.ts`, `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/coding-standards.md`, `.env.example`, canonical `docs/deployment/` layout (per user decision)
- **Governing Decision:** Infra-agnostic reframe (2026-07-11), applied verbatim
