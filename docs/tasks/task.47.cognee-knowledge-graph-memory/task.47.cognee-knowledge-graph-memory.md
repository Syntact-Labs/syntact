---
id: task.47
title: "Cognee knowledge-graph memory — per-run docs index + recall tool for the develop/QA agents"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-26
updated: 2026-06-27
completed_date: 2026-06-27
estimated_effort_hours: 16
epic: null
github_issue: 267
pr_number: 271
---

# Task 47 — Cognee Knowledge-Graph Memory for the Pipeline

**GitHub Issue**: [#267](https://github.com/Gamaroff/syntact/issues/267)

**Review**: ✅ All review recommendations from `task.47.review.1.cognee-knowledge-graph-memory.md` implemented 2026-06-27 (content-hash cache key, tier-config LLM routing, cross-run cache lock protocol). Re-reviewed in `task.47.review.2.cognee-knowledge-graph-memory.md` (2026-06-27) — verified prior fixes landed; spelled out the tier-config→Cognee LLM translation (heterogeneous `resolveTierModel` output + OpenModel subprocess-env trap) and aligned the embedding key to `GOOGLE_API_KEY`. Confirmation pass `task.47.review.3.cognee-knowledge-graph-memory.md` (2026-06-27, develop-task Step 2) — 0 new findings, architecture re-verified `aligned`, status promoted to Ready for Development.

> Detailed implementation guide: [task.47.plan.cognee-knowledge-graph-memory.md](task.47.plan.cognee-knowledge-graph-memory.md)

> **Critical framing.** A Cognee Claude Code **plugin** was installed earlier for human Claude Code sessions (it works through Claude Code hooks: SessionStart, UserPromptSubmit, PostToolUse). The `develop-task` / `develop-story` workflows run as **programmatic Mastra agents** (`developAgent.generate(...)` → Gemini/DeepSeek) that never touch Claude Code's hook system — **the plugin gives those agents nothing.** This task is the Mastra-native integration that the workflow agents can actually use. See [`docs/development/cognee-memory.md`](../../development/cognee-memory.md) for the plugin (human-session) side.

## Overview

**One-sentence description.** Add an OPTIONAL, OFF-by-default, config-gated pipeline capability that builds a Cognee knowledge-graph index *fresh inside the per-run sandbox* from the target repo's already-committed `docs/` tree, and exposes a non-blocking `cogneeQueryTool` to the develop/QA agents so they can recall cross-cutting facts, design constraints, and relationships that the surface map and always-load context don't surface.

**Scope.** A reusable framework capability in `src/mastra/`, enabled per target-repo via a `cognee:` block in `skills-config.yaml`. The `syntact-dogfood` repo is the first consumer (enabled in a separate PR in that repo).

**Key deliverables.**
1. A config line-parser (`cognee-config.ts`, `parseCogneeConfig` / `resolveCogneeConfig`) mirroring `always-load-context.ts` — no YAML dep, never throws, OFF by default.
2. A type-only Cognee adapter + thin factory (`cognee-adapter.ts` / `cognee-factory.ts`) mirroring `tracker/github-adapter.ts` + `github-factory.ts`, plus a `cogneeQueryTool` (`createTool` + Zod) with non-blocking failure semantics.
3. A gated, docs-hash-cached `cogneeIngestStep` slotted into `create-develop-pipeline.ts` after `bindSandboxStep`, building the index via a trusted host subprocess (mirroring `provision.ts`'s `GitRunner`).
4. The tool wired into `developAgent`, `qaStoryAgent`, `qaFixAgent` (+ develop-task twins) with prescriptive *when-to-call* instruction prose.

**Expected outcome.** With `cognee:` enabled in a target repo, develop/QA agents call `cognee-query` to recall repo knowledge during a run, improving output quality. With no `cognee:` block (every repo today, including the framework repo), the step is a no-op and the tool returns `enabled:false` — the pipeline runs byte-equivalently to today.

## Motivation

### Current Problems
1. **Workflow agents have no cross-session/cross-document recall.** Context reaches the develop agent only as the iteration-1 surface map (~20 files) + always-load context (3 architecture docs) injected into the prompt. There is no semantic recall over the *whole* `docs/` tree or the relationships within it.
2. **The Cognee plugin installed earlier does not reach the workflow agents.** It is wired into Claude Code's hook system; the Mastra agents call model providers directly and never trigger those hooks. So the memory investment so far yields nothing for the autonomous pipeline.
3. **No seam exists to give a target repo a knowledge graph of its own docs.** Larger real target repos (not the tiny dogfood todo-app) have docs whose cross-references and constraints a flat surface map can't capture.

### Benefits
- **Real recall for the autonomous pipeline** — agents query a knowledge graph built from the repo's own docs, complementing (not duplicating) the surface map + always-load context.
- **Zero cost when disabled** — OFF by default; absent `cognee:` block = no-op step + `enabled:false` tool. The framework repo and every existing target repo are unaffected.
- **Affordable when enabled** — the docs-hash cache makes the LLM-heavy `cognify` a once-per-distinct-docs-state cost across all runs of a repo; subsequent runs are a sub-second copy.
- **Respects the dogfood invariant** — the index is *built from* committed docs in the sandbox, never *committed* as a pre-built artifact (which would couple vectors to a frozen embedding model, bloat git with binaries, and pre-place a generated artifact).
- **Reuses proven seams** — type-only adapter + thin factory (tracker), config line-parser (always-load-context), trusted host subprocess (provision). No new architectural patterns.

## Technical Background

### Current architecture (verified)
- **Phase -1 provisioning** (`pipeline/factory/create-develop-pipeline.ts`): `provisionStep` (clone + `assertDocsTree`) → `bindSandboxStep` (sets `requestContext` `workingDir`/`sandbox`/`workspace`) → `resolveCredentialsStep`. Repo-path reads always go through `repoRoot(requestContext)` (FR21).
- **Context mechanisms** the Cognee tool must complement, not duplicate: `surfaceMapAgent` (iteration-1, ~20 files) and `resolveAlwaysLoad(cloneRoot, configFile)` (`tools/develop-story/always-load-context.ts`) which line-parses `skills-config.yaml`'s `devLoadAlwaysFiles:` block and defaults to the three `docs/architecture/concepts/*` files. **This is the precedent for a config-gated, skills-config.yaml-driven feature.**
- **External-service pattern**: type-only `GitHubClient` interface (`tracker/github-adapter.ts`) + thin `github-factory.ts` (only module importing the concrete SDK) + `resolveTrackerAdapter` (per-run resolver). Non-blocking: log on failure, never throw.
- **Trusted host subprocess**: `provision.ts` runs git via an injectable `GitRunner`/`defaultGitRunner` (`execFileAsync`) on the host — distinct from `runRepoCommand` (untrusted repo *code*). Reading doc *text* for ingest is permitted under NFR9.
- **Agent + tool wiring**: `new Agent({ ..., tools: {...} })` at construction (`agents/develop-story/develop-agent.ts`); tools are `createTool({ id, description, inputSchema, outputSchema, execute })` resolving the per-run workspace via `requestContext`. Steps call `agent.generate(prompt, { requestContext, maxSteps, structuredOutput })` wrapped in `generateStructured(...)`.
- **Cleanup**: `cleanupRun` does `rm(workingDir, {recursive,force})`; `sweepOrphans` reclaims `<workspaceRoot>/<runId>` on TTL, with a scope guard that only rejects `.`/`..`/path-separators (so a simple-named dir under `workspaceRoot` *is* swept).
- **Cognee runtime**: `cognee` Python package installed; CLI bins are NOT on PATH (`python3 -m cognee` fallback needed). Config via env (`LLM_*`, `EMBEDDING_*`, data-dir roots); backends LanceDB + KuzuDB + SQLite, file-based in a directory; config behind a per-process `lru_cache`.

### Target architecture
```mermaid
flowchart TD
  cfg["target repo skills-config.yaml<br/>cognee: { enabled, ingestGlobs }"] --> resolve[resolveCogneeConfig]
  resolve -->|enabled=false / absent| noop["no-op (byte-equivalent to today)"]
  resolve -->|enabled=true| ingest["cogneeIngestStep (Phase -1, after bindSandboxStep)"]
  ingest --> hash{docs-hash cache hit?}
  hash -->|hit| copy["cp -R cached index → per-run dir (sub-second)"]
  hash -->|miss| build["host subprocess: cognee add docs/** + cognify → cache → per-run dir"]
  copy --> ctx["requestContext: cogneeDataDir + cogneeEnabled=true"]
  build --> ctx
  ctx --> tool["cogneeQueryTool on develop/qaStory/qaFix agents"]
  tool -->|enabled| search["host subprocess: cognee search → ranked passages"]
  tool -->|disabled/unavailable| empty["{ enabled:false, results:[] } (non-blocking)"]
```
> Per-run data dir `<cloneRoot>/.syntact/cognee/` excluded from git via `.git/info/exclude` (host-side; no target-repo change). Cross-run docs-hash cache lives OUTSIDE `workspaceRoot` so `sweepOrphans` never reclaims it as a run dir.

## Scope

### In Scope
- ✅ `cognee-config.ts` (+ `.spec.ts`) — `parseCogneeConfig` / `resolveCogneeConfig`, line-based, OFF by default.
- ✅ `cognee-adapter.ts` (+ `.spec.ts`) — type-only `CogneeClient` + `makeCogneeAdapter` (non-blocking).
- ✅ `cognee-factory.ts` — thin factory: only module shelling to Cognee; resolves binary + assembles per-run env. `tsc`-only.
- ✅ `cognee-query-tool.ts` — `createTool` with `{query, topK, scope}` → `{enabled, results[]}`; clean no-op when disabled.
- ✅ `cognee-ingest-step.ts` — gated, docs-hash-cached, timeboxed, non-blocking; inserted after `bindSandboxStep`.
- ✅ Pure helpers (+ specs): `hashDocsTree` / cache-path, per-run env-map assembly.
- ✅ `.git/info/exclude` write for `/.syntact/`; cross-run cache root OUTSIDE `workspaceRoot`.
- ✅ Tool wired into `developAgent`, `qaStoryAgent`, `qaFixAgent` + develop-task twins; instruction prose + updated byte-equivalence baselines; QA `maxSteps` verified.
- ✅ `cognee-ingest.harness.ts` (`npm run harness`) with an injectable `CogneeRunner` (stub binary in test).
- ✅ Cognee's own ingest LLM resolved from the pipeline's existing **model-tier config** (the same `MODEL_TIER_*` / gateway env that drives the agents — OpenModel/DeepSeek/GLM/Qwen/Gemini/Anthropic), NOT hard-coded to Anthropic; embeddings (Gemini) from existing pipeline env. A pipeline without an Anthropic key still ingests using whatever provider it is configured for. **The factory translates the tier config's *heterogeneous* output (`resolveTierModel` returns native strings, inline objects, OR — for OpenModel — a value whose key lives only in mutated `process.env`) into Cognee's `LLM_*` env, and must capture OpenModel's side-effect-mutated `ANTHROPIC_*` into the per-run subprocess env map (else silent `enabled:false` on the gateway). See plan Phase 2 for the exact translation.**

### Out of Scope
- ❌ Committing a pre-built Cognee index into any repo (explicitly rejected — see Motivation).
- ❌ A shared/persistent cross-run Cognee server (breaks per-run isolation NFR9/FR21).
- ❌ Backgrounding ingest across agent stages (readiness race; deferred — v1 is synchronous within Phase -1).
- ❌ Wiring `cogneeQueryTool` into `reviewAgent` (document-grading role, no sandbox) — optional, deferred unless review benefit is wanted.
- ❌ Enabling `cognee:` in any repo other than `syntact-dogfood` (per-repo opt-in).
- ❌ Changes to the Cognee Claude Code plugin (separate, human-session concern).

## Breaking Changes

**None — capability is additive and OFF by default.**

- A target repo with no `cognee:` block runs byte-identically: `cogneeIngestStep` is a no-op and `cogneeQueryTool.execute` returns `{enabled:false, results:[]}`.
- The one deliberate, reviewed change is to the agent **instruction templates** (`buildDevelopInstructions` / `buildQaInstructions` / `buildQaFixInstructions`) and their byte-equivalence baselines (`instruction-baselines.ts` / `instruction-templates.spec.ts`). This is the intended extension point for adding a tool, not a violation — the baseline update lands in the same change as the prose.
- **Migration path for the byte-equivalence spec:** update `instruction-baselines.ts` to the new exact text in the same commit; the spec then passes. No consumer outside the templates is affected.

## Implementation Plan

> Detailed implementation guide: [task.47.plan.cognee-knowledge-graph-memory.md](task.47.plan.cognee-knowledge-graph-memory.md)

5 phases. Each phase is independently shippable; the capability stays inert until Phase 4.

### Phase 1 — Config + parser (strip-safe core) · Risk: Low
Files: `src/mastra/tools/develop-story/cognee-config.ts` (+ `.spec.ts`); `docs/reference/configuration.md` (or equivalent).
- [x] `parseCogneeConfig(yamlText)` → `{ enabled, ingestGlobs, topKDefault? }`, line-based like `parseDevLoadAlwaysFiles` (no YAML dep; inline-flow forms rejected → defaults).
- [x] `resolveCogneeConfig({ cloneRoot, configFile='skills-config.yaml', readFile })` — read-only, never throws; missing/unreadable → `{ enabled:false }`. Default `ingestGlobs=['docs/**/*.md']` when enabled but unspecified.
- [x] Co-located `.spec.ts` (injected `readFile`, strip-types-safe). No behaviour change yet.

### Phase 2 — Adapter + factory + query tool · Risk: Low
Files: `src/mastra/pipeline/tools/cognee-adapter.ts` (+ `.spec.ts`), `cognee-factory.ts`, `cognee-query-tool.ts`; pure `env-map` + `hashDocsTree`/cache-path helpers (+ specs).
- [x] Type-only `CogneeClient` (`search(query, {topK, scope}) → CogneeSearchResult[]`) + `makeCogneeAdapter` (non-blocking via `with-retry.ts` `nonBlocking` → `[]` on failure).
- [x] `cognee-factory.ts` resolves binary (`cognee-cli`→`cognee`→`python3 -m cognee`, override `SYNTACT_COGNEE_BIN`) and assembles per-run env; only module shelling out.
- [x] `cogneeQueryTool` (`createTool`) + `resolveCogneeAdapter(requestContext)` (mirror `resolveTrackerAdapter`); returns `{enabled:false, results:[]}` when `cogneeEnabled !== true`.
- [x] Tool NOT yet wired to agents.

### Phase 3 — Ingest step + lifecycle wiring · Risk: Medium
Files: `src/mastra/pipeline/workspace/steps/cognee-ingest-step.ts`; modify `create-develop-pipeline.ts`; `cognee-ingest.harness.ts`.
- [x] Insert `cogneeIngestStep` (`asLinkedStep`) after `bindSandboxStep`, before `resolveCredentialsStep`.
- [x] Gate on `resolveCogneeConfig(...).enabled`; **content-based** docs-hash (path + `sha256(content)`, NOT mtime — a fresh per-run clone re-stamps mtimes and would bust the cache every run) at a cache root OUTSIDE `workspaceRoot` (`SYNTACT_COGNEE_CACHE_ROOT` default `<os.tmpdir()>/syntact-cognee-cache/<repoSlug>-<docsHash>/`); cache hit → copy, miss → build under a cross-run lock (acquire/contend/stale-recovery — see plan) → cache → copy.
- [x] Write `/.syntact/` into `<cloneRoot>/.git/info/exclude`; set `requestContext` `cogneeDataDir` + `cogneeEnabled`.
- [x] Non-blocking + timeboxed (`SYNTACT_COGNEE_INGEST_TIMEOUT_MS`, default 300000) → on any failure/timeout, `cogneeEnabled=false`, continue.
- [x] Harness with injectable `CogneeRunner` (stub binary): assert per-run dir populated, `git status` clean, tool returns results. Confirm cache root is not swept by `sweepOrphans` (it is outside `workspaceRoot`).

### Phase 4 — Agent enablement · Risk: Medium
Files: agent constructors (`develop-agent.ts`, `qa-story-agent.ts`, `qa-fix-agent.ts` + develop-task twins); `pipeline/agents/instruction-templates.ts`; `instruction-baselines.ts` / `instruction-templates.spec.ts`.
- [x] Add `cogneeQueryTool` to the three roles' `tools: {...}` maps (+ task twins; review optional/deferred).
- [x] Add prescriptive *when-to-call* prose to `buildDevelopInstructions` / `buildQaInstructions` / `buildQaFixInstructions`; update byte-equivalence baselines in the same change.
- [x] Verify QA-stage `generateStructured` call sites carry sufficient `maxSteps` for the tool loop + structured emission (develop loop already uses 50).

### Phase 5 — Dogfood enablement (separate PR in `syntact-dogfood`) · Risk: Low
Files (in `syntact-dogfood`): `skills-config.yaml`, `.gitignore`.
- [ ] Add `cognee:\n  enabled: true\n  ingestGlobs:\n    - docs/**/*.md`.
- [ ] Add `/.syntact/` to `.gitignore` (defensive; `.git/info/exclude` is the load-bearing guard).
- [ ] End-to-end `develop-story`/`develop-task` run: confirm agents call `cognee-query`; measure cold vs cached ingest latency + cost; assess recall lift.

## Files Summary

### Core Implementation (framework)
1. ✅ `src/mastra/tools/develop-story/cognee-config.ts` — config line-parser (new).
2. ✅ `src/mastra/pipeline/tools/cognee-adapter.ts` — type-only client + non-blocking adapter (new).
3. ✅ `src/mastra/pipeline/tools/cognee-factory.ts` — binary resolve + per-run env; only module shelling out (new).
4. ✅ `src/mastra/pipeline/tools/cognee-query-tool.ts` — `createTool` recall tool + `resolveCogneeAdapter` (new).
5. ✅ `src/mastra/pipeline/workspace/steps/cognee-ingest-step.ts` — gated, cached ingest step (new).
6. ✅ `src/mastra/pipeline/workspace/cognee-ingest-core.ts` (or similar) — pure helpers (new): content-based `hashDocsTree` (path + `sha256(content)`), cache-path, and tier-config-aware env-map assembly.
7. ✅ `src/mastra/pipeline/factory/create-develop-pipeline.ts` — insert `cogneeIngestStep` (modify).
8. ✅ `src/mastra/agents/develop-story/develop-agent.ts`, `qa-story-agent.ts`, `qa-fix-agent.ts` + develop-task twins — add tool (modify).
9. ✅ `src/mastra/pipeline/agents/instruction-templates.ts` — when-to-call prose (modify).

### Tests
10. ✅ `cognee-config.spec.ts` — parser/resolver (strip-safe).
11. ✅ `cognee-adapter.spec.ts` — non-blocking semantics, top-k pass-through, result mapping.
12. ✅ `cognee-ingest-core.spec.ts` — hash/cache-path/env-map helpers.
13. ✅ `cognee-ingest.harness.ts` — provision → bind → ingest with stub `CogneeRunner`.
14. ✅ `instruction-templates.spec.ts` + `instruction-baselines.ts` — updated baselines (modify).

### Documentation
15. ✅ `docs/reference/configuration.md` (or equivalent) — document the `cognee:` block.
16. ✅ `docs/development/cognee-memory.md` — add a "Pipeline (Mastra-native) vs plugin (human-session)" note distinguishing the two integrations (modify).

### Consumer (separate PR, `syntact-dogfood` repo)
17. ✅ `syntact-dogfood/skills-config.yaml` — enable `cognee:`.
18. ✅ `syntact-dogfood/.gitignore` — add `/.syntact/`.

## Testing Strategy

### Unit Tests (strip-types-safe, co-located `.spec.ts`)
- Scope: `parseCogneeConfig`/`resolveCogneeConfig` (injected `readFile`); `makeCogneeAdapter` against a hand-written fake `CogneeClient` (throws → `[]`, top-k pass-through, mapping); `hashDocsTree`/cache-path/env-map helpers.
- Command: `npm run test`.
- Target: cover enabled/disabled/absent-config branches, non-blocking failure, cache-key stability.
- Constraint: `@mastra/core` does NOT load under `node --experimental-strip-types`; keep all unit-tested logic in pure modules with injected deps (mirror `always-load-context.spec.ts`, `github-adapter.spec.ts`).

### Integration Tests (`npm run harness`)
- Scope: `cognee-ingest.harness.ts` drives provision → bind → ingest with `cognee:` enabled in a fixture's `skills-config.yaml` and an injectable stub `CogneeRunner`.
- Assertions: per-run data dir populated; `git status` stays clean (the `.git/info/exclude` works); `cogneeQueryTool.execute` returns results; disabled-config run is a no-op.

### Performance / Cost
- Metrics: cold ingest latency (build) vs cached ingest latency (copy); `cognify` token cost on the dogfood `docs/` tree; per-run delta with cache warm.
- Baseline needed: yes — record Phase -1 wall-clock before/after on a dogfood run.
- Budget: timeboxed ingest (300s default); Haiku one-time cognify ~ cents, amortised to ~zero per run by the cache.

### Consumer / Regression
- Scope: a repo with no `cognee:` block must run byte-equivalently to pre-task (no-op step, `enabled:false` tool). Add an explicit disabled-path harness assertion.

## Success Criteria

### Functional
- [x] With `cognee:` enabled, `cogneeIngestStep` builds a per-run index and develop/QA agents successfully call `cognee-query` and receive ranked passages. — step+tool round-trip proven by harness IV1 (stub runner); tool wired into all 6 agents. Live agent call-rate is measured in Phase 5 (dogfood).
- [x] With no `cognee:` block, the pipeline is byte-equivalent to pre-task (no-op step; tool returns `enabled:false`). — harness IV3.
- [x] Ingest failure / timeout never blocks the pipeline (non-blocking verified by harness with a failing stub runner). — harness IV4.
- [x] `git status` in the develop loop never shows the per-run cognee dir; no Cognee backend file is ever staged or committed. — harness IV2 (`.git/info/exclude` write).

### Performance
- [x] Cache hit ingest completes in < 2s (copy path) on a warm cache. — harness IV5 proves the copy path (no rebuild) on a cache hit; real wall-clock baselined in Phase 5.
- [x] Ingest is timeboxed and degrades to `enabled:false` on timeout rather than hanging. — `SYNTACT_COGNEE_INGEST_TIMEOUT_MS` + try/catch degrade (IV4).
- [x] No measurable Phase -1 regression on a disabled-config run. — disabled path returns immediately before any work (IV3).

### Code Quality
- [x] `npm run typecheck`, `npm run lint`, `npm run test` all pass. — tsc PASS, biome lint PASS, tests 1185/1185.
- [x] All unit-tested logic lives in strip-types-safe pure modules; `@mastra/core`-coupled modules (`cognee-factory.ts`, the step) are `tsc`-/harness-gated only.
- [x] No YAML parser dependency added (config parser is line-based, per Epic 7).

### Migration
- [x] `instruction-baselines.ts` updated in the same change as the prose; byte-equivalence spec passes. — 13/13.
- [x] `docs/development/cognee-memory.md` distinguishes the Mastra-native (pipeline) integration from the plugin (human-session) one. — plus a new `cognee:` config-block reference section.
- [ ] `syntact-dogfood` PR enables `cognee:` + `.gitignore`; end-to-end run documented. — Phase 5, OUT OF SCOPE for this framework PR (separate `syntact-dogfood` repo PR).

## Risk Assessment

### HIGH
1. **Per-run isolation breach via Cognee's global-env + `lru_cache` config.**
   - Probability: Medium · Impact: Critical (cross-run data bleed).
   - Mitigation: never run Cognee in the host process — every call is a fresh `execFile` subprocess with a per-run `COGNEE_*` env map and a per-run data dir. The `lru_cache` is per-process and cannot leak across runs. Enforced by the factory being the only module that spawns Cognee.
   - Rollback: disable the `cognee:` block (capability inert); revert agent tool wiring (Phase 4) independently of the step.

### MEDIUM
2. **Ingest cost/latency on large docs trees.**
   - Probability: Medium · Impact: Medium (slow Phase -1, token spend).
   - Mitigation: content-based docs-hash cache (once per distinct docs-state across all runs); timebox + non-blocking; LLM resolved from the pipeline's existing model-tier config (use a cheap tier/model for ingest); Gemini embeddings.
   - Rollback: lower the timeout or disable per repo.
3. **Cross-run cache dir reclaimed by `sweepOrphans` or polluting git.**
   - Probability: Medium · Impact: Medium (lost cache / dirty working tree).
   - Mitigation: cache root lives OUTSIDE `workspaceRoot` (verified `sweepOrphans` only guards `.`/`..`/separators); per-run dir inside the clone is git-excluded via `.git/info/exclude` and auto-swept by existing `cleanupRun`.
   - Rollback: cache is disposable — deletion only forces a rebuild.
4. **Agents under-call the optional tool (low recall uptake).**
   - Probability: Medium · Impact: Medium (feature delivers no lift).
   - Mitigation: prescriptive *when-to-call* prose in instructions + a directive tool `description`; measure call-rate on the dogfood run.
   - Rollback: tune prose; the tool is harmless if unused.

### LOW
5. **Cognee CLI binary not on PATH / version drift.**
   - Probability: Medium · Impact: Low (ingest skipped → `enabled:false`).
   - Mitigation: binary resolution chain (`cognee-cli`→`cognee`→`python3 -m cognee`, `SYNTACT_COGNEE_BIN` override); non-blocking on resolution failure.
6. **Byte-equivalence spec churn.**
   - Probability: Low · Impact: Low (CI red until baselines updated).
   - Mitigation: update `instruction-baselines.ts` in the same commit as the prose.
7. **Unbounded cross-run cache growth (known v1 limitation).**
   - Probability: Medium · Impact: Low (tmpdir disk creep; one index per distinct (repo, docsHash)).
   - Mitigation: cache lives in `os.tmpdir()` (OS-reclaimed); each index is size-bounded. v1 ships **no** eviction by decision (review Q3) — a cap/TTL sweep is a tracked follow-up, not a blocker.
   - Rollback: cache is disposable — manual `rm -rf` of the cache root only forces a rebuild.

## Rollback Plan

### Immediate rollback (< 1 hour)
- Triggers: per-run data bleed, Phase -1 hang/regression, or dirty working tree on a pipeline run.
- Steps: (1) In the affected target repo, set `cognee.enabled: false` (or remove the block) — capability goes inert immediately, no framework deploy. (2) If the framework itself is implicated, revert the Phase 3 insertion in `create-develop-pipeline.ts` (single `.then(asLinkedStep(cogneeIngestStep))` line) and the Phase 4 tool wiring.
- Validation: a disabled-config run is byte-equivalent to pre-task (the regression harness assertion); `git status` clean during the develop loop.

### Partial rollback (1–2 hours)
- When to use: tool wiring (Phase 4) misbehaves but ingest (Phase 3) is fine, or vice-versa.
- Steps: phases are independently revertible — remove the tool from agent `tools` maps + restore baselines (Phase 4) while leaving the ingest step gated-off; or revert the step insertion while leaving the (unused) tool/adapter in place.

### Forward fix
- When to use: non-critical issues (low call-rate, cache thrash, slow cold ingest).
- Approach: tune instruction prose, cache TTL, timeout, or `ingestGlobs` — all config/prose-level, no architectural revert.

### Rollback triggers
- Critical: cross-run data bleed; pipeline hang; secrets in logs.
- Non-critical: low recall uptake; cold-ingest latency; cache churn.

## Progress Tracking

- [x] Phase 1 — Config + parser (`cognee-config.ts` + spec) — 10 specs green
- [x] Phase 2 — Adapter + factory + query tool + `cognee-ingest-core` helpers — adapter (3) + core (9) specs green
- [x] Phase 3 — Ingest step + lifecycle wiring + harness (content-hash cache + cross-run lock) — harness IV1–IV6 green
- [x] Phase 4 — Agent enablement + instruction baselines — 6 agents wired; byte-equivalence spec green (13)
- [ ] Phase 5 — Dogfood enablement (separate `syntact-dogfood` PR) — OUT OF SCOPE for this framework PR (lands in the `syntact-dogfood` repo)

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (2026-06-27)

All Definition of Done criteria verified (Phases 1–4; Phase 5 dogfood enablement is a separate `syntact-dogfood` repo PR):

- ✅ **Success Criteria:** all in-scope met — traced to spec/harness evidence (`.summaries/qa-traceability-matrix.md`)
- ✅ **Tests:** `npm run test` 1185/1185 + 35 targeted cognee/byte-equivalence specs + harness IV1–IV6; typecheck + lint pass
- ✅ **PR:** #271 → develop
- ✅ **Documentation:** `docs/development/cognee-memory.md` updated (status + `cognee:` config reference)
- ✅ **Security:** PASS — per-run subprocess isolation, no secret leakage (scrub seam), reads doc text only (NFR9)
- ⚠️ **Compliance:** N/A — no API/changelog surface (OFF-by-default internal infra)
- ✅ **QA Gate:** PASS (95/100)

**Detailed Verification Log:** [task.47.dod.1.cognee-knowledge-graph-memory.md](./task.47.dod.1.cognee-knowledge-graph-memory.md)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline Step 5)
**Testing Date**: 2026-06-27
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.47.qa.1.cognee-knowledge-graph-memory.md](./task.47.qa.1.cognee-knowledge-graph-memory.md)
- **Gate File**: [task.47.gate.1.cognee-knowledge-graph-memory.yml](./task.47.gate.1.cognee-knowledge-graph-memory.yml)

