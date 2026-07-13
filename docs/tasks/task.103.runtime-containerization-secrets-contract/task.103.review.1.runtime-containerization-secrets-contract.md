# Task Review Report: Task 103 - Runtime containerization & deployment contract

**Reviewed:** 2026-07-11
**Review Depth:** Thorough
**Task Status:** planned (future work — scope/plan revised, not implemented)
**Overall Assessment:** GOOD

> **Scope update (2026-07-11):** scope tightened to pure Docker/Kubernetes deployment — sibling tasks 102/106/107 were removed and the tracker-provider / approval-policy / acceptance-criteria contract docs were dropped from the `docs/deployment/` index. The canonical layout is now exactly five docs (`index.md`, `deployment-contract.md`, `model-provider-contract.md` → 101, `storage-state-contract.md` → 104, `observability-metrics-contract.md` → 105); source control and a project tracker are optional framework integrations, not deployment requirements. References to 102/106/107 below are retained as historical review context.

---

## Executive Summary

Task 103 originally scoped a Kubernetes-specific container + secrets contract wired to one
company's infrastructure (Hetzner `development-1` cluster / `rebirth-dev-1` namespace, Nexus
registry, Helm/Argo cards RAPP-542/543, a named owner "Daniel", the rebirth-wallet roadmap, and a
"no-CRD" constraint). Per the user's 2026-07-11 decision, the task was **reframed to a portable,
cloud-agnostic runtime container plus a documented deployment contract** that any deployer can
consume, with all company/infrastructure specifics deleted and pushed to the deployer.

**Critical Issues:** 3 🚨 (all resolved in this revision)
**Important Issues:** 4 ⚠️ (all resolved)
**Optional Improvements:** 2 💡

**User Clarifications:** 1 consolidated decision set (2026-07-11), applied verbatim
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

**IMPORTANT**: This section documents the user's 2026-07-11 decision set, applied verbatim. All
recommendations below incorporate these decisions.

### Question Point 1: Structure & Scope

**Q1: Should the task stay tied to the company's specific infrastructure, or be made portable?**
- **User Decision**: Reframe. syntact is a portable Mastra workflow framework that must deploy to
  ANY cloud or local infrastructure. Portable seams + documented contracts stay in-repo;
  company/infra specifics are pushed to the deployer. Portable deployment docs live in a NEW
  neutral `docs/deployment/` tree.
- **Impact**: Overview, Motivation, Scope, Files Summary, and Success Criteria retargeted from
  "answer the rebirth-wallet infra cards" to "ship a portable seam + contract". New ownership:
  Task 103 owns `docs/deployment/index.md`, `docs/deployment/deployment-contract.md`, the repo-root
  `Dockerfile`, `.dockerignore`, and a `docker-compose.yml` example. The remaining sibling contract
  docs (model-provider/storage-state/observability-metrics) are owned by tasks 101/104/105 and
  merely linked from `index.md`.

**Q2: Which company-specific references must be removed?**
- **User Decision**: DELETE ENTIRELY — Hetzner / `development-1` / `rebirth-dev-1`, the Nexus
  registry, Helm/Argo (RAPP-542/543), "Daniel", rebirth-wallet, and the "no-CRD" constraint.
  Replace with generic env-driven contracts.
- **Impact**: Every occurrence removed from both the task and plan docs; the deleted terms survive
  only in the task's Change Log as an audit trail of what was stripped. "Open Questions & Inputs
  Needed" (previously assigned to Daniel / syntact team) recast as deployer-resolved generic inputs.

### Question Point 2: Technical & Implementation

**Q3: What base image and healthcheck should the portable container use?**
- **User Decision**: Base image = `node:22.13-slim` (Debian/glibc) to avoid musl prebuild gaps for
  the native modules `@mastra/duckdb` / `@mastra/libsql`; add a `--platform=linux/amd64` note so
  cross-arch (Apple-Silicon dev → x86_64 target) builds are exercised, keeping the image generic /
  multi-arch. Healthcheck standardises on the verified `/api/agents` endpoint (port 4111).
- **Impact**: Base image changed **Alpine → slim (glibc)** everywhere (Overview, Motivation,
  Technical Background, Scope, Phase 1, Files Summary, Success Criteria, Risk). Healthcheck target
  changed from `GET /api` to the verified `GET /api/agents`. A `--platform=linux/amd64` cross-arch
  build note was added to the Phase-1 recipe and Risk sections.

**Q4: How should the secret contract express the model-provider surface?**
- **User Decision**: Enumerate the FULL generic provider surface from `.env.example`
  (Anthropic/OpenAI/Google/DeepSeek/OpenModel/OpenRouter + `MODEL_TIER_*` + gateway `*_BASE_URL`),
  each marked required/optional, plus the `CRED_` credential triples. Soften any "definitive"
  wording — the model-provider portion is env-driven per deployment.
