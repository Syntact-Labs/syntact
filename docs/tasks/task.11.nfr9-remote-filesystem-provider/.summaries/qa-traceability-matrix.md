# QA Traceability Matrix

**Task**: task.11.nfr9-remote-filesystem-provider.md  
**Generated**: 2026-06-18

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1 (FUNCTIONAL): remote-stub provider routes file edits through `sandbox.executeCommand` and produces zero host-fs writes | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (IV2, IV4) | `src/mastra/pipeline/workspace/remote-filesystem-routing.ts` (lines 99-107, 72-91: readFile via cat, writeFile via tee stdin) | full | — |
| SC2 (FUNCTIONAL): local provider constructs identical `LocalFilesystem` with no behavioural change | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (IV1: read routing), existing workspace specs (regression) | `src/mastra/pipeline/workspace/workspace.ts` (lines 25-29: createRunFilesystem branch on sandbox.provider) | full | — |
| SC3 (FUNCTIONAL): FR6 path guard rejects task/story docs under both providers | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (IV5) | `src/mastra/pipeline/tools/file-edit-ops.ts` (guard sits above filesystem, unchanged) | full | — |
| SC4 (FUNCTIONAL): `filesModified` reconciliation records every write under both providers | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (IV2, IV6, IV7) | `src/mastra/pipeline/tools/file-edit-tracking.ts` (integrated via file-edit-ops consumer, unchanged) | full | — |
| SC5 (PERFORMANCE): no regression in local-provider runs | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (full suite green), existing suite (824/824 pass) | `src/mastra/pipeline/workspace/workspace.ts` (lines 26-27: local path byte-identical to pre-seam) | full | — |
| SC6 (CODE QUALITY): new module + spec type-strip-safe, pass under `node --experimental-strip-types` | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (10/10 pass) | `src/mastra/pipeline/workspace/remote-filesystem-routing.ts` (import type only, extractable) | full | — |
| SC7 (CODE QUALITY): `tsc --noEmit` clean, full spec suite green, no new `eslint-disable` | Full suite validation (824/824 pass, tsc clean, biome lint 0 errors, biome format applied) | `src/mastra/pipeline/workspace/remote-filesystem.ts`, `remote-filesystem-routing.ts`, `workspace.ts` (modified), `sandbox.ts` (modified) | full | — |
| SC8 (CODE QUALITY): `StubRemoteFilesystem` mirrors `StubRemoteSandbox` structure | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (full driving suite) | `src/mastra/pipeline/workspace/remote-filesystem.ts` (extends MastraFilesystem, delegates via routed), `sandbox.ts:75-123` (StubRemoteSandbox pattern) | full | — |
| SC9 (MIGRATION): `workspace.ts` NFR9 caveat updated to reflect closed seam + real-backend deferral | Not directly tested (documentation change) | `src/mastra/pipeline/workspace/workspace.ts` (lines 12-47: JSDoc rewritten) | partial | Documentation update verified inline; no automated spec |
| SC10 (MIGRATION): Remediation plan + task-registry updated; standing NFR9 follow-up marked resolved-as-seam | Not directly tested (documentation change) | `docs/development/pipeline-review-remediation-plan.md`, `docs/tasks/task-registry.md` (referenced in task.11.md section 7) | partial | Documentation verification deferred to doc review step |
| IV1: Reads route via `executeCommand` (test + cat), never host fs | `remote-filesystem.spec.ts:130-144` | `remote-filesystem-routing.ts:94-96` (exists via test), `99-107` (readFile via cat) | full | — |
| IV2: Writes route via `processes.spawn` (tee) with content via stdin, never argv | `remote-filesystem.spec.ts:146-166` | `remote-filesystem-routing.ts:72-91` (teeWrite via spawn, content via writer.end) | full | — |
| IV3: Byte-exact round trip (multi-line + special chars) | `remote-filesystem.spec.ts:168-179` | `remote-filesystem-routing.ts:52-54` (toStdin passthrough), `72-91` (tee streaming) | full | — |
| IV4: Zero host-fs writes (NFR9 guarantee) | `remote-filesystem.spec.ts:181-198` (tmpdir watcher confirms host untouched) | `remote-filesystem-routing.ts:entire routing core; no node:fs import` | full | — |
| IV5: FR6 guard rejects task/story docs before sandbox call | `remote-filesystem.spec.ts:200-213` | `file-edit-ops.ts` (guard above filesystem, unchanged); `remote-filesystem.ts` never called | full | — |
| IV6: editRepoFile reads via cat then writes via tee | `remote-filesystem.spec.ts:215-228` | `remote-filesystem-routing.ts:99-107` (readFile), `109-111` (writeFile); integration via `file-edit-ops.ts` | full | — |
| IV7: appendFile routes via tee -a stdin | `remote-filesystem.spec.ts:230-239` | `remote-filesystem-routing.ts:113-115` (appendFile → teeWrite with append=true) | full | — |
| IV8: stat/readdir throw NotSupported-style error | `remote-filesystem.spec.ts:241-247` | `remote-filesystem-routing.ts:168-184` (NotSupported deferral for both) | full | — |
| IV9: writeFile throws when sandbox lacks process manager | `remote-filesystem.spec.ts:249-258` | `remote-filesystem-routing.ts:73-77` (guard on sandbox.processes) | full | — |
| shellQuote: escapes embedded single quotes safely | `remote-filesystem.spec.ts:260-263` | `remote-filesystem-routing.ts:46-49` (shellQuote implementation) | full | — |
| `StubRemoteSandbox.processes` passthrough added | Not directly in spec (integration assumption) | `sandbox.ts:120-122` (get processes() delegation) | unit | Verified by IV2/IV4 integration (processes must exist for tee spawn) |
