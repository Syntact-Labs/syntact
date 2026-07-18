# Sprint Review Summary — Story 14.4

**Story:** Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story
**Status:** ✅ Accepted (2026-06-15)
**PR:** [#181](https://github.com/Gamaroff/syntact/pull/181) → `feature/epic.14.pipeline-framework-extraction`
**QA Gate:** PASS (100/100)

## Summary

The epic's pivot from *move* to *abstract*. Introduced the two abstractions that turn "the next pipeline
is a fork" into "the next pipeline is a descriptor": the `WorkItemDescriptor` contract (FR2) and the
`createDevelopPipeline(descriptor)` factory (FR3). Re-expressed the existing `developStoryWorkflow` as
`createDevelopPipeline(storyDescriptor)` (FR4) — proving the seam on the one existing consumer.

## Acceptance Criteria Met

- **AC1** — `WorkItemDescriptor` contract defined in full (FR2 shape), generic over the work item.
- **AC2** — `createDevelopPipeline(descriptor)` assembles the complete spine; consumes `descriptor.agents`,
  `resolveStep`, `branchStrategy`; imports zero story modules (layering direction enforced).
- **AC3** — `developStoryWorkflow = createDevelopPipeline(storyDescriptor)`; workflow id, input schema, and
  run/resume API unchanged (CR1/NFR5).

## Key Features Implemented

- `pipeline/descriptor/work-item-descriptor.ts` — the contract.
- `pipeline/factory/create-develop-pipeline.ts` — the factory (verbatim spine reproduction).
- `pipelines/develop-story/{story-descriptor,develop-story-workflow}.ts` — descriptor + re-expression.
- Decomposition (A): the 5 agent-backed steps + create-branch converted to descriptor-parameterized step factories.
- Task 3: gate steps (`approval-gate-step`, `on-halt-gate-step`) genericised over `S extends PipelineState`.

## Technical Details

- **Byte-equivalent (NFR4):** 667 spec cases + 12 harnesses pass with assertions unedited; `tsc --noEmit`
  clean; the workflow id resolves to `develop-story-workflow`.
- **Files:** +2 contract/factory, +2 descriptor/workflow, 6 steps + 2 gates modified, `index.ts` path-only,
  old workflow deleted (no shim), spec moved.

## Testing & QA

- QA gate: PASS (100/100), 0 issues, NFRs all PASS.
- Runner note: harnesses run via `node --import tsx --test`; specs via `node --experimental-strip-types --test`.

## Known Limitations / Future Work (Story 14.5)

- `descriptor.agents` are the existing hand-authored agents (template-rebuild → 14.5).
- `writableSections` typed + populated; per-agent rule-text consumption → 14.5.
- Residual inherited 14.3.1 D2/D3 coupling (analysis-helper agents, role output schemas, `statusLifecycle`→`story-status`,
  `artifactNaming` report-naming, `qaGateSchema` import) → 14.5. None trips the Task 7 layering gate.

## Impact

The pipeline framework is now descriptor-driven on its first consumer — a second pipeline (e.g. develop-task,
prd.B / Epic 15) becomes a descriptor, not a fork.