- **Impact**: The old single-key phrasing ("the LLM provider key(s)", "definitive secret list")
  was replaced with the full env-driven surface table in the plan and a generic enumeration in the
  contract. Title/description reworded from "definitive secret list" to "deployment contract".

### Question Point 3: Completeness & Safety

**Q5: What mechanical/bookkeeping fixes are required?**
- **User Decision**: Add `## Progress Tracking` + `## References` sections; ensure a body
  cross-reference link to GitHub issue #400. Add a `docker-compose.yml` example for local/self-host.
- **Impact**: Both sections added to the task doc; a `**GitHub Issue:** #400` link added under the
  status line and in References. A new Phase 2 (docker-compose example) inserted, renumbering the
  deployment-docs phase to Phase 3. Files Summary, Testing Strategy, and Success Criteria updated to
  cover the compose example and the `docs/deployment/` tree.

---

## 1. Template Structure Compliance

**Status:** PASS (after revision)

### Issues

#### Critical
- **Missing `## Progress Tracking`** — required by the task template; absent in the original.

#### Important
- **Missing `## References`** — no consolidated reference/link block.
- **No in-body link to GitHub issue #400** — the id was in frontmatter only.

#### Optional
- 💡 The Files Summary listed a "reference only" roadmap row that no longer applies after the reframe.

### Recommendations (Based on User Decisions)

1. **Added `## Progress Tracking`** (phase checkboxes + a "all Success Criteria met" line) — _Per Q5_.
2. **Added `## References`** (issue #400, plan, review, `.env.example`, `secret-backend.ts`, runbooks,
   sibling tasks) — _Per Q5_.
3. **Added a `**GitHub Issue:** #400` link** below the status line and in References — _Per Q5_.
4. **Replaced the roadmap "reference only" row** with the new deliverable rows (compose + deployment
   docs) — _Per Q1_.

---

## 2. Technical Accuracy

**Status:** ACCURATE (after revision)
**Hallucinations Detected:** 0 (facts verified against the repo)

### Issues

#### Critical (Portability / correctness)
- **Alpine base image would break native modules** — the original pinned `node:22.13-alpine`.
  `@mastra/duckdb` / `@mastra/libsql` have musl prebuild gaps; the image could fail to load the
  storage engines. Corrected to `node:22.13-slim` (Debian/glibc) per Q3.
- **Healthcheck target `GET /api`** — the verified live endpoint is `/api/agents` on `:4111`.
  Corrected everywhere per Q3.

#### Important
- **"Definitive secret list" over-claimed** — the model-provider portion is env-driven per
  deployment, not a single definitive key. Softened and expanded to the full `.env.example` surface
  per Q4.
- **Company-specific "target substrate"** (Nexus / Hetzner / `rebirth-dev-1`) stated as fact —
  removed; the contract now names generic, deployer-supplied inputs per Q1/Q2.

### Recommendations (Based on User Decisions)

1. **Base image → `node:22.13-slim` (glibc)** with a musl-gap rationale and a `--platform=linux/amd64`
   cross-arch note — _Per Q3_.
2. **Healthcheck → `GET /api/agents`** across task + plan — _Per Q3_.
3. **Secret surface → full env-driven `.env.example` provider set** (Anthropic/OpenAI/Google/DeepSeek
   + OpenModel/OpenRouter + `*_BASE_URL` + `MODEL_TIER_*` + `SCORER_MODEL`) plus `CRED_` triples,
   each required/optional — _Per Q4_. Every var name is reproducible from `secret-backend.ts` or
   present in `.env.example` (no invented names).

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after revision)

### Issues

#### Critical
- **No compose deliverable** — the original had no local/self-host reference; a deployer had nothing
  to copy. Added as Phase 2 per Q5.

#### Important
- **Deployment docs had no home** — the original parked the contract "in `docs/production/` or the
  plan doc". Now a dedicated, neutral `docs/deployment/` tree (`index.md` + `deployment-contract.md`)
  with explicit Task-103 ownership and links to sibling tasks 101/104/105.

### Recommendations (Based on User Decisions)

1. **Phase 1** retargeted to the cloud-agnostic slim Dockerfile + `.dockerignore` + `/api/agents`
   healthcheck + `--platform` note — _Per Q1/Q3_.
2. **Phase 2 (new)** — `docker-compose.yml` example (build + `.env` + published port + named storage
   volume) — _Per Q5_.
3. **Phase 3** — `docs/deployment/deployment-contract.md` (full env/secret surface, port,
   healthcheck, storage/egress) + `docs/deployment/index.md` (overview + sibling links) — _Per Q1/Q4_.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after revision)

### Issues

#### Critical
- **Overview vs Scope mismatch** — the reframe touched both; verified they now agree on five
  deliverables (Dockerfile, `.dockerignore`, compose, `index.md`, `deployment-contract.md`).

#### Important
- **Success Criteria / Files Summary / Testing Strategy** all had to move in lockstep with the new
  phase structure and the glibc/`/api/agents` decisions — verified aligned.

### Recommendations (Based on User Decisions)