### Test Coverage Summary
- **Tests Executed**: 1185 (full suite) + 35 targeted cognee/byte-equivalence specs + harness IV1–IV6
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No blocking issues. Step 3b code-review returned 5 advisory findings (no `code_review_blocking` opt-in); the two substantive ones (timebox remaining-budget coordination, empty-globs warning) were applied during review and re-validated.

## Implementation Record

**Implemented**: 2026-06-27 (develop-task pipeline, run 1). Phases 1–4 (framework capability); Phase 5 (dogfood enablement) is a separate `syntact-dogfood` repo PR.

### What was built
- **Phase 1** — `cognee-config.ts` (+ spec, 10 tests): line-based `parseCogneeConfig`/`resolveCogneeConfig`, OFF by default, never throws, inline-flow rejected.
- **Phase 2** — `cognee-adapter.ts` (type-only `CogneeClient` + `makeCogneeAdapter`, non-blocking via `nonBlocking`; +spec, 3 tests), `cognee-ingest-core.ts` (pure `sha256`/`hashDocsTree`/`cacheKeyDir`/`cogneeLlmEnv`/`assembleCogneeEnv`; +spec, 9 tests incl. the OpenModel `ANTHROPIC_*` capture), `cognee-factory.ts` (only module shelling out: binary resolution, subprocess client, `resolveCogneeAdapter`), `cognee-query-tool.ts` (`createTool`, `enabled:false` when off).
- **Phase 3** — `cognee-ingest-step.ts` (gated, content-hash cache OUTSIDE workspaceRoot, cross-run mkdir lock with stale-recovery, `.git/info/exclude`, timebox, non-blocking); wired into `create-develop-pipeline.ts` after `bindSandboxStep`; `cognee-ingest.harness.ts` (IV1–IV6 green with a stub `CogneeRunner`).
- **Phase 4** — `cogneeQueryTool` added to `developAgent`/`qaStoryAgent`/`qaFixAgent` + the three develop-task twins; "KNOWLEDGE RECALL" when-to-call prose added to `buildDevelopInstructions`/`buildQaInstructions`/`buildQaFixInstructions` with `instruction-baselines.ts` updated in the same change (byte-equivalence spec 13/13). QA `maxSteps: 50` confirmed sufficient — no bump.
- **Docs** — `docs/development/cognee-memory.md` status updated + new `cognee:` config-block reference section.

