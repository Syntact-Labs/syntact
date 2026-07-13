# Sprint Review Summary — Story 14.2

**Story:** Extract `pipeline/workspace` + `pipeline/tools` (move-only)
**Epic:** 14 — Pipeline Framework Extraction
**Status:** ✅ Accepted (2026-06-15)
**PR:** [#177](https://github.com/Gamaroff/syntact/pull/177) → `feature/epic.14.pipeline-framework-extraction`
**Issue:** [#166](https://github.com/Gamaroff/syntact/issues/166)

## Summary

Relocated the workspace lifecycle and the six generic deterministic tool families into the
`src/mastra/pipeline/` layer (`pipeline/workspace/` + `pipeline/tools/`), so every descriptor shares one
provisioning/sandbox/tooling implementation. A pure, byte-equivalent move — the diff is `git mv` renames
plus import/comment-path strings only.

## Acceptance Criteria Met

- **AC1** — `pipeline/workspace/` owns the workspace lifecycle (provision, sandbox, re-materialize, resume, cleanup, workspace).
- **AC2** — `pipeline/tools/` owns the six generic tool families, each with its tool/pure-helper split intact.
- **AC3** — all imports updated; old `workspace/develop-story/` deleted; no re-export shim.
- **IV1–IV3** — specs + harnesses pass at new paths; FR6 guard + provider selection + commit re-entry semantics unchanged.

## Key Changes

- 15 files → `src/mastra/pipeline/workspace/`; 19 files → `src/mastra/pipeline/tools/`.
- `bug-report.harness.ts` → `tools/develop-story/` (beside its subject).
- ~32 consumers re-pathed (3 agents, ~12 workflow steps, workflow + harnesses, 8 `repo-root` importers).
- Deleted `src/mastra/workspace/develop-story/` (+ empty `workspace/` parent); no shim.
- Discovered & fixed an extra transitional seam beyond the plan: moved `commit*` → `tools/develop-story/auth/git-auth`.

## Testing & QA

- `tsc --noEmit`: clean.
- `npm test`: 667/667 specs pass, 0 fail (assertions unedited — drift-proof).
- Harnesses: 12/12 pass via `tsx`.
- QA gate: **PASS** (100/100), 0 issues. All 4 NFRs PASS.

## Files Modified

- **Added:** `src/mastra/pipeline/workspace/` (15), `src/mastra/pipeline/tools/` (19) [via rename].
- **Modified (import-only):** 32 consumer files across `agents/`, `workflows/develop-story/` (+ steps + harnesses), and 8 story-flavoured `*-tool.ts`.
- **Deleted:** `src/mastra/workspace/develop-story/` (16 files moved out), empty `workspace/` parent.
- **Unchanged:** `src/mastra/index.ts` (additive-only invariant, NFR5).

## Known Limitations

- Transitional outbound seams (`pipeline/workspace/` + `pipeline/tools/commit*` → `tools/develop-story/auth` and `→ implementation-report`) remain until Story 14.3 relocates `auth/`/`tracker/`. Expected mid-extraction — not layering violations.

## Impact

Establishes `pipeline/workspace/` and `pipeline/tools/` as the shared generic layer, leaving a clean
boundary for Stories 14.3 (tracker/gates/loops), 14.4 (factory), and 14.5 (agents).
