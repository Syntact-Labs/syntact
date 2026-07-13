# Sprint Review Summary — Story 6.2

**Story:** Phase -1 provisioning (clone into per-`runId` working dir)
**Epic:** epic.6.workspace-provisioning-multi-repo-isolation
**Completed:** 2026-06-06
**PR:** [#57](https://github.com/Gamaroff/syntact/pull/57)
**Issue:** [#52](https://github.com/Gamaroff/syntact/issues/52)
**QA Score:** 95/100 · Gate: PASS

---

## What Was Delivered

Story 6.2 delivers the Phase -1 provisioning substrate: five standalone importable modules that clone a target repository into a per-`runId` isolated working directory, assert the conforming `docs/` tree (CR6), and wire the FR21 re-rooting seam (`repoRoot(requestContext)`) into a Mastra `Workspace` factory. An additive state schema extension (`workingDir`, `provisioned`) enables downstream stages to re-root against the cloned checkout.

---

## Acceptance Criteria Delivered

| AC | Description | Status |
| --- | --- | --- |
| AC1 | Per-`runId` working-dir routing via `Workspace` | ✅ Done |
| AC2 | Provision step clones `repoUrl`@`baseBranch`, writes state + requestContext | ✅ Done |
| AC3 | HALTs fast on clone failure or missing `docs/` tree (blocking outcome) | ✅ Done |
| AC4 | `repoRoot(requestContext)` accessor — single FR21 seam, throws if unset | ✅ Done |
| AC5 | `developStoryStateSchema` extended additively with `workingDir` + `provisioned` | ✅ Done |

---

## Files Delivered

| File | Type |
| --- | --- |
| `src/mastra/tools/develop-story/repo-root.ts` | NEW |
| `src/mastra/tools/develop-story/repo-root.spec.ts` | NEW |
| `src/mastra/workspace/develop-story/provision.ts` | NEW |
| `src/mastra/workspace/develop-story/provision.spec.ts` | NEW |
| `src/mastra/workspace/develop-story/workspace.ts` | NEW |
| `src/mastra/workflows/develop-story/steps/provision-step.ts` | NEW |
| `src/mastra/workflows/develop-story/state.ts` | MODIFIED (additive) |

---

## Testing

- **17/17 tests pass** (`npm test` — Node.js native test runner)
- **0 TypeScript errors** (`./node_modules/.bin/tsc --noEmit --strict`)
- **Fixture strategy:** `git init -b develop` working repo seeded at test time, cloned via `file://` — no network, no auth, deterministic
- **IV4:** `src/mastra/index.ts` unchanged — no production registration

---

## Key Design Decisions

- `workingDir` is `z.string().optional()` in state schema — prevents validation failures before provisioning runs
- `workspace.ts`, `provision-step.ts`, and `state.ts` have no co-located specs by design: relative imports prevent `node:test --experimental-strip-types` execution; tsc strict is the coverage mechanism (mirrors Story 6.1 precedent)
- `cloneRepo` uses `execFile` with a typed array (no shell string) — no injection surface
- `repoRoot(requestContext)` is the **only** path to the per-run working directory; no `process.cwd()` anywhere

---

## Dependencies Unblocked

Story 6.2 is a prerequisite for:
- **Story 6.3** — Sandbox isolation (sandboxed dev-story step)
- **Story 6.4** — Auth handshake (credentialsRef wiring)
- Epic 12 — Workflow Foundation (workflow assembly + `src/mastra/index.ts` registration)

---

## Notes for Product Owner

This story delivers standalone importable modules with no production registration — the workflow is not yet wired into the Mastra engine and cannot affect runtime behaviour. The provisioning substrate is complete and ready for Story 6.3 to build on.
