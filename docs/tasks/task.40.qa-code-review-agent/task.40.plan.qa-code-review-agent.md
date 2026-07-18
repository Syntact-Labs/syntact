---
id: task.40.plan
title: "Implementation Plan: Diff-level code-review agent in the Mastra QA loop"
type: plan
task-ref: task.40.qa-code-review-agent.md
---

# Implementation Plan: Diff-level code-review agent in the Mastra QA loop

> Requirements and success criteria: [task.40.qa-code-review-agent.md](task.40.qa-code-review-agent.md)

## Overview

Add a `qaCodeReviewAgent` (review tier) that reviews the change's scoped diff for correctness bugs + cleanups, wired into the QA loop exactly like `traceabilityMapperAgent`: gated, diff-scoped, judge-informing, advisory-posting, with deterministic opt-in blocking. Mirror existing seams throughout — almost no new infrastructure.

## Phase-by-Phase Implementation Guide

### Phase 1 — Agent + output schema

**`src/mastra/agents/shared/analysis-outputs.ts`** — add (zod-only, no `@mastra/core`):

```ts
export const qaCodeReviewOutputSchema = z.object({
  findings: z.array(z.object({
    id: z.string(),                                    // 'CR-{n}'
    category: z.enum(['bug', 'cleanup']),
    severity: z.enum(['low', 'medium', 'high']),
    confidence: z.enum(['low', 'medium', 'high']),
    file_line: z.string(),                             // 'path:line'
    finding: z.string(),
    suggested_action: z.string(),
    suggested_owner: z.literal('dev'),
  })).max(20),
  truncated_count: z.number().int(),
});
export type QaCodeReviewOutput = z.infer<typeof qaCodeReviewOutputSchema>;
```

**`src/mastra/agents/shared/qa-code-review-agent.ts`** — mirror `traceability-mapper-agent.ts`:

```ts
import { Agent } from '@mastra/core/agent';
import { reviewModelConfig } from '../model-config';
export { qaCodeReviewOutputSchema, type QaCodeReviewOutput } from './analysis-outputs';

// Reviewer logic mirrors the canonical prompt in the SEPARATE agent-skills repo:
//   agent-skills repo → shared/resources/qa-code-review-prompt.md (not vendored into syntact).
// KEEP ALIGNED — this is a cross-repo pointer, not a local path.
export const qaCodeReviewAgent = new Agent({
  id: 'qa-code-review-agent',
  name: 'QA Code Review Agent',
  instructions: `You are the QA pipeline's read-only diff code reviewer …
    A. CORRECTNESS BUGS (category: bug): logic/off-by-one/null/async/race/API-misuse/security-in-change.
    B. CLEANUPS (category: cleanup): reuse of existing utils, simplification, efficiency.
    Verify each candidate against the surrounding code; prefer few high-confidence findings.
    Only report issues attributable to THIS diff. Empty/irrelevant diff → empty findings.
    Emit qaCodeReviewOutputSchema; bug findings rate real impact, cleanups usually severity low.`,
  model: reviewModelConfig,   // review tier — adversarial bug-finding is a reasoning task
  tools: {},                  // pure reasoning node (ADR 0001 §Invariant 2) — diff injected as content
});
```

Register in `src/mastra/index.ts` additively (next to the other shared analysis agents).

### Phase 2 — Opt-in policy + gating predicate

**`src/mastra/pipeline/state/work-item-dod.ts`** — extend `deterministicConstraints` + add the resolver (mirror `failOnLint`/`resolveLintPolicy`):

```ts
// in WorkItemDoDSchema.deterministicConstraints:
codeReviewBlocking: z.boolean().optional(),

export interface CodeReviewPolicy { codeReviewBlocking: boolean; }
export function resolveCodeReviewPolicy(
  workItemDod: WorkItemDoDInput | undefined,
  fallback: { codeReviewBlocking: boolean },
): CodeReviewPolicy {
  return { codeReviewBlocking: workItemDod?.deterministicConstraints?.codeReviewBlocking ?? fallback.codeReviewBlocking };
}
```

**`src/mastra/pipeline/steps/lite-mode-check.ts`** — add (mirror `shouldRunTraceabilityMapper`):

```ts
export function shouldRunCodeReview(state: { pipelineMode?: string }): boolean {
  return state.pipelineMode === 'standard';   // skip in lite mode
}
```

### Phase 3 — QA-loop wiring (`src/mastra/pipeline/loops/qa-loop-body-step.ts`)

Inside the `if (!skipJudge) { … }` block, **after** `storyText` is in scope and alongside the traceability-mapper block (~L745–820), BEFORE the `qaStoryAgent` judge call:

1. **Scope the diff** — reuse the lint-scope seam already used at Step 2e:

