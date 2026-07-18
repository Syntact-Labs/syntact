---
id: task.50.plan
title: "Implementation Plan: Pipeline-default code-review blocking + re-review on fix cycles"
type: plan
task-ref: task.50.code-review-blocking-default-and-rereview.md
---

# Implementation Plan: Pipeline-default code-review blocking + re-review on fix cycles

> Requirements and success criteria: [task.50.code-review-blocking-default-and-rereview.md](task.50.code-review-blocking-default-and-rereview.md)

## Overview

Five small, mostly-mechanical phases: (1) rewrite the policy resolver + add a tri-state frontmatter
read in `work-item-dod.ts`; (2) thread a run-level `codeReviewBlocking` input field (default `true`)
through input schema → `PipelineInput` → state → seed; (3) wire the override at the one call site;
(4) re-review `qa-fix`'s changes on fix cycles, scoped to those files; (5) tests. All schema-logic
modules stay zod + `node:*` only so the `--experimental-strip-types` unit suite keeps running.

**Verified anchors** (read before editing — line numbers drift):

- `work-item-dod.ts`: `codeReviewBlocking` dod-json field at L45; `CodeReviewPolicy` L172–175;
  `resolveCodeReviewPolicy` L185–193 (reads `workItemDod?.deterministicConstraints?.codeReviewBlocking`);
  `parseCodeReviewBlockingFrontmatter` L206–208 (boolean-only).
- `qa-loop-body-step.ts`: code-review run condition L801 (`cycleNum === 1 || !codeReviewContext`);
  `codeReviewRanThisCycle` set L829; policy call site L953–955; blocking block L959–973.
- `pipeline-state.ts`: `baseBranch` L39; `approvalGates` ~L228.
- `parse-repo-url-step.ts`: `init = getInitData() as PipelineInput` L37; seed block L49–50.
- Input schemas: `baseBranch`/`approvalGates` in develop-story L28/L45, develop-task L26/L43,
  generic `pipeline/state/input-schema.ts` L26/L43.

## Phase-by-Phase Implementation Guide

### Phase 1 — Canonical policy resolution (`work-item-dod.ts`)

**a. Add the tri-state frontmatter read** (next to `parseCodeReviewBlockingFrontmatter`):

```ts
/** Tri-state read of the skill frontmatter switch. true | false | undefined (absent). */
export function readCodeReviewBlockingFrontmatter(docContent: string): boolean | undefined {
  if (/^code_review_blocking:[ \t]*true[ \t]*$/m.test(docContent)) return true;
  if (/^code_review_blocking:[ \t]*false[ \t]*$/m.test(docContent)) return false;
  return undefined;
}
```

Keep `parseCodeReviewBlockingFrontmatter` (boolean) so existing imports/tests don't break, OR have
it delegate: `return readCodeReviewBlockingFrontmatter(docContent) === true;`. Either is fine — the
resolver needs the tri-state, the boolean helper can stay for back-compat.

**b. Rewrite `resolveCodeReviewPolicy`** (the dod field path is
`workItemDod?.deterministicConstraints?.codeReviewBlocking` — confirmed against current L189):

```ts
export function resolveCodeReviewPolicy(
  workItemDod: WorkItemDoDInput | undefined,
  opts: { runLevelDefault: boolean; frontmatter: boolean | undefined },
): CodeReviewPolicy {
  const dodFlag = workItemDod?.deterministicConstraints?.codeReviewBlocking; // boolean | undefined
  const docFlag = dodFlag !== undefined ? dodFlag : opts.frontmatter;        // boolean | undefined
  let codeReviewBlocking: boolean;
  if (docFlag === false) codeReviewBlocking = false;                          // escape hatch — always wins
  else if (opts.runLevelDefault || docFlag === true) codeReviewBlocking = true;
  else codeReviewBlocking = false;
  return { codeReviewBlocking };
}
```

Update the JSDoc above it to describe run-level override + escape-hatch precedence (replace the
"advisory-first, the shipped default" wording). `CodeReviewPolicy` interface is unchanged.

**c. Comment renames** — `qa-code-review-prompt.md` → `code-review-prompt.md` in:

- `work-item-dod.ts` L199 (JSDoc on the frontmatter parser).
- `qa-code-review-agent.ts` L23 (`shared/resources/qa-code-review-prompt.md`).
- `analysis-outputs.ts` L171 (`qa-code-review-prompt.md` contract reference).

Confirm with `grep -rn "qa-code-review-prompt" src/` — must return nothing after.

