---
id: task.11
title: "NFR9 remote-filesystem provider — route file edits off the host process"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-13
updated: 2026-06-18
completed_date: 2026-06-18
assignee: unassigned
estimated_effort_hours: 8
risk_level: medium
epic: null
github_issue: 162
pr_number: 201
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.11, Phase 4 follow-up)"
---

# Task 11: NFR9 remote-filesystem provider — route file edits off the host process

**GitHub Issue**: [#162](https://github.com/Gamaroff/syntact/issues/162)

**Review**: ✅ All recommendations from [`task.11.review.1.nfr9-remote-filesystem-provider.md`](task.11.review.1.nfr9-remote-filesystem-provider.md) implemented 2026-06-18 (paths corrected post-reorg; `writeFile` redesigned to `processes.spawn`+stdin; registry/remediation-plan reconciled).

> Detailed implementation guide: [task.11.plan.nfr9-remote-filesystem-provider.md](task.11.plan.nfr9-remote-filesystem-provider.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — **task.11** (NFR9 follow-up from task.2), Phase 4. Depends on **task.2** (Done, PR #152).

## 1. Overview

**One-sentence description:** Close the NFR9 gap left by task.2 by making the per-run `Workspace` **filesystem** provider-pluggable — so when a remote/untrusted sandbox is selected, source-file reads and writes execute *inside the sandbox* (via `sandbox.executeCommand`) and never touch the Mastra host filesystem.

**Scope:** Add a `StubRemoteFilesystem` that implements `WorkspaceFilesystem` by routing every file operation through the bound per-run sandbox's `executeCommand`, and make `createRunWorkspace` select it (vs the trusted-local `LocalFilesystem`) coherently with the already-pluggable sandbox provider. Abstraction-only — **no remote SDK, no network** — exactly as task.2's `StubRemoteSandbox` proved the sandbox seam.

**Key deliverables:**
1. `StubRemoteFilesystem` — a real `WorkspaceFilesystem` (`extends MastraFilesystem`) whose file ops delegate to `sandbox.executeCommand`, proving the filesystem seam is provider-agnostic with no host `node:fs` / `node:child_process` write.
2. `createRunWorkspace` selects the filesystem provider **coherently with the sandbox** (one knob — `SYNTACT_SANDBOX_PROVIDER` — flows through `sandbox.provider`), so `remote-stub` runs route file edits off-host while `local` keeps the trusted-local `LocalFilesystem`.
3. A type-strip-safe spec proving that, under the `remote-stub` provider, the file-edit ops produce **zero host-fs writes** and route through the sandbox instead.

**Expected outcome:** The file-edit surface introduced by task.2 (`writeFileTool`/`editFileTool`/`readFileTool` on `developAgent`/`qaFixAgent`) is honoured by a sandbox-routed filesystem whenever a non-local sandbox is active, removing the standing NFR9 confidentiality/isolation gap for untrusted repos. The FR6 path guard and deterministic `filesModified` reconciliation continue to hold unchanged across both providers.

## 2. Motivation

**Current problems:**
1. **NFR9 gap (the reason this task exists).** task.2's `createRunWorkspace` hardcodes `new LocalFilesystem({ basePath: workingDir, contained: true })` (`pipeline/workspace/workspace.ts:35`). `LocalFilesystem` performs reads/writes **in the Mastra host process**. That is acceptable for the trusted-local default (it matches `LocalSandbox`), but it means that even when a remote/untrusted sandbox is selected, the agent's source-file edits still land on the host fs — exactly the confidentiality/isolation boundary NFR9 exists to protect.
2. **Asymmetric seam.** The *command-execution* path is already provider-pluggable: `createRunSandbox` switches `LocalSandbox` vs `StubRemoteSandbox` on `SYNTACT_SANDBOX_PROVIDER`, and `runRepoCommand` guarantees every target-repo command routes through `sandbox.executeCommand`, never host `child_process` (`pipeline/workspace/sandbox.ts:9-66`). The *filesystem* path was deliberately deferred — task.2's own code comment names this follow-up: *"A remote filesystem provider for untrusted repos is the follow-up (task.11), mirroring the `StubRemoteSandbox` seam"* (`workspace.ts:26-28`). Today a run can have a remote sandbox **and** a host-process filesystem — an incoherent, leaky combination.
3. **No proof the filesystem abstraction is provider-agnostic.** task.2 proved the sandbox seam offline with `StubRemoteSandbox`; there is no equivalent proof that file edits can be driven by a non-host filesystem, so the `Workspace` filesystem seam is untested against anything but `LocalFilesystem`.

**Benefits of the solution:**
1. Closes the NFR9 isolation gap: under a non-local sandbox, source edits never touch the host fs.
2. Restores symmetry with the proven sandbox seam — sandbox and filesystem become coherent (a remote sandbox implies a remote filesystem) and are driven by a single config knob.
3. Proves the `Workspace` filesystem abstraction is provider-agnostic offline (no SDK, no network), so a real remote provider (E2B / Modal / Daytona / Blaxel, or routing through the sandbox's native fs) drops in later with **no call-site change**.
4. Preserves task.2's guarantees: the FR6 write-surface guard and deterministic `filesModified` reconciliation are filesystem-agnostic and continue to hold across both providers.

## 3. Technical Background

**Current architecture (post task.2):**
- `bind-sandbox-step` (`pipeline/workspace/steps/bind-sandbox-step.ts:49-58`) resolves the per-run sandbox via `createRunSandbox({ workingDir })`, starts it, then builds the per-run `Workspace` via `createRunWorkspace({ workingDir, sandbox })` and stashes both on `requestContext` (`'sandbox'`, `'workspace'`).
- `createRunSandbox` (`pipeline/workspace/sandbox.ts:37-47`) is **provider-pluggable**: `SandboxProvider = 'local' | 'remote-stub'`, resolved from `SYNTACT_SANDBOX_PROVIDER` → `LocalSandbox` or `StubRemoteSandbox`. The returned handle advertises `.provider` (`'local'` / `'remote-stub'`).
- `createRunWorkspace` (`pipeline/workspace/workspace.ts:33-47`) is **NOT** provider-pluggable: it always builds `new LocalFilesystem({ basePath: workingDir, contained: true })` regardless of which sandbox provider was selected. **This is the NFR9 gap.**
- The file-edit ops (`pipeline/tools/file-edit-ops.ts`) are already filesystem-agnostic: they take an injected `WorkspaceFilesystem` and call only `fs.exists`, `fs.readFile`, `fs.writeFile`. The FR6 guard (`workspace-path-guard.ts`) and write-log reconciliation (`file-edit-tracking.ts`) sit above the filesystem and do not depend on the provider.

**Target architecture:**
- `createRunWorkspace` selects the filesystem provider **coherently with the bound sandbox** by switching on `sandbox.provider`:
  - `'local'` → `new LocalFilesystem({ basePath: workingDir, contained: true })` (unchanged trusted-local default).
  - any non-local provider (`'remote-stub'`, future real providers) → `new StubRemoteFilesystem(sandbox)`, which routes every file op through the sandbox — reads/metadata via `sandbox.executeCommand`, content writes via `sandbox.processes.spawn` (stdin).
- Because `sandbox.provider` is itself derived from `SYNTACT_SANDBOX_PROVIDER`, the single existing knob flows through end-to-end with **no new env var** and **no incoherent combination** (you cannot get remote-sandbox + host-fs).
- `StubRemoteFilesystem extends MastraFilesystem` (the same abstract base `LocalFilesystem` extends — it provides the lifecycle wrapper) and implements the file-op surface (`readFile`, `writeFile`, `appendFile`, `deleteFile`, `copyFile`, `moveFile`, `mkdir`, `rmdir`, `readdir`, `exists`, `stat`) by composing POSIX commands run through the sandbox — `sandbox.executeCommand` for reads/metadata and `sandbox.processes.spawn` (stdin) for content writes — mirroring how `StubRemoteSandbox` delegates execution to an inner `LocalSandbox` to keep results real without a real backend.

### Current vs Target (Decision Flow)

```mermaid
flowchart TD
    Env["SYNTACT_SANDBOX_PROVIDER"] --> CRS["createRunSandbox()"]
    CRS -->|local| LS["LocalSandbox"]
    CRS -->|remote-stub| SRS["StubRemoteSandbox"]
    LS --> SBX["bound sandbox handle\n(.provider)"]
    SRS --> SBX
    SBX --> CRW["createRunWorkspace({ workingDir, sandbox })"]

    subgraph TODAY["Today (NFR9 gap)"]
        CRW -. always .-> LFS_old["LocalFilesystem\n(HOST process — leaks under remote sandbox)"]
    end

    subgraph TARGET["task.11 (coherent)"]
        CRW2["createRunWorkspace switches on sandbox.provider"]
        CRW2 -->|local| LFS["LocalFilesystem (host — trusted default)"]
        CRW2 -->|non-local| SRF["StubRemoteFilesystem\n→ sandbox.executeCommand (off-host)"]
    end
```

**Clarifications:**
- `StubRemoteFilesystem` is an **offline stub**: it adds no dependency and reaches no network. It exists to prove that file ops can be driven by something other than a host `LocalFilesystem`. The inner `executeCommand` it routes through is, in the `remote-stub` case, still ultimately a `LocalSandbox` (per `StubRemoteSandbox`) — so the test asserts *routing*, not real remote isolation. That is the same fidelity contract task.2 accepted for the sandbox seam.
- The FR6 guard and `filesModified` write-log live **above** the filesystem (in `file-edit-ops.ts`), so they are unaffected — this task changes only which `WorkspaceFilesystem` implementation sits underneath.

## 4. Scope

**In scope:**
- ✅ `StubRemoteFilesystem` implementing `WorkspaceFilesystem` via `sandbox.executeCommand` (offline, no SDK, no network).
- ✅ Provider selection in `createRunWorkspace`, derived from `sandbox.provider` (reusing `SYNTACT_SANDBOX_PROVIDER`).
- ✅ A spec proving the `remote-stub` provider produces zero host-fs writes for the file-edit ops and routes through the sandbox.
- ✅ Doc/comment updates removing the "task.11 follow-up" NFR9 caveat from `workspace.ts` once closed.

**Out of scope:**
- ❌ A **real** remote filesystem provider / SDK integration (E2B, Modal, Daytona, Blaxel, FUSE/s3fs mounts). This task proves the seam; the real backend lands when a real remote *sandbox* provider is wired (the same gating task.2 applied to `StubRemoteSandbox`).
- ❌ Any change to the FR6 path guard, `filesModified` reconciliation, or the file-edit tool surface — those are filesystem-agnostic and stay as task.2 shipped them.
- ❌ Changing the trusted-local default behaviour (`local` runs keep `LocalFilesystem` byte-for-byte).
- ❌ Selecting the filesystem provider independently of the sandbox (no separate `SYNTACT_FILESYSTEM_PROVIDER` — sandbox and fs move together by design).

## 5. Breaking Changes

**None — additive and behaviour-preserving for the default.**

The only call-site change is inside `createRunWorkspace`, which gains a branch on `sandbox.provider`. For the default `local` provider the constructed filesystem is identical to today (`LocalFilesystem({ basePath, contained: true })`), so every existing run, spec, and harness behaves byte-for-byte the same. The new `StubRemoteFilesystem` path is reachable only when `SYNTACT_SANDBOX_PROVIDER` selects a non-local sandbox — a configuration that is itself not the default and was not exercised end-to-end before. No public signature changes (`createRunWorkspace`'s existing `{ workingDir, sandbox }` options are unchanged).

## 6. Implementation Plan

> Detailed implementation guide: [task.11.plan.nfr9-remote-filesystem-provider.md](task.11.plan.nfr9-remote-filesystem-provider.md)

**Number of phases:** 3

### Phase 1 — `StubRemoteFilesystem` (offline, sandbox-routed)
- **Risk:** Medium
- **Files:** `src/mastra/pipeline/workspace/remote-filesystem.ts` (new), `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (new), `src/mastra/pipeline/workspace/sandbox.ts` (modify — add `processes` passthrough to `StubRemoteSandbox`)
- **Changes:**
  - [x] Implement `StubRemoteFilesystem extends MastraFilesystem` (the abstract base `LocalFilesystem` also extends — it supplies the `_init`/`_destroy`/status lifecycle for free).
  - [x] Implement the read/metadata surface via `sandbox.executeCommand`: `readFile` (`cat`), `exists` (`test -e`), `stat`, `deleteFile` (`rm`), `copyFile`/`moveFile` (`cp`/`mv`), `mkdir`/`rmdir` (`mkdir -p`/`rmdir`), `readdir` (`ls -1`). Prioritise the three the file-edit ops actually call — `exists`, `readFile`, `writeFile`; implement the rest as thin wrappers (or throw `NotSupported` where a real provider would, documented).
  - [x] **`writeFile`/`appendFile` route content via stdin, NOT argv.** `ExecuteCommandOptions` has **no stdin field** (verified: its base `CommandOptions` = timeout/env/cwd/onStdout/onStderr/abortSignal/maxRetainedBytes only). The API's stdin path is `sandbox.processes.spawn(cmd)` → `ProcessHandle` (`writer.end(content)` / `sendStdin`) → `wait()`. Implement `writeFile` as `mkdir -p $(dirname)` (executeCommand) then `spawn(\`tee <quoted-path>\`)`, write `content` through the process stdin/writer, and check `wait().exitCode`. Only the **path** is interpolated into the command string (clone-relative, FR6-guarded — shell-quote it); the **content** (the real quoting hazard) never touches argv. `appendFile` = `tee -a`.
  - [x] **Add a `processes` passthrough to `StubRemoteSandbox`** (`pipeline/workspace/sandbox.ts`): `get processes() { return this.inner.processes; }` — mirrors the existing `executeCommand` delegation so the spawn-based stdin path reaches the inner `LocalSandbox`. Without this, `writeFile` cannot route through the stub.
  - [x] Set `provider = 'remote-stub'`, `name = 'StubRemoteFilesystem'`, a derived `id`, and confine all paths under the sandbox working dir.
  - [x] Spec: drive `writeRepoFile`/`readRepoFile`/`editRepoFile` against a `StubRemoteFilesystem` wrapping a sandbox spy, assert **zero host-fs writes**; assert reads route via `executeCommand` (`cat`/`test`) and writes route via `processes.spawn` (`tee`) with content delivered through stdin (never argv). Cover a multi-line + special-char byte-exact round-trip.
- **Dependencies:** none (task.2 already merged).

### Phase 2 — coherent provider selection in `createRunWorkspace`
- **Risk:** Low
- **Files:** `src/mastra/pipeline/workspace/workspace.ts`
- **Changes:**
  - [x] Switch the constructed `filesystem` on `sandbox.provider`: `'local'` → `LocalFilesystem` (unchanged); non-local → `new StubRemoteFilesystem(sandbox)`.
  - [x] Keep the `tools:` config (approval off / read-before-write on) identical across both providers.
  - [x] Update the JSDoc/NFR9 comment block: the gap is now closed for the seam; note the real-backend deferral.
- **Dependencies:** Phase 1.

### Phase 3 — verification & caveat cleanup
- **Risk:** Low
- **Files:** `file-edit-tools.harness.ts` (optional remote-mode assertion). Note: the `StubRemoteSandbox.processes` passthrough lands in Phase 1 (it is a code change, not a comment).
- **Changes:**
  - [x] Confirm `local`-provider runs are byte-for-byte unchanged (existing workspace/file-edit specs + harnesses green).
  - [~] _(Optional — deferred.)_ Extend `file-edit-tools.harness.ts` to run once under `SYNTACT_SANDBOX_PROVIDER=remote-stub`. Deferred: `remote-filesystem.spec.ts` already drives the real `writeRepoFile`/`readRepoFile`/`editRepoFile` ops through the sandbox-routed fs and asserts zero host-fs writes + spawn/executeCommand routing + byte-exact round-trip — the harness extension would add little beyond the unit proof and run under a separate tsx runner. A real remote provider task should add it.
  - [x] Remove/rephrase the "task.11 follow-up" caveat text in `workspace.ts` now that the seam exists.
- **Dependencies:** Phases 1–2.

## 7. Files Summary

**Core Implementation:**
1. ✅ `src/mastra/pipeline/workspace/remote-filesystem.ts` (new) — `StubRemoteFilesystem extends MastraFilesystem`; a thin wrapper delegating every file op to the routing helper (below).
1b. ✅ `src/mastra/pipeline/workspace/remote-filesystem-routing.ts` (new) — `createSandboxRoutedFs` + `shellQuote`: the type-strip-safe routing core (reads via `sandbox.executeCommand`, content writes via `sandbox.processes.spawn` stdin). Extracted so the spec can exercise the routing under the strip-types runner (the concrete `MastraFilesystem` import in item 1 does not load there). [project memory — test-runner-strip-types-constraints]
2. ✅ `src/mastra/pipeline/workspace/workspace.ts` (modify) — `createRunFilesystem` selects fs provider from `sandbox.provider`; NFR9 JSDoc rewritten (seam closed; real backend deferred).
3. ✅ `src/mastra/pipeline/workspace/sandbox.ts` (modify) — added `get processes()` passthrough to `StubRemoteSandbox` so the stdin write path reaches the inner `LocalSandbox`.

**Tests:**
4. ✅ `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (new) — 10 tests: zero host-fs writes + read-via-`executeCommand` / write-via-`processes.spawn` routing + byte-exact multi-line/special-char round-trip + FR6 guard + NotSupported deferrals + shellQuote escaping.
5. ⏭ `src/mastra/pipeline/workspace/file-edit-tools.harness.ts` (optional — **deferred**) — remote-mode end-to-end assertion. The unit spec (item 4) already proves the remote routing end-to-end through the real `file-edit-ops`; deferred to a real-provider task.

**Reference (read, not modified):**
6. `src/mastra/pipeline/tools/file-edit-ops.ts` — the filesystem-agnostic consumer that must keep working unchanged. (`StubRemoteSandbox` in `sandbox.ts` — now modified, see item 3 — is also the structural template.)

**Documentation:**
7. ✅ `docs/development/pipeline-review-remediation-plan.md` — flip task.11 status; reconcile "skip/dependency-gated" → "actionable now as a stub seam"; Change Log row.
8. ✅ `docs/tasks/task-registry.md` — task.11 is already registered (registry is at Next Available 14); ensure its row reflects the final status — **no `Next Available` change**.

## 8. Testing Strategy

**Unit Tests:**
- Scope: `StubRemoteFilesystem` file ops + provider selection.
- Actions: drive `writeRepoFile`/`readRepoFile`/`editRepoFile` (the real task.2 ops) against a `StubRemoteFilesystem` backed by a sandbox spy; assert (a) the spy's `executeCommand` was called with the expected command shape, (b) **no host-fs write occurred** (spy/temp-dir watcher confirms the host path is untouched), (c) round-trip read returns what was written.
- Command: `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
- Target: new module fully covered; the spec must be type-strip-safe (only `import type` from `@mastra/core`, inject the sandbox) per the project test-runner constraint.

**Integration Tests:**
- Scope: the file-edit tools end-to-end under both providers.
- Actions: run `file-edit-tools.harness.ts` once with the default `local` provider (regression) and optionally once with `SYNTACT_SANDBOX_PROVIDER=remote-stub`, asserting the clone is mutated via the sandbox path in the latter.

**Performance Tests:**
- Metrics: none required — `remote-stub` is offline; no perf baseline claimed. (A real provider task would benchmark round-trip latency.)

**Consumer Tests:**
- Scope: existing workspace + file-edit specs/harnesses must stay green unchanged on the `local` default — the proof that this change is additive.

## 9. Success Criteria

**FUNCTIONAL:**
- [x] Under `SYNTACT_SANDBOX_PROVIDER=remote-stub`, `developAgent`/`qaFixAgent` file edits route through `sandbox.executeCommand` and produce **zero writes to the Mastra host filesystem**.
- [x] Under the default `local` provider, `createRunWorkspace` constructs an identical `LocalFilesystem` — no behavioural change.
- [x] The FR6 path guard still rejects story/task-doc and outside-clone paths under both providers (guard sits above the filesystem; unchanged).
- [x] `filesModified` reconciliation still records every write under both providers.

**PERFORMANCE:**
- [x] No regression in `local`-provider runs (same `LocalFilesystem`; no added work on the default path).

**CODE QUALITY:**
- [x] New module + spec are type-strip-safe and pass under `node --experimental-strip-types`.
- [x] `tsc --noEmit` clean; full spec suite green; no new `eslint-disable`.
- [x] `StubRemoteFilesystem` mirrors `StubRemoteSandbox`'s structure (same abstract base pattern, same "delegate to keep results real" idiom).

**MIGRATION:**
- [x] `workspace.ts` NFR9 caveat updated to reflect the closed seam + the real-backend deferral.
- [x] Remediation plan + task-registry updated; the standing NFR9 follow-up is marked resolved-as-seam.

## 10. Risk Assessment

**HIGH RISK:**
- *(none)* — the change is additive, gated behind a non-default config, and the default path is byte-identical.

**MEDIUM RISK:**
1. **`WorkspaceFilesystem` surface is broad.** The interface requires many members (`copyFile`, `moveFile`, `mkdir`, `readdir`, `stat`, …) beyond the three the file-edit ops use.
   - Probability: Medium · Impact: Medium (a real workflow path could call an unimplemented member).
   - Mitigation: extend `MastraFilesystem` (lifecycle handled by the base); fully implement the ops the pipeline exercises (`exists`/`readFile`/`writeFile`), implement the cheap `executeCommand` wrappers for the rest, and make any genuinely-deferred member throw a clear `NotSupported`-style error rather than silently no-op. Audit which members the develop/qa-fix path actually reaches.
   - Rollback: revert the `createRunWorkspace` branch — the `local` default is untouched.
2. **Writing file content without a stdin option on `executeCommand`.** `ExecuteCommandOptions` exposes **no stdin field**, so content cannot be piped through `executeCommand`. Interpolating arbitrary content into argv (`echo`/heredoc) would re-introduce the exact quoting fragility task.2 moved *away* from.
   - Probability: Medium · Impact: Medium (corrupted writes for content with special chars/newlines, or no working write path at all).
   - Mitigation: use the API's real stdin path — `sandbox.processes.spawn(\`tee <quoted-path>\`)` then deliver `content` via `ProcessHandle.writer.end()` / `sendStdin()` and check `wait().exitCode`. Only the path is interpolated (clone-relative, FR6-guarded, shell-quoted); content never touches argv. Requires the `StubRemoteSandbox.processes` passthrough (Phase 1). Cover multi-line + special-char content in the spec; assert byte-equal round-trip. Document this as a stub limitation a real provider's native fs API would avoid.

**LOW RISK:**
1. **Fidelity of the stub.** `remote-stub` ultimately runs on a `LocalSandbox`, so it proves *routing*, not real isolation.
   - Mitigation: documented explicitly (same contract task.2 accepted); the seam — not the isolation — is what ships here.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 1 hour):**
- Triggers: any regression on `local`-provider runs, or spec/harness failure on `develop`.
- Steps: (1) revert the `createRunWorkspace` provider branch to the unconditional `LocalFilesystem`; (2) leave `remote-filesystem.ts` + spec in place (dead but harmless) or revert the whole feature branch.
- Validation: workspace + file-edit specs and `file-edit-tools.harness.ts` green on the `local` default; `tsc --noEmit` clean.

**PARTIAL ROLLBACK (1–2 hours):**
- When to use: `StubRemoteFilesystem` works for `read`/`write` but a less-common member (`copyFile`/`readdir`) misbehaves.
- Steps: keep the seam + the working members; make the misbehaving member throw `NotSupported` until fixed forward (the develop/qa-fix path does not call it).

**FORWARD FIX:**
- When to use: encoding/quoting edge cases in the stub's `writeFile`.
- Approach: fix the `tee`/stdin path forward with an added spec case — no need to revert the seam.

**ROLLBACK TRIGGERS:**
- Critical: `local`-default behaviour changes; suite/harness red.
- Non-critical: a `remote-stub`-only edge case (encoding, an unimplemented member) — fix forward.

---

## Implementation Record

**Status:** Ready for Review · **Completed:** 2026-06-18 · **Branch:** `feature/task.11.nfr9-remote-filesystem-provider`

### Implementation Summary

All 3 phases complete. The per-run `Workspace` filesystem is now provider-pluggable and selected coherently with the bound sandbox, closing the NFR9 gap left by task.2. `local` runs are byte-identical; any non-local sandbox now routes file edits off-host through `StubRemoteFilesystem`.

### Approach

- **`StubRemoteFilesystem extends MastraFilesystem`** (`remote-filesystem.ts`) — implements the full 11-member abstract surface; a thin delegating wrapper. Reads/metadata route through `sandbox.executeCommand` (`cat`/`test`); content writes route through `sandbox.processes.spawn(`tee …`)` with the content delivered via the process **stdin** (`writer.end`) — never argv, so multi-line/special-char content can't be mangled by shell quoting (only the FR6-guarded, shell-quoted path is interpolated). `readdir`/`stat` throw a clear NotSupported error (return-shape fidelity through shell parsing is fragile and the develop/qa-fix path never reaches them).
- **Type-strip-safe split** — the routing logic lives in `remote-filesystem-routing.ts` (`createSandboxRoutedFs`, `import type` only) so the spec can drive it under `node --experimental-strip-types`; the `MastraFilesystem`-importing class is verified by `tsc --noEmit`. Mirrors the existing `file-edit-ops`/`sandbox` accommodation. [project memory — test-runner-strip-types-constraints]
- **`createRunWorkspace`** (`workspace.ts`) — new `createRunFilesystem(workingDir, sandbox)` branches on `sandbox.provider`: `'local'` → `LocalFilesystem` (unchanged); non-local → `StubRemoteFilesystem(sandbox)`. One knob (`SYNTACT_SANDBOX_PROVIDER`) flows through `sandbox.provider` — no new env var, no incoherent combination. NFR9 JSDoc rewritten to "seam closed; real backend deferred".
- **`StubRemoteSandbox.processes`** (`sandbox.ts`) — added `get processes() { return this.inner.processes; }` so the stdin write path reaches the inner `LocalSandbox`, mirroring the existing `executeCommand` delegation.

### Testing Results

- New spec `remote-filesystem.spec.ts`: **10/10 pass** under `node --experimental-strip-types`.
- Full suite (`npm test`): **824/824 pass**, 0 fail — confirms the `local` default is byte-identical (additive change).
- `tsc --noEmit`: clean. `biome lint`: 0 errors. `biome format`: applied. No new `eslint-disable`/`biome-ignore`.

### Deferred Work

- Phase 3 optional harness extension (`file-edit-tools.harness.ts` under `remote-stub`) — deferred; the unit spec already proves remote routing end-to-end. A real remote-provider task should add it.

### Change Log

| Date | Change |
|------|--------|
| 2026-06-18 | Implemented task.11 (3 phases): `StubRemoteFilesystem` + type-strip-safe routing helper, `StubRemoteSandbox.processes` passthrough, coherent fs provider selection in `createRunWorkspace`, NFR9 caveat cleanup. New spec (10 tests) + full suite green; tsc/lint clean. Status `ready-for-development` → `in-progress` → `ready-for-review`. |

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.11.gate.1.nfr9-remote-filesystem-provider.yml`

All Definition of Done criteria verified:

- ✅ **Success Criteria:** all FUNCTIONAL / PERFORMANCE / CODE QUALITY / MIGRATION criteria met (3/3 phases).
- ✅ **Tests:** new `remote-filesystem.spec.ts` (10 tests); full suite 824/824; `tsc --noEmit` clean; biome lint/format clean.
- ✅ **PR:** [#201](https://github.com/Gamaroff/syntact/pull/201) (merged 2026-06-18).
- ✅ **Documentation:** task Implementation Record + Change Log; code JSDoc (NFR9 seam-closed); remediation plan updated. CHANGELOG.md N/A (internal tooling, no public/API change).
- ✅ **Security:** the NFR9 isolation improvement — off-host file edits, content via stdin (no argv injection), FR6 guard preserved.
- ⚠️ **Compliance:** N/A (no GDPR/PCI/WCAG/PII surface).

**Detailed Verification Log:** see [task.11.dod.1.nfr9-remote-filesystem-provider.md](./task.11.dod.1.nfr9-remote-filesystem-provider.md).

**Task marked as ACCEPTED on:** 2026-06-18

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-18
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.11.qa.1.nfr9-remote-filesystem-provider.md](./task.11.qa.1.nfr9-remote-filesystem-provider.md)
- **Gate File**: [task.11.gate.1.nfr9-remote-filesystem-provider.yml](./task.11.gate.1.nfr9-remote-filesystem-provider.yml)

### Test Coverage Summary
- **Tests Executed**: 10 new (full suite 824/824)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. NFR9 isolation seam closed (zero host-fs writes proven); local default byte-identical; tsc + lint clean.

