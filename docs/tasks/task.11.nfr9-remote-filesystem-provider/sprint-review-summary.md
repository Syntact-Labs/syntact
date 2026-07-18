# Sprint Review Summary — Task 11: NFR9 remote-filesystem provider

**Status:** ✅ Accepted · **Date:** 2026-06-18 · **PR:** [#201](https://github.com/Gamaroff/syntact/pull/201) → develop · **Issue:** #162

## Summary

Closed the NFR9 isolation gap left by task.2: `createRunWorkspace` previously hardcoded
`LocalFilesystem` regardless of which sandbox provider was active. Added `StubRemoteFilesystem`
(a full `MastraFilesystem` implementation routing reads via `sandbox.executeCommand` and content
writes via `sandbox.processes.spawn` stdin), updated `createRunWorkspace` to select the filesystem
provider coherently from `sandbox.provider`, and added the `processes` passthrough to
`StubRemoteSandbox`. Under `SYNTACT_SANDBOX_PROVIDER=remote-stub`, file edits now route off-host
and produce zero Mastra host-fs writes. The `local` default is byte-identical.

## Success criteria met

- ✅ `StubRemoteFilesystem extends MastraFilesystem` — full 11-member surface; reads via `executeCommand`, writes via `processes.spawn` stdin (content never touches argv — no shell-quoting hazard)
- ✅ `remote-filesystem-routing.ts` — type-strip-safe routing core extracted so spec runs under `node --experimental-strip-types`
- ✅ `createRunFilesystem` in `workspace.ts` branches on `sandbox.provider` (`'local'` → `LocalFilesystem` unchanged; non-local → `StubRemoteFilesystem`)
- ✅ `StubRemoteSandbox.get processes()` passthrough added to `sandbox.ts` — stdin write path reaches inner `LocalSandbox`
- ✅ New spec `remote-filesystem.spec.ts` (10 tests): zero host-fs writes proven, read/write routing asserted, byte-exact multi-line/special-char round-trip, FR6 guard, NotSupported deferrals, shellQuote escaping
- ✅ `workspace.ts` NFR9 JSDoc updated: seam closed; real backend deferred
- ✅ `tsc --noEmit` clean; full suite **824/824 green**; biome lint/format clean; no new suppressions

## Files

- `src/mastra/pipeline/workspace/remote-filesystem.ts` (new)
- `src/mastra/pipeline/workspace/remote-filesystem-routing.ts` (new)
- `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` (new — 10 tests)
- `src/mastra/pipeline/workspace/workspace.ts` — `createRunFilesystem` + NFR9 JSDoc update
- `src/mastra/pipeline/workspace/sandbox.ts` — `StubRemoteSandbox.processes` passthrough

## QA

Gate **PASS** (100/100) — `task.11.gate.1.nfr9-remote-filesystem-provider.yml`. 2 review cycles,
1 QA cycle; no critical or important issues.

## Known limitations / future work

- `StubRemoteFilesystem` is an offline stub: it proves routing fidelity, not real remote isolation.
  A real backend (E2B, Modal, Daytona, etc.) drops in with no call-site change once a real remote
  sandbox provider is wired.
- `readdir` / `stat` throw `NotSupported` — the develop/qa-fix path never reaches them; implement
  when a real provider is added.
- Optional `file-edit-tools.harness.ts` remote-mode extension deferred; unit spec already proves
  remote routing end-to-end.
