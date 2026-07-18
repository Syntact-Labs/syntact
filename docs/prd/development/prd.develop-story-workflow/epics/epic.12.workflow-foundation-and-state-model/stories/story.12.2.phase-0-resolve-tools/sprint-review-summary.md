# Sprint Review Summary — Story 12.2

**Story:** 12.2 — Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch)
**Epic:** Epic 12 — Workflow Foundation and State Model
**Status:** ✅ Accepted (2026-06-11)
**PR:** [#129](https://github.com/Gamaroff/syntact/pull/129) → `feature/epic.12.workflow-foundation-and-state-model`
**Issue:** [#125](https://github.com/Gamaroff/syntact/issues/125)

## Summary

Completed the Phase-0 story resolver from a bare-path stub into a full `storyRef` resolver. The resolver classifies every supported ref form (absolute / clone-relative path, directory, bare filename, GitHub issue number-or-URL, Jira key), resolves it to an absolute story file inside the per-run clone (FR21 re-rooting), and enforces the FR2 / R3-2 / R3-9 HALT guards — wired through the settled `setState(terminalReason='halt')` → `bail` mechanism so a terminal or structurally-invalid story stops before any branch/tracker side-effect.

## Acceptance Criteria Met

- **AC1** — Deterministic resolution of all 6 ref forms to the same absolute file; derives `epicId`/`storyId`/`storyDir`/`epicBranch`.
- **AC2** — HALT on unresolved ref and on parent-epic-file-not-found.
- **AC3** — HALT on terminal status (ready-for-review/accepted/cancelled), with deprecated-synonym normalization before gating.
- **AC4** — HALT on missing `epic:` (R3-9), ordered before epic-not-found; HALT on unexpected status (R3-2).
- **AC5** — `Planned` routed exactly like `Draft` (proceeds).
- **AC6** — Every HALT realised via the settled `setState(terminalReason='halt')` → `bail` (snapshot preserved, D2).
- **IV1–IV3** — accepted halts / Planned proceeds; FR21 re-rooting proven; `tsc --noEmit` clean, weatherAgent composition unchanged.

## Key Features Implemented

- Pure, strip-types-safe resolver (`resolve-story.ts`) with injected `ResolveFsOps`; shared `globToRegExp`/`matchGlob` matcher.
- Wrapper step (`resolve-story-step.ts`) with `bail`-based settled HALT, real `node:fs` ops, and `storyDir` state write.
- Defence-in-depth `escapeRegExp` hardening on `grepFrontmatter` (raised during DoD security review).

## Files Modified

- `src/mastra/workflows/develop-story/steps/resolve-story.ts` (resolver + HALT guards)
- `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` (bail wiring, realFsOps, storyDir, regex-escape hardening)
- `src/mastra/workflows/develop-story/steps/resolve-story.spec.ts` (new — 19 cases)
- `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` (removed superseded stub tests)

## Testing & QA

- `resolve-story.spec.ts`: 19/19. Full strip-types suite: 542/542. `tsc --noEmit`: clean.
- QA Gate: **PASS (100/100)** — `story.12.2.gate.1.phase-0-resolve-tools.yml`. 0 QA fix cycles.

## Known Limitations / Future Work

- None blocking. `grepFrontmatter` regex-escape hardening already applied; no outstanding gate recommendations.

## Demo Notes

Headless workflow change — demonstrate via `node --experimental-strip-types --test "src/**/resolve-story.spec.ts"` and (optionally) `mastra dev` Studio running `develop-story-workflow` against a fixture `storyRef`, showing a terminal-status fixture finishing via `bail`.