### Key implementation decisions
- **Stable cache slug**: `repoSlug` is derived from the clone's `origin` remote (fallback `'repo'`), NOT the clone-dir basename — the per-run clone basename is the unique `runId`, which would make the cross-run cache never hit. Correctness is anchored by the content-based `docsHash`. (Caught by harness IV5.)
- **`nonBlocking` real signature** is `(fn, log, ctx, fallback)` (4 args) — the adapter passes a `TrackerLogger` + `'cognee:search'` ctx, not the 2-arg form sketched in the plan.
- **Import-extension discipline**: strip-tested modules (`cognee-config`, `cognee-adapter`, `cognee-ingest-core`) use `.ts` on runtime relative imports + bare type-only imports; the `@mastra/core`-coupled factory/step/agents use no extension (tsc/harness only).
- **`cogneeLlmEnv`** branches string-first (narrows out the `ModelWithRetries['model']` callback form), then object, then a safe empty fallback — degrades to `enabled:false` rather than throwing on a dynamic model.

### Validation
- `npm run typecheck` PASS · `npm run lint` PASS · `npm run test` 1185/1185 PASS · cognee harness IV1–IV6 PASS.

### Change Log
- 2026-06-27 — Phases 1–4 implemented; status In Progress → Ready for Review.

## References

- [task.47.plan.cognee-knowledge-graph-memory.md](task.47.plan.cognee-knowledge-graph-memory.md) — detailed implementation guide
- [task.47.review.1.cognee-knowledge-graph-memory.md](task.47.review.1.cognee-knowledge-graph-memory.md) — first review report (content-hash, tier-config, lock protocol)
- [task.47.review.2.cognee-knowledge-graph-memory.md](task.47.review.2.cognee-knowledge-graph-memory.md) — re-review: tier-config→Cognee LLM translation + OpenModel subprocess-env trap
- [`docs/development/cognee-memory.md`](../../development/cognee-memory.md) — plugin (human-session) vs pipeline (Mastra-native) integrations
- [GitHub Issue #267](https://github.com/Gamaroff/syntact/issues/267)
- Mirrored seams: `tracker/github-adapter.ts` + `github-factory.ts`, `tools/develop-story/always-load-context.ts`, `pipeline/workspace/provision.ts`, `pipeline/agents/instruction-templates.ts`
