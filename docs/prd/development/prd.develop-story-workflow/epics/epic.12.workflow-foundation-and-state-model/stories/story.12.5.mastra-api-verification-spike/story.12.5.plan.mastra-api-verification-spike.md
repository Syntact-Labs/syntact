---
id: story.12.5.plan
title: "Verification Plan: Mastra operator/API verification spike"
type: plan
story-ref: story.12.5.mastra-api-verification-spike.md
---

# Verification Plan: Mastra operator/API verification spike

> Requirements and acceptance criteria: [story.12.5.mastra-api-verification-spike.md](story.12.5.mastra-api-verification-spike.md)
>
> **As-built.** The spike is complete (executed 2026-05-30, re-verified 2026-06-04). This plan documents
> the verification *methodology* — how the gate was run and how to re-run it on any `@mastra/core` bump —
> rather than a forward implementation guide. There is no source to write; the spike code was quarantined.

## Overview

A read-only, version-pinned presence/shape check of every `@mastra/core` primitive the
`develop-story-workflow` design depends on, run before any composition is built. The deliverable is a
verification finding (recorded in the epic AC), not shipped code. The gate is re-runnable: it is the
standing check that must pass on every `@mastra/core` version bump.

## Verification Methodology (how the gate runs)

The check is a **type-level + export-presence** probe, not a runtime harness. Because `@mastra/core` does
not load under `node --experimental-strip-types`, the surface is verified via `tsc`, not `node:test`.

### Step 1: Pin the version

```bash
git show HEAD:package-lock.json | grep -A2 '"node_modules/@mastra/core"'   # → 1.38.0
npm ls @mastra/core                                                        # confirm resolution
```

The lockfile is authoritative — `package.json`'s `^1.38.0` range is not the contract; the resolved
`1.38.0` is. [Source: docs/architecture/concepts/tech-stack.md §Frameworks & libraries]

### Step 2: Probe the workflow-builder operators (AC1)

Type-reference the full builder chain in a scratch `.ts` and run `npx tsc --noEmit`:

```ts
createWorkflow({ id, inputSchema, outputSchema, stateSchema, options: { onFinish, onError } })
  .then(step)
  .branch([[condA, stepA], [condB, stepB]])   // conditions a TOTAL PARTITION (every matching arm runs)
  .dountil(bodyStep, async ({ state }) => predicate(state))   // NO maxIterations option — cap in step code
  .commit();
```

Confirm `.map`, `.parallel`, `.foreach`, `.sleep`, `.dowhile` resolve on the builder type, and the
`options.onFinish` / `options.onError` callbacks accept `WorkflowFinishCallbackResult` /
`WorkflowErrorCallbackInfo`. *As-built proof:* `develop-story-workflow.ts:90-152`.

### Step 3: Probe suspend/resume + state (AC1, AC3)

```ts
const run = await workflow.createRun({ runId });   // async, Promise<Run> — createRunAsync() is GONE
await run.resume({ requestContext, resumeData });  // resumeSchema-validated
// inside steps: setState(...), getStepResult(...), suspend(), bail()
```

The single most important finding is the drift: **`createRunAsync()` → `workflow.createRun()` (async)**.
*As-built proof:* `src/mastra/workspace/develop-story/resume-run.ts:40-41, 56, 111` (cites `workflow.d.ts:254-260, 557-574`).

### Step 4: Probe agent `structuredOutput` (AC1, AC3)

Confirm an agent configured with a `structuredOutput` schema returns a result whose typed payload is read
via `await result.object` (not a synchronous property). *As-built proof:* the seven structured-output
analysis agents (`src/mastra/agents/develop-story/*-output.ts`, Story 9.7).

### Step 5: Probe the `@mastra/core/workspace` subpath exports (AC2)

```ts
import { Workspace, LocalFilesystem, LocalSandbox } from '@mastra/core/workspace'; // VALUES
import type { WorkspaceFilesystem } from '@mastra/core/workspace';                 // TYPE-ONLY
// WorkspaceFilesystemResolver is NOT barrel-exported — supply structurally:
const filesystem = ({ requestContext }) => new LocalFilesystem(/* basePath from requestContext */);
```

Confirm the three values import without a type-only error and `WorkspaceFilesystemResolver` is absent from
the named exports. *As-built proof:* `src/mastra/workspace/develop-story/sandbox.ts:1, 41` (value import +
`new LocalSandbox(...)`); type-only `WorkspaceSandbox` at `run-tests-tool.ts:3`, `re-materialize.ts:7`.

### Step 6: Record findings + quarantine (AC1-3, IV1)

- Fold the four clarifications + the one drift into the epic AC (§"Story 12.5").
- Delete the scratch probe file — no spike code ships; the `weatherAgent` composition stays untouched.

## Key Patterns and References

- **Total-partition `.branch` conditions** — `.branch` runs *every* matching arm, so predicates must
  partition the state value (`=== true` vs `!== true`). [Source: develop-story-workflow.ts:118-127]
- **Loop caps live in step + exit-predicate code**, never a `.dountil` option. [Source: develop-story-workflow.ts:128-149; Story 10.3/10.4]
- **`requestContext`-routed workspace** — the resolver is supplied structurally, not imported. [Source: epic AC §Story 12.5; sandbox.ts]

## Testing Approach

There are no unit tests for a spike. The standing verification is:

1. **Re-run this gate** (Steps 1-5 above) on any `@mastra/core` bump — `tsc --noEmit` clean on the probe.
2. **Continuous downstream proof** — every Epic 7-11 story builds green (`tsc --noEmit` + `mastra build`)
   on the confirmed surface; a future bump that breaks an operator shape surfaces as a downstream build break.

## Out of Scope (deferred to the Epic 6 spike extension)

Workspace **runtime shape** — resolver invocation timing, sandbox lifecycle, and `requestContext`
propagation across suspend/resume. This spike confirms export presence and constructor `filesystem`
acceptance only; remote sandboxes (E2B / Modal / Daytona / Blaxel) are separate, not-yet-installed
packages and are not covered here. [Source: epic §Story 12.5 follow-up]