1. **Success Criteria regrouped** into Container / Compose / Deployment contract / Reconciliation,
   each matching a phase — _Per Q1/Q5_.
2. **Testing Strategy** updated to `docker build --platform=linux/amd64`, `docker compose up`, the
   `/api/agents` smoke, and the `.env.example`/`secret-backend.ts` name-match check — _Per Q3/Q4_.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (after revision)

### Issues

#### Critical
- **Native-module load risk was un-owned** — the original Alpine choice carried an unstated
  break risk. Now called out explicitly with the glibc mitigation + Phase-1 smoke proof.

#### Important
- **Cross-arch drift** (Apple-Silicon dev → x86_64 target) was unaddressed. Added as a medium risk
  with the `--platform=linux/amd64` mitigation.

### Recommendations (Based on User Decisions)

1. **Risk section rewritten** — dropped the Nexus/Vault/company risks; added musl-prebuild-gap and
   cross-arch risks with concrete mitigations — _Per Q1/Q3_.
2. **Rollback** unchanged in substance (purely additive; delete the new files) but reworded to list
   the five new artifacts.

---

## Summary of Recommendations

### Must Fix (Critical) - 3 issues (all applied)

1. Reframe to a portable, cloud-agnostic container + `docs/deployment/` contract; delete all
   company/infra specifics (Hetzner/`rebirth-dev-1`/Nexus/Helm/Argo/RAPP-542-543/Daniel/rebirth-wallet/
   no-CRD). — _Per Q1/Q2_.
2. Base image Alpine → `node:22.13-slim` (glibc) to avoid musl native-module prebuild gaps. — _Per Q3_.
3. Add the `docker-compose.yml` deliverable and the `## Progress Tracking` section. — _Per Q5_.

### Should Fix (Important) - 4 issues (all applied)

1. Healthcheck `GET /api` → verified `GET /api/agents`. — _Per Q3_.
2. Widen the secret contract to the full env-driven `.env.example` provider surface; soften
   "definitive". — _Per Q4_.
3. Add `## References` and an in-body #400 link. — _Per Q5_.
4. Give the deployment contract a home in a neutral `docs/deployment/` tree with sibling-task links. — _Per Q1_.

### Consider (Optional) - 2 items

1. 💡 When implemented, add the built image size / cold-start timing to the runbook for deployers.
2. 💡 Consider a multi-arch build note (`docker buildx`) in `deployment-contract.md` if publishing
   a public image is later scoped.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10 (Progress Tracking + References + #400 link added)
- Technical Accuracy: 9/10 (glibc base + `/api/agents` + env-driven surface, all repo-verified)
- Implementation Clarity: 9/10 (three low-risk phases, each with explicit files + acceptance)
- Consistency: 9/10 (Overview/Scope/Success Criteria/Files Summary aligned)
- Risk Management: 9/10 (musl + cross-arch risks owned with mitigations)

**Confidence Level for Successful Implementation:** High

**Recommendation:**

- ✅ **READY TO IMPLEMENT** (score ≥ 8, no open critical issues)

**Justification:** The reframe is fully applied, every technical fact is verified against the repo
(`package.json`, `.env.example`, `secret-backend.ts`, the runbooks), and each of the three additive
phases has explicit files and acceptance checks. The only residual dependency is that the sibling
`docs/deployment/*` contract docs (tasks 101/104/105) exist to link from `index.md` — a
soft dependency, since `index.md` can link forward to planned siblings.

---

## Next Steps

Task is ready for implementation. When developed, the implementer should:

1. Follow the plan phase by phase (Dockerfile+ignore → compose → `docs/deployment/`).
2. Verify the glibc image loads `@mastra/duckdb` / `@mastra/libsql` and that
   `curl :4111/api/agents` returns 200 before checking Phase 1 acceptance.
3. Ensure every secret name in `deployment-contract.md` is reproducible from `secret-backend.ts` or
   present in `.env.example` — no invented names.
4. Check off Progress Tracking as each phase lands; refer to the Rollback Plan if issues arise.

---

## Review Metadata

- **Reviewer:** review-task (Claude, Option A comprehensive report)
- **Review Date:** 2026-07-11
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.103.runtime-containerization-secrets-contract/task.103.runtime-containerization-secrets-contract.md`
- **Plan File:** `docs/tasks/task.103.runtime-containerization-secrets-contract/task.103.plan.runtime-containerization-secrets-contract.md`
- **Sources Consulted:** `.env.example`; `src/mastra/pipeline/tracker/auth/secret-backend.ts`;
  `docs/runbooks/run-mastra-server.md`; `docs/runbooks/trigger-develop-pipeline.md`;
  `package.json` (`engines.node`, scripts); sibling tasks 101/104/105.
- **Constraints:** stayed on `develop`; no branch/commit/push/PR/tracker sync; edits confined to the
  task directory (referenced but did not create `docs/deployment/*`, `Dockerfile`, `.dockerignore`,
  `docker-compose.yml`).
