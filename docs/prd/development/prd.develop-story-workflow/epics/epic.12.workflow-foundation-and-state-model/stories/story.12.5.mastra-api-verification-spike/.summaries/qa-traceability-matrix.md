# QA Traceability Matrix — Story 12.5 (Mastra operator/API verification spike)

**Acceptance Criteria Count:** 3
**Verification Methodology:** Type-check / export-presence / live-usage citations (no unit tests — spike expected)
**Generated:** develop-story pipeline Step 5 (forced run), re-verified against installed `@mastra/core 1.38.0`

| AC # | Acceptance Criterion (abbrev) | Verification Method | Source Evidence | Coverage |
|------|-------------------------------|---------------------|-----------------|----------|
| **AC1** | All builder operators (`.branch`/`.dountil`/`.dowhile`/`.map`/`.parallel`/`.foreach`/`.then`/`.commit`/`.sleep`), suspend/resume/state (`suspend`/`run.resume`/`resumeSchema`/`bail`/`stateSchema`/`setState`/`getStepResult`), agent `structuredOutput`, `options.onError`/`onFinish` present & compatibly shaped vs `1.38.0`. | Type-check vs installed package + live-usage | Builder: `develop-story-workflow.ts:90–152`; suspend/resume/state: `resume-run.ts:40–41,56,111`, `state.ts`, `resume-detector-gate-step.ts`; structuredOutput: `agents/develop-story/*-output.ts` | **Full** — re-confirmed via installed dts + live usage in shipped spine |
| **AC2** | `@mastra/core/workspace` exports `Workspace`/`LocalFilesystem`/`LocalSandbox` as **values**; `WorkspaceFilesystem` type-only; `WorkspaceFilesystemResolver` re-exported **type-only** (supply resolver structurally). | Export-presence (value vs type-only) + live-usage | Installed dts: `dist/workspace/workspace.d.ts:379` (`export declare class Workspace`), `dist/workspace/index.d.ts:3,5` (`LocalFilesystem`/`LocalSandbox` value re-exports), `:12` (`WorkspaceFilesystem` type-only), `workspace.d.ts:49` (`WorkspaceFilesystemResolver` = type alias / type-only); live: `sandbox.ts:1,41` | **Full** — value-vs-type distinctions re-verified against `1.38.0` dts during this run (matches Review #6) |
| **AC3** | Clarifications recorded: (1) loop caps in step/exit code (no `.dountil maxIterations`); (2) `await result.object`; (3) `workflow.createRun()` async (`createRunAsync()` removed); (4) mutually-exclusive `.branch`. | Doc verification + live proofs | Epic AC §Story 12.5; live: `develop-story-workflow.ts:128–149` (loop caps), `agents/*-output.ts` (await object), `resume-run.ts:40–41` (createRun async), `develop-story-workflow.ts:118–127` (partition `.branch`) | **Full** — recorded in epic AC + re-confirmed by live patterns |

## Summary

**3/3 ACs traced — all Full coverage.** Verification via type-check (operators present in `@mastra/core 1.38.0`), export-presence (workspace subpath value vs type-only re-verified against installed dts), and live-usage citations (every confirmed primitive exercised in the shipped workflow spine). No unit tests — spike by design; continuous proof via downstream stories' `tsc --noEmit` + `mastra build` passing on the confirmed surface.
