---
id: task.47.plan
title: "Implementation Plan: Cognee knowledge-graph memory for the pipeline"
type: plan
task-ref: task.47.cognee-knowledge-graph-memory.md
---

# Implementation Plan: Cognee Knowledge-Graph Memory

> Requirements and success criteria: [task.47.cognee-knowledge-graph-memory.md](task.47.cognee-knowledge-graph-memory.md)

## Overview

Add a generic, OFF-by-default pipeline capability that builds a Cognee knowledge-graph index fresh inside the per-run sandbox from the target repo's committed `docs/` tree (Phase -1), and exposes a non-blocking `cogneeQueryTool` to the develop/QA agents. It mirrors three established seams and is made affordable by a docs-hash cache. The decisive isolation lever: **every Cognee call is a fresh `execFile` subprocess with a per-run `COGNEE_*` env map**, so Cognee's global-env + `lru_cache` config is per-process and never leaks across concurrent runs.

## Key Patterns and References

- **External-service seam** — `src/mastra/pipeline/tracker/github-adapter.ts` (type-only `GitHubClient`) + `github-factory.ts` (only module importing the SDK) + `resolveTrackerAdapter` (`tracker-hooks.ts`). Mirror exactly for Cognee.
- **Config line-parser seam** — `src/mastra/tools/develop-story/always-load-context.ts` (`parseDevLoadAlwaysFiles` + `resolveAlwaysLoad`, injected `FileReader`, never throws, no YAML dep). Mirror for `cognee-config.ts`.
- **Trusted host subprocess seam** — `src/mastra/pipeline/workspace/provision.ts` injectable `GitRunner`/`defaultGitRunner` (`execFileAsync`). Mirror for the Cognee runner. Do NOT use `runRepoCommand` (that seam is for untrusted repo *code*; reading doc *text* for ingest is permitted under NFR9).
- **Non-blocking wrapper** — `src/mastra/pipeline/tracker/with-retry.ts` `nonBlocking`. Reuse so adapter failures yield `[]`, never throw.
- **Agent/tool wiring** — `src/mastra/agents/develop-story/develop-agent.ts` (`tools: {...}` at construction); `createTool` pattern in `src/mastra/pipeline/tools/file-edit-tools.ts`; step→agent calls via `generateStructured(() => agent.generate(prompt, { requestContext, maxSteps, structuredOutput }))`.
- **Instruction templates** — `src/mastra/pipeline/agents/instruction-templates.ts` builders + `instruction-baselines.ts` byte-equivalence baselines asserted by `instruction-templates.spec.ts`.
- **Cleanup** — `src/mastra/pipeline/workspace/cleanup.ts` (`cleanupRun` rm's `workingDir`; `sweepOrphans` scope guard only rejects `.`/`..`/path-separators).
- **Repo-root seam** — `repoRoot(requestContext)` / `workingDirFor(runId)` / `workspaceRoot()` in `src/mastra/pipeline/tools/repo-root.ts` (FR21).

## Phase-by-Phase Implementation Guide

### Phase 1 — Config + parser (strip-safe core)

**Files to create:**
- `src/mastra/tools/develop-story/cognee-config.ts`
- `src/mastra/tools/develop-story/cognee-config.spec.ts`

**Exact shape** (mirror `always-load-context.ts` line-for-line in discipline):

```ts
import path from 'node:path';
import { readFileSync } from 'node:fs';

export type FileReader = (file: string) => string;
const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');

export interface CogneeConfig {
  enabled: boolean;
  ingestGlobs: string[];
  topKDefault: number;
}
const DEFAULT_INGEST_GLOBS = ['docs/**/*.md'];

/** Line-based, no YAML dep (Epic 7). Block style only; inline-flow → defaults. */
export function parseCogneeConfig(yamlText: string): CogneeConfig {
  const lines = yamlText.split(/\r?\n/);
  const keyIdx = lines.findIndex((l) => l.trimStart().startsWith('cognee:'));
  if (keyIdx === -1) return { enabled: false, ingestGlobs: [...DEFAULT_INGEST_GLOBS], topKDefault: 5 };
  // Walk indented children: read `enabled:` scalar, `ingestGlobs:` block sequence, `topKDefault:` scalar.
  // Reuse the same indent-walk + block-sequence reader as parseDevLoadAlwaysFiles (extract a shared
  // helper readBlockSequence(lines, fromIdx) if it keeps both parsers honest).
  // ...
}

export function resolveCogneeConfig({
  cloneRoot,
  configFile = 'skills-config.yaml',
  readFile = defaultFileReader,
}: { cloneRoot: string; configFile?: string; readFile?: FileReader }): CogneeConfig {
  try {
    return parseCogneeConfig(readFile(path.join(cloneRoot, configFile)));
  } catch {
    return { enabled: false, ingestGlobs: [...DEFAULT_INGEST_GLOBS], topKDefault: 5 }; // absent → OFF
  }
}
```

**Spec** (strip-types-safe, injected `readFile`): enabled/disabled/absent-block branches; inline-flow rejection; default globs when enabled-but-unspecified; never-throws on read error.

### Phase 2 — Adapter + factory + query tool

**Files to create:**
- `src/mastra/pipeline/tools/cognee-adapter.ts` (+ `.spec.ts`)
- `src/mastra/pipeline/tools/cognee-factory.ts`
- `src/mastra/pipeline/tools/cognee-query-tool.ts`
- `src/mastra/pipeline/tools/cognee-ingest-core.ts` (+ `.spec.ts`) — pure helpers shared with Phase 3

**`cognee-adapter.ts`** (type-only seam, mirror `github-adapter.ts`):

```ts
export interface CogneeSearchResult { text: string; source: string; score: number | null; }
export interface CogneeClient {
  search(query: string, opts: { topK: number; scope: 'docs' | 'graph' | 'all' }): Promise<CogneeSearchResult[]>;
}
export interface CogneeAdapter { search(query: string, opts: { topK: number; scope: 'docs' | 'graph' | 'all' }): Promise<CogneeSearchResult[]>; }

export function makeCogneeAdapter(client: CogneeClient): CogneeAdapter {
  return {
    search: (query, opts) => nonBlocking(() => client.search(query, opts), []), // [] on any failure
  };
}
```

**`cognee-factory.ts`** (only module that shells out; `tsc`-only, no spec — like `github-factory.ts`):
- `resolveCogneeBin()`: try `cognee-cli`, then `cognee`, then `python3 -m cognee`; override `SYNTACT_COGNEE_BIN`.
- `buildCogneeEnv({ dataDir })` (delegates to `cognee-ingest-core.ts` `assembleCogneeEnv`): maps existing pipeline env →
  - **LLM — resolved from the pipeline's own model-tier config, NOT hard-coded to Anthropic.** Read the same `MODEL_TIER_*` / gateway env the pipeline already uses to drive its agents (e.g. the tier that may point at the OpenModel gateway → DeepSeek/GLM/Qwen, or Gemini, or Anthropic) and translate the resolved provider/model/base-URL/key into Cognee's `LLM_PROVIDER`/`LLM_MODEL`/`LLM_ENDPOINT`/`LLM_API_KEY`. A repo whose pipeline has no Anthropic key still ingests using whatever provider it *is* configured for. (Optional `SYNTACT_COGNEE_LLM_MODEL` override remains for pinning a cheaper model for ingest specifically.) Rationale: hard-wiring `ANTHROPIC_API_KEY` would silently degrade ingest to `enabled:false` on every pipeline that routes through OpenModel/DeepSeek/Gemini without an Anthropic key. The factory owns this provider-translation mapping; document the resolved tier in the harness.
    - **⚠️ Translation is non-trivial — `resolveTierModel(tier, env)` (`src/mastra/agents/model-config.ts`) returns NO uniform `{provider, model, endpoint, key}` tuple.** It returns a heterogeneous `ModelWithRetries[]` fallback chain whose `model` field is one of three incompatible shapes; the factory must:
      1. **Pick the primary entry** (`chain[0]`) — Cognee gets one model, not the fallback chain.
      2. **Branch on the entry's form**: (a) native string `google/<id>` or `anthropic/<id>` → derive `LLM_PROVIDER`/`LLM_MODEL` from the prefix and read the key from the corresponding env var (`GOOGLE_API_KEY` / `ANTHROPIC_API_KEY`) — the key is NOT carried in the value; (b) object `{providerId, modelId, url, apiKey}` (OpenRouter/DeepSeek) → read those inline fields directly.
      3. **Handle the OpenModel side-effect trap (highest-risk path).** `viaOpenModel` returns the plain string `"anthropic/<id>"`; the gateway key + endpoint live ONLY in **mutated `process.env`** (`ANTHROPIC_BASE_URL`/`ANTHROPIC_API_KEY`), written by the *side-effecting* `configureOpenModelEnv()` (`model-config.ts:107`). Because Cognee runs in a **fresh `execFile` subprocess with an explicit per-run env map** (the load-bearing isolation lever — see HIGH risk #1), the factory MUST explicitly capture those mutated `ANTHROPIC_*` vars into the subprocess env map (or call `configureOpenModelEnv` against its own env snapshot first). A naïve read of the returned model value yields no key on the OpenModel tier → silent `enabled:false` on exactly the gateway setup this fix targets.
      Mirror `resolveTierModel`'s own `viaOpenModel`/`viaOpenRouter`/`viaDeepSeek` branch structure rather than assuming a clean tuple.
  - Embeddings: `EMBEDDING_PROVIDER=gemini`, `EMBEDDING_MODEL=${SYNTACT_COGNEE_EMBEDDING_MODEL ?? 'text-embedding-004'}`, `EMBEDDING_DIMENSIONS=768`, `EMBEDDING_API_KEY=${GOOGLE_API_KEY ?? GOOGLE_GENERATIVE_AI_API_KEY}` (the repo's existing convention is `GOOGLE_API_KEY` — see `scorers/answer-relevancy-scorer.ts`, `evals/run-evals.ts`; `GOOGLE_GENERATIVE_AI_API_KEY` kept only as a fallback). (If the pipeline has no Gemini key, embeddings fail → non-blocking → `enabled:false`; a future tier-routed embedding source mirrors the LLM treatment above.)
  - Data dirs: `COGNEE_DATA_ROOT_DIRECTORY=<dataDir>/data`, `COGNEE_SYSTEM_ROOT_DIRECTORY=<dataDir>/system` (verify exact Cognee env-var names against the installed version; the factory owns this mapping).
- `makeSubprocessCogneeClient({ dataDir, runner })`: `search` → `runner(bin, ['search', '--query', q, '--top-k', String(topK), '--output', 'json'], { env })`, parse JSON → `CogneeSearchResult[]`.
- `resolveCogneeAdapter(requestContext)` (mirror `resolveTrackerAdapter`): read `cogneeDataDir`/`cogneeEnabled`; return real adapter or a `noCogneeAdapter` (`search → []`).

**`cognee-query-tool.ts`:**

```ts
export const cogneeQueryTool = createTool({
  id: 'cognee-query',
  description:
    "Query the per-run knowledge graph built from this repo's docs/ tree. Use when you need a " +
    'cross-cutting fact, design constraint, or relationship NOT visible in the surface map or ' +
    'always-load context. Returns ranked passages with source paths. Non-authoritative memory aid — ' +
    'the work-item doc and docs remain source of truth. Returns enabled:false when unavailable; proceed normally.',
  inputSchema: z.object({
    query: z.string().describe('Natural-language question about the codebase/docs'),
    topK: z.number().int().min(1).max(20).default(5),
    scope: z.enum(['docs', 'graph', 'all']).default('all'),
  }),
  outputSchema: z.object({
    enabled: z.boolean(),
    results: z.array(z.object({ text: z.string(), source: z.string(), score: z.number().nullable() })),
  }),
  execute: async ({ query, topK, scope }, { requestContext }) => {
    if (!requestContext || requestContext.get('cogneeEnabled') !== true) return { enabled: false, results: [] };
    const adapter = resolveCogneeAdapter(requestContext);
    return { enabled: true, results: await adapter.search(query, { topK, scope }) };
  },
});
```

**`cognee-ingest-core.ts`** (pure, strip-safe, injected deps — the unit-testable heart):
- `hashDocsTree(entries: {path:string; contentHash:string}[]): string` — deterministic over sorted entries, keyed on **file content** (`sha256` of each doc's bytes), NOT mtime. Rationale: Phase -1 re-clones the repo fresh every run and git does not preserve mtimes, so an mtime/size key would change on every clone and the cross-run cache would never hit. Content hashing makes the key a true function of the committed docs-state, which is the cache's entire premise. (Caller reads each globbed doc and passes `{path, contentHash}`; the helper sorts by path and hashes the concatenation.)
- `cacheKeyDir(cacheRoot, repoSlug, docsHash): string`.
- `assembleCogneeEnv(processEnv, { dataDir, llmModel?, embeddingModel? }): Record<string,string>`.

### Phase 3 — Ingest step + lifecycle wiring

**Files:** create `src/mastra/pipeline/workspace/steps/cognee-ingest-step.ts`; modify `src/mastra/pipeline/factory/create-develop-pipeline.ts`; create `src/mastra/pipeline/workspace/cognee-ingest.harness.ts`.

**Insertion** (`create-develop-pipeline.ts`, after `bindSandboxStep`):

```ts
.then(asLinkedStep(provisionStep))
.then(asLinkedStep(bindSandboxStep))
.then(asLinkedStep(cogneeIngestStep))   // NEW
.then(asLinkedStep(resolveCredentialsStep))
```

**`cogneeIngestStep` body** (createStep; state/requestContext-driven):
1. `const cloneRoot = repoRoot(requestContext); const cfg = resolveCogneeConfig({ cloneRoot });`
2. `if (!cfg.enabled) return { ok: true, skipped: 'disabled' };` — the OFF-by-default gate.
3. Compute `docsHash` from the globbed `docs/**` entries via the pure helper — keyed on **path + `sha256(content)`** of each doc (NOT mtime/size: a fresh per-run clone re-stamps mtimes, which would bust the cache every run).
4. `cacheRoot = process.env.SYNTACT_COGNEE_CACHE_ROOT ?? path.join(os.tmpdir(), 'syntact-cognee-cache')` — **OUTSIDE `workspaceRoot()`** so `sweepOrphans` never reclaims it. `keyDir = cacheKeyDir(cacheRoot, repoSlug, docsHash)`.
5. `perRunDir = path.join(cloneRoot, '.syntact', 'cognee')`.
6. Cache hit (`keyDir` exists) → `cp -R keyDir/* perRunDir/`. Miss → build under an explicit cross-run lock, then copy → `perRunDir`. **Lock protocol** (handles two concurrent runs of the same repo+docsHash both missing the cache):
   - Lock file at `${keyDir}.lock` (a sibling of the final `keyDir`, in the cache root so it is shared across runs). Acquire via exclusive create — `open(lockPath, 'wx')` / `mkdir(lockPath)` (atomic on POSIX); write the acquiring `runId` + a start timestamp into it.
   - **Acquired** → build into a private temp dir (`${keyDir}.tmp.<runId>`): `runner(bin, ['add', ...globs], {env})` then `runner(bin, ['cognify'], {env})`; `rename(tmp, keyDir)` (atomic same-filesystem swap); release the lock (`rm` the lock file). Then copy `keyDir → perRunDir`.
   - **Contended** (lock already held) → poll for `keyDir` to appear (bounded by the ingest timebox); on appearance, copy → `perRunDir` (the other run did the build — no double cognify). If the timebox elapses first → `enabled:false`, continue (non-blocking).
   - **Stale-lock recovery** → if the lock's start timestamp is older than the ingest timeout (`SYNTACT_COGNEE_INGEST_TIMEOUT_MS`), treat it as abandoned: remove it and re-attempt acquisition once. This bounds the damage from a run that crashed mid-build.
7. Append `/.syntact/` to `<cloneRoot>/.git/info/exclude` (idempotent — check-then-append).
8. `requestContext.set('cogneeDataDir', perRunDir); requestContext.set('cogneeEnabled', true);`
9. Wrap the whole body in try/catch with a timebox (`SYNTACT_COGNEE_INGEST_TIMEOUT_MS`, default 300000): on any failure/timeout → `log.warn(...)`, `requestContext.set('cogneeEnabled', false)`, `return { ok: true, skipped: 'error', reason }`. **Never throw.**

**Runner seam:** define `CogneeRunner = (bin, args, opts) => Promise<{stdout,stderr,code}>`, default `execFileAsync`-backed; the harness injects a deterministic stub binary (exactly as `provision.ts` injects `GitRunner`).

**Teardown:** no new code — `perRunDir` is inside `workingDir`, reclaimed by `cleanupRun`/`sweepOrphans`. The cache root is outside `workspaceRoot`. **Eviction is a documented v1 limitation:** the cache accumulates one `keyDir` per distinct (repo, docsHash) in `os.tmpdir()` with no size cap or TTL reclaim — acceptable for v1 (tmpdir is OS-reclaimed; each index is bounded), tracked as a follow-up (LRU/size-cap or TTL sweep). See Risk Assessment.

**Resume:** the per-run cognee dir is request-scoped, not persisted — on cold resume the step simply re-runs (cache hit → fast copy). No special resume handling.

**Harness assertions:** enabled-config fixture → `perRunDir` populated, `git status --porcelain` empty, `cogneeQueryTool.execute` returns stubbed results; disabled-config fixture → step no-op + `enabled:false`; failing stub runner → `enabled:false`, pipeline continues.

### Phase 4 — Agent enablement

**Files:** `develop-agent.ts`, `qa-story-agent.ts`, `qa-fix-agent.ts` (+ develop-task twins `develop-task-agent.ts`/`qa-task-agent.ts`/`qa-fix-task-agent.ts`); `instruction-templates.ts`; `instruction-baselines.ts`; `instruction-templates.spec.ts`.

- Add `cogneeQueryTool` to each role's `tools: {...}` map (alongside `alwaysLoadContextTool`). Review agent optional/deferred.
- **Instruction prose** (prescriptive about WHEN — the model under-reaches for optional tools otherwise). Example develop fragment, inserted after the surface-map/always-load step:
  > "When you need a cross-cutting fact, a design constraint, or a relationship not visible in the surface map or always-load context, call `cogneeQueryTool` with a focused question (topK 3–5). Treat results as a memory aid; the {workItemNoun} doc and docs remain authoritative. If it returns `enabled:false`, proceed normally."
- Update `instruction-baselines.ts` to the new exact text in the SAME change (byte-equivalence guard).
- Verify QA-stage `generateStructured` calls in `qa-loop-body-step.ts` carry `maxSteps` ≥ the develop loop's budget (50) so the tool loop + structured emission both fit; bump if a QA agent uses the engine default.

### Phase 5 — Dogfood enablement (separate PR in `syntact-dogfood`)

- `syntact-dogfood/skills-config.yaml`:
  ```yaml
  cognee:
    enabled: true
    ingestGlobs:
      - docs/**/*.md
  ```
- `syntact-dogfood/.gitignore`: add `/.syntact/` (defensive; `.git/info/exclude` is load-bearing).
- Run `develop-story` against story `1.1` (and a `develop-task`) with cognee enabled; capture: agent `cognee-query` call-rate, cold vs cached ingest latency, cognify token cost, qualitative recall lift.

## Testing Approach

- **Unit (`npm run test`, strip-types-safe):** `cognee-config.spec.ts`, `cognee-adapter.spec.ts` (fake `CogneeClient`), `cognee-ingest-core.spec.ts` (hash/cache/env helpers). Keep every unit-tested function in a pure module with injected deps — `@mastra/core` won't load under `--experimental-strip-types`.
- **No spec for** `cognee-ingest-step.ts` and `cognee-factory.ts` (consistent with `provision-step.ts`/`github-factory.ts`) — covered by `tsc --noEmit` + harness.
- **Harness (`npm run harness`):** `cognee-ingest.harness.ts` with injected stub `CogneeRunner` — enabled/disabled/failure paths, git-cleanliness, tool round-trip.
- **Baselines:** update `instruction-baselines.ts` deliberately; `instruction-templates.spec.ts` then passes.
- **Cost/perf:** record Phase -1 wall-clock cold vs warm-cache on a dogfood run; assert cache-hit copy < 2s.