### Phase 2 — Run-level input field (default true)

**a. Three input schemas** — add beside `approvalGates`, mirroring its shape:

```ts
codeReviewBlocking: z
  .boolean()
  .default(true)
  .describe('Run-level default for diff code-review gate-blocking. Per-doc `code_review_blocking: false` overrides.'),
```

Files: `pipelines/develop-story/input-schema.ts`, `pipelines/develop-task/input-schema.ts`,
generic `pipeline/state/input-schema.ts` (the `pipelineInputSchema` / `PipelineInput` that
`parse-repo-url-step` reads via `getInitData() as PipelineInput`).

**b. Pipeline state** — `pipeline-state.ts`, beside `baseBranch`/`approvalGates`:

```ts
codeReviewBlocking: z.boolean().default(true),
```

**c. Seed input → state** — `parse-repo-url-step.ts`, next to L49–50:

```ts
codeReviewBlocking: init.codeReviewBlocking ?? true,
```

### Phase 3 — Wire the override at the call site (`qa-loop-body-step.ts` L953–955)

Replace:

```ts
const crPolicy = resolveCodeReviewPolicy(state.workItemDod, {
  codeReviewBlocking: parseCodeReviewBlockingFrontmatter(storyText),
});
```

with:

```ts
const crPolicy = resolveCodeReviewPolicy(state.workItemDod, {
  runLevelDefault: state.codeReviewBlocking ?? true,
  frontmatter: readCodeReviewBlockingFrontmatter(storyText),
});
```

Add `readCodeReviewBlockingFrontmatter` to the existing import from `work-item-dod` (the file already
imports `resolveCodeReviewPolicy`). The blocking block (L959–973) is **unchanged** — it already keys
on `crPolicy.codeReviewBlocking && codeReviewRanThisCycle && codeReviewOut` and
`mapCodeReviewToTopIssues(..., cycleNum)`.

### Phase 4 — Re-review on fix cycles (`qa-loop-body-step.ts` L800–840)

The signal is "the previous cycle's `qa-fix` changed code". Source it from `QaFixOutput.filesModified`.
The loop must carry the prior cycle's modified files forward — persist them in state (add
`priorQaFixFilesModified: z.array(z.string()).default([])` to `pipeline-state.ts`, written wherever
`qa-fix` output is handled in the loop) OR derive from the most recent `qa-fix` commit. Persisting in
state is the resume-safe choice and matches how `codeReviewContext` is threaded.

**a. Run condition** (current L801):

```ts
// before
if (sandbox && shouldRunCodeReview(state) && (cycleNum === 1 || !codeReviewContext)) {
// after
const priorFiles = cycleNum >= 2 ? (state.priorQaFixFilesModified ?? []) : [];
const priorQaFixChangedCode = priorFiles.length > 0;
if (
  sandbox &&
  shouldRunCodeReview(state) &&
  (cycleNum === 1 || !codeReviewContext || priorQaFixChangedCode)
) {
```

**b. Scope the diff** — cycle 1 keeps the existing full `base...HEAD` path (L803–815). On cycle ≥2,
intersect the prior `qa-fix` files with the changed set, then **mirror cycle 1's own scoping pattern
exactly**: pass the scoped file list directly after `--` (cycle 1 does `git diff
${state.baseBranch}...HEAD -- ...changed` at L811–815; it does **not** use `buildDiffPathspecs`).
Mirror cycle 1's cap handling too — **skip** when over `DEFAULT_CHANGED_FILE_CAP` (a guard, not a
slice):

```ts
// inside the run block, after computing `changed` from changedLintFiles(diffNames.stdout):
let scoped = changed;
if (cycleNum >= 2 && priorFiles.length > 0) {
  const priorSet = new Set(priorFiles);
  scoped = changed.filter((f) => priorSet.has(f));
}
if (scoped.length > 0 && scoped.length <= DEFAULT_CHANGED_FILE_CAP) {
  const patch = await runRepoCommand(sandbox, 'git', [
    'diff', `${state.baseBranch}...HEAD`, '--', ...scoped, // direct file list — exactly as cycle 1
  ]);
  // ...run qaCodeReviewAgent on patch.stdout (same generateStructured call as cycle 1), then:
  codeReviewContext = serializeCodeReview(codeReviewOut);
  codeReviewRanThisCycle = true; // REL-1: fresh findings against THIS cycle's post-fix diff
  await setState({ ...state, qaCycleCount: cycleNum, codeReviewContext });
}
// scoped empty OR over-cap ⇒ skip re-review this cycle. Do NOT set codeReviewRanThisCycle;
// cache (codeReviewContext) stays advisory. Mirrors cycle-1 safe-degrade.
```