```ts
let codeReviewContext = state.codeReviewContext ?? '';
if (shouldRunCodeReview(state) && (cycleNum === 1 || !codeReviewContext)) {
  const diffNames = await runRepoCommand(sandbox, 'git', ['diff', '--name-only', `${state.baseBranch}...HEAD`]);
  const changed = diffNames.exitCode === 0 ? changedLintFiles(diffNames.stdout) : [];
  if (changed.length && changed.length <= DEFAULT_CHANGED_FILE_CAP) {
    const patch = await runRepoCommand(sandbox, 'git', ['diff', `${state.baseBranch}...HEAD`, '--', ...changed]);
    const out = await generateStructured(
      () => qaCodeReviewAgent.generate(
        `Review this diff for correctness bugs and cleanups.\n\n${patch.stdout}`,
        { requestContext, structuredOutput: jsonStructuredOutput(qaCodeReviewOutputSchema) },
      ),
      'qa/qaCodeReviewAgent',
      { schema: qaCodeReviewOutputSchema },
    );
    codeReviewContext = serializeCodeReview(out);                 // one-line-per-finding summary
    await setState({ ...state, qaCycleCount: cycleNum, codeReviewContext });
    // advisory always:
    await wireQaCodeReviewComment(trackerAdapter, undefined, { issueRef: trackerIssueRef, prUrl: state.prUrl, cycle: cycleNum, summary: codeReviewContext });
    appendToReport(reportPath, `Code Review (cycle ${cycleNum}): ${out.findings.length} finding(s)`);
    state.lastCodeReview = out;   // hold for the post-judge blocking append
  }
}
```

2. **Inject into the judge** — prepend `codeReviewContext` to the existing `qaStoryPromptPreamble` (next to `mapperContext`).

3. **Opt-in blocking** — AFTER `gate = out.gate;` (the judge result):

```ts
const crPolicy = resolveCodeReviewPolicy(state.workItemDod, { codeReviewBlocking: false });
if (crPolicy.codeReviewBlocking && state.lastCodeReview) {
  const blocking = state.lastCodeReview.findings.filter(f => f.category === 'bug' && f.confidence === 'high');
  blocking.forEach((f, i) => gate.top_issues.push({
    id: `CR-${cycleNum}-${i + 1}`, severity: f.severity, finding: f.finding,
    suggested_action: f.suggested_action, suggested_owner: 'dev',
  }));
  if (blocking.length) gate.nfr_validation.reliability = { status: 'FAIL', notes: 'Code-review correctness bug(s)' };
}
```

`state` additions (`codeReviewContext`, `lastCodeReview`) go in `src/mastra/pipeline/state/work-item-extension.ts` (mirror `mapperContext` — same file). The unchanged `isQaGateExit` router (`loops/qa-loop-check.ts`) then routes a non-empty `top_issues` to qa-fix. (`decideGate` in `qa-gate-output.ts` computes the gate decision, not the loop route.)

**`src/mastra/pipeline/tracker/tracker-stage-wiring.ts`** — add `wireQaCodeReviewComment` mirroring `wireQaCycleComment` with a cycle-keyed marker.

### Phase 4 — Test-system parity

**`develop-task-fullspine.harness.ts`** — add the 6th mock BEFORE the factory dynamic import, a stub object, and the spy entry:

```ts
const CODE_REVIEW = qaCodeReviewOutputSchema.parse({ findings: [], truncated_count: 0 });
mock.module('../../agents/shared/qa-code-review-agent', {
  namedExports: { qaCodeReviewAgent: fixedStub('codeReview', CODE_REVIEW), qaCodeReviewOutputSchema },
});
```

Add a scenario: seed a doc with `dod-json` `codeReviewBlocking:true` + a develop stub that leaves a bug; stub `qaCodeReviewAgent` to return one `bug`/`confidence:high` finding → assert it lands in `top_issues` and routes to qaFix. Inverse: no opt-in → advisory, gate unaffected.

**task.38** — add `qaCodeReviewAgent` to the live agent-contract smoke list.

**Unit specs** — `analysis-outputs.spec.ts` (or co-located): `qaCodeReviewOutputSchema` parse; `work-item-dod.spec.ts`: `resolveCodeReviewPolicy`; `lite-mode-check.spec.ts`: `shouldRunCodeReview`; a small pure helper `mapCodeReviewToTopIssues(findings, cycle)` extracted for testability of the bug+high filter.

### Phase 5 — Validation

`npm run typecheck && npx biome lint src/... && npm test && npm run harness`. Confirm the deterministic gate scenarios in the existing qa-loop-body harness are unchanged.

## Key Patterns and References

- **Agent template:** `src/mastra/agents/shared/traceability-mapper-agent.ts` (construction + schema re-export + jsonPromptInjection note).
- **Gated + injected analysis agent:** `qa-loop-body-step.ts` traceability-mapper block (`shouldRunTraceabilityMapper`, `mapperContext`, preamble injection, state caching).
- **Diff seam + cap:** `gates/lint-scope.ts` (`changedLintFiles`, `DEFAULT_CHANGED_FILE_CAP`) + the Step 2e usage in `qa-loop-body-step.ts`.
- **Opt-in blocking precedent:** `work-item-dod.ts` (`failOnLint`, `resolveLintPolicy`) + `buildGateFromLintVerdict` (`top_issues` synthesis shape).
- **Structured-output wrapper:** `pipeline/agents/require-agent-object.ts` (`generateStructured` + `jsonStructuredOutput`).
- **Canonical reviewer logic:** `agent-skills/shared/resources/qa-code-review-prompt.md` (keep the agent instructions aligned).

## Testing Approach

- Pure helpers (`resolveCodeReviewPolicy`, `shouldRunCodeReview`, `mapCodeReviewToTopIssues`, schema) get strip-types-safe `.spec.ts`.
- The agent + loop wiring are verified by the full-spine harness (mocked, deterministic) + task.38 (one live contract call).
- Guard: assert the existing deterministic-gate scenarios in `qa-loop-body-step.harness.ts` still pass unchanged (determinism guardrail).