Reuse the existing helpers exactly as cycle 1 does: `runRepoCommand` git-diff, `changedLintFiles`,
`DEFAULT_CHANGED_FILE_CAP`. **Do not** route through `buildDiffPathspecs` — that helper
(`qa-loop-diff.ts:31`) takes only `(workingDir, excludePaths)` and builds an *exclude* pathspec list
(`['.', ...excludes]`); it has no include-file parameter and is used at L280 for a different diff.
Mirror, don't invent.

**c. Invariants**

- Only set `codeReviewRanThisCycle = true` when the agent actually ran against a non-empty scoped
  diff (REL-1: cache-only cycles never gate — preserved from task.40).
- `mapCodeReviewToTopIssues(codeReviewOut.findings, cycleNum)` already namespaces IDs `CR-{cycle}-{n}`,
  so cycle-2 findings get `CR-2-*` — no collision with cycle-1 IDs.
- Empty/failed diff ⇒ skip (no agent call, no findings invented).

**d. Persist `filesModified`** — wherever the loop consumes `qa-fix`'s `QaFixOutput` (the qa-fix
branch of the cycle), write `priorQaFixFilesModified: qaFixOut.filesModified ?? []` into state so the
next cycle's run-condition sees it. Reset to `[]` on a cycle where qa-fix made no changes.

### Phase 5 — Tests

See Testing Approach below.

## Key Patterns and References

- **Mirror `approvalGates`**, not `baseBranch`, for the input field (boolean default, same three
  schemas + state + seed sites).
- **REL-1 invariant** (task.40): `codeReviewRanThisCycle` is the gate key — never set it on a
  cache-reuse or skipped cycle. Phase 4 extends this to cycle ≥2, it does not relax it.
- **Strip-types safety**: `work-item-dod.ts`, all input schemas, and `pipeline-state.ts` import only
  `zod` + `node:*`. The new `readCodeReviewBlockingFrontmatter` is pure regex — keep it that way.
- **dod-json beats frontmatter**: in the resolver, `dodFlag !== undefined ? dodFlag : frontmatter`
  preserves task.40's precedence (a doc can force-disable via dod-json even with a frontmatter flag).

## Testing Approach

**`work-item-dod.spec.ts`** — add:

- `readCodeReviewBlockingFrontmatter`: `: true` → `true`, `: false` → `false`, absent → `undefined`
  (and tab/space tolerance).
- `resolveCodeReviewPolicy` matrix:
  - `{ runLevelDefault: true, frontmatter: undefined }`, no dod → `blocking: true`.
  - `{ runLevelDefault: true, frontmatter: false }` → `false` (escape hatch).
  - `runLevelDefault: true`, dod-json `codeReviewBlocking: false` → `false` (dod escape hatch).
  - `{ runLevelDefault: false, frontmatter: true }` → `true`.
  - `{ runLevelDefault: false, frontmatter: undefined }` → `false`.
  - dod-json `false` + frontmatter `true` → `false` (dod beats frontmatter).

**Input-schema specs** (`develop-task/input-schema.spec.ts` exists; **create**
`develop-story/input-schema.spec.ts`): `codeReviewBlocking` defaults `true`; explicit `false`
round-trips.

**`pipeline-state.spec.ts`**: state default `codeReviewBlocking === true`; assert
`parse-repo-url-step` seed echoes `init.codeReviewBlocking ?? true` (the existing spec pattern for
`baseBranch`/`approvalGates` is the template).

**Fullspine harness** (`*.harness.ts`, develop-task + develop-story):

- (a) Default run, no per-doc flag, planted high-confidence bug → CR issue in `top_issues`, gate
  FAIL, routes to `qa-fix`.
- (b) Doc with `code_review_blocking: false` → advisory, gate unchanged.
- (c) A fix cycle re-reviews `qa-fix`'s change → cycle-2 review runs, `CR-2-*` IDs may appear.

**Commands**: `npm run typecheck` → clean; `npm test` → unit + schema specs; `npm run harness` →
fullspine incl. the three scenarios. Manual: `npm run pipeline -- --kind story --file <ref>` against
a repo whose diff has a high-confidence correctness bug and no `code_review_blocking` flag — expect
block → qa-fix → re-review → PASS (or 5-cycle cap); re-run with `code_review_blocking: false` and
confirm the same bug stays advisory.
