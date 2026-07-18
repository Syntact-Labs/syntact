---
epic_number: 5
story_number: 3
title: "Verification procedure in README/AGENTS"
status: "accepted"
priority: "Medium"
estimated_effort_hours: 4
created: 2026-06-03
updated: 2026-06-03
completed_date: 2026-06-03
pr_number: 38
prd_source: "prd.mastra-project-setup.md"
story_type: "documentation"
risk_level: "low"
dependencies: [1, 2, 3, 4] # epic numbers — Epics 1–4 must be installed (provides the real versions/layout to verify)
github_issue: 37
---

# Story 5.3: Verification procedure in README/AGENTS

**GitHub Issue**: [#37](https://github.com/Gamaroff/syntact/issues/37)

**Review**: ✅ All review recommendations from `story.5.3.review.1.verification-procedure.md` implemented 2026-06-03

## Status

Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Report**: [story.5.3.qa.1.verification-procedure.md](./story.5.3.qa.1.verification-procedure.md) · **Gate**: [story.5.3.gate.1.verification-procedure.yml](./story.5.3.gate.1.verification-procedure.yml) — ✅ PASS (100/100)

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** AC1 (procedure documented in README; AGENTS cross-links) + AC2 (fresh-clone runnable — validated end-to-end incl. live agent invocation) + IV1 (doc-only).
- ✅ **Verification:** procedure executed on this checkout (no automated suite — `npm test` is a stub by design); commands match `package.json`.
- ✅ **PR:** #38 (targets epic branch), QA-approved.
- ✅ **Documentation:** README.md + AGENTS.md created; `source-tree.md` planned markers flipped to real (NFR8/FR16).
- ✅ **Security:** NFR6 — no secrets committed; `.env.example` referenced only.
- ✅ **Compliance:** documentation standards + Gitflow v3.0 / Conventional Commits.

**Story marked as ACCEPTED on:** 2026-06-03

**Detailed Verification Log:** See [story.5.3.dod.1.verification-procedure.md](./story.5.3.dod.1.verification-procedure.md) for full evidence.

## Story

**As a** framework maintainer,
**I want** the repeatable verification procedure documented,
**so that** a fresh clone can reproduce a working runtime with no tribal knowledge.

## Acceptance Criteria

1. **AC1:** the repeatable verification procedure (`npm install` → `tsc --noEmit` → `mastra build` → `mastra dev` → invoke example agent) is documented in `README.md` and/or `AGENTS.md`. (FR17)
2. **AC2:** a fresh clone following the procedure yields a runnable runtime. (NFR5)

### Integration Verification

- **IV1:** doc-only change; the runtime is untouched.

### Rollback

Revert the doc edit (doc-only change). See **Rollback Plan** in Dev Notes.

## Tasks / Subtasks

> Detailed implementation guide: [story.5.3.plan.verification-procedure.md](story.5.3.plan.verification-procedure.md)

- [x] **Task 1: Author `README.md` as the canonical verification entry point** (AC: 1)
  - [x] Create `README.md` at the repo root (it does **not** exist yet — confirmed: `source-tree.md` lists it as *(planned, Story 5.3)*). [Source: docs/architecture/concepts/source-tree.md#L29]
  - [x] Include a one-paragraph project description (`syntact` is a Mastra runtime project — composition root `src/mastra/`, example weather agent) sourced from the existing layout doc and runbook — do **not** invent product scope. [Source: docs/architecture/concepts/source-tree.md; docs/runbooks/run-mastra-server.md#L1-L5]
  - [x] Add a **Prerequisites** subsection: Node ≥ 22.13.0 (`engines.node`), a populated `.env` with a provider key matching the agent's `model` string. [Source: package.json#engines; docs/runbooks/run-mastra-server.md#prerequisites]
  - [x] Add a **Verification procedure** subsection with the five ordered steps and their expected results, using the exact commands (project scripts where they exist; `npx tsc --noEmit` is a direct call — there is no `typecheck` script): `npm install` → `npx tsc --noEmit` (exit 0) → `npm run build` (`mastra build`, artifacts in `.mastra/output/`) → `npm run dev` (`mastra dev`, Studio on `http://localhost:4111`) → invoke the example agent. The `npm run build`/`npm run dev` commands MUST match `package.json` scripts verbatim. [Source: package.json#scripts; docs/runbooks/run-mastra-server.md#build-and-boot; prd.mastra-project-setup.md#fr17]
  - [x] Document the example-agent invocation both ways (Studio: Agents → Weather Agent → "What's the weather in London?"; headless: `curl` the `/api/agents/weather-agent/generate` endpoint), and note the synthetic-data response shape. [Source: docs/runbooks/run-mastra-server.md#verify-an-agent]
  - [x] Note the provider-key caveat (the runtime **boots** without a key, but **invoking** an agent needs the matching provider key) and the `GOOGLE_API_KEY` gotcha. [Source: docs/runbooks/run-mastra-server.md#environment-setup]
  - [x] Note the port-4111 override (`MASTRA_DEV_PORT`) per NFR4. [Source: prd.mastra-project-setup.md#nfr4; docs/runbooks/run-mastra-server.md#port-override]
  - [x] Link out to `docs/runbooks/run-mastra-server.md` for full environment setup and troubleshooting rather than duplicating it (DRY — the runbook is the deep reference; README is the canonical short procedure). [Source: docs/runbooks/run-mastra-server.md]
- [x] **Task 2: Author `AGENTS.md` as agent/contributor guidance pointing at the procedure** (AC: 1)
  - [x] Create `AGENTS.md` at the repo root (does **not** exist yet — `source-tree.md` lists it as *(planned, Story 5.3) agent/contributor guidance*). [Source: docs/architecture/concepts/source-tree.md#L28]
  - [x] Keep it short: orient a contributor/agent to the repo (Mastra runtime under `src/mastra/`, docs-driven workflow under `docs/prd` + `.agents`/`.claude` skills), and **cross-link** the README verification procedure as the single source of truth — do **not** duplicate the five steps. [Source: docs/architecture/concepts/source-tree.md; docs/architecture/concepts/coding-standards.md]
  - [x] Reference the always-load architecture concept docs a contributor should read first (`docs/architecture/concepts/{coding-standards,tech-stack,source-tree}.md`). [Source: skills-config.yaml#devLoadAlwaysFiles; docs/architecture/concepts/]
- [x] **Task 3: Validate the procedure against a real run (AC2 / NFR5)** (AC: 2)
  - [x] Execute the documented procedure end-to-end on this checkout and capture the actual results: `npm install` clean, `npx tsc --noEmit` exit 0, `npm run build` success, `npm run dev` Studio reachable on `localhost:4111`, example agent invocable (Studio or curl; requires a provider key in `.env`). [Source: docs/runbooks/run-mastra-server.md#build-and-boot; prd.mastra-project-setup.md#nfr5]
  - [x] If a provider key is not available in the run environment, record the agent-invocation step as **verified to the boot/registration boundary** (`/api/agents` lists `weather-agent`) and explicitly note the key-gated invocation as the documented manual step — do not claim a live LLM response that was not produced. [Source: docs/runbooks/run-mastra-server.md#verify-an-agent] — _A real `GOOGLE_API_KEY` was present, so the live invocation was completed (not just the boundary): the agent returned the expected synthetic response. Recorded honestly below._
  - [x] Fix any step in `README.md` whose command or expected result does not match observed reality, so the documented procedure is the one that actually works (NFR5). [Source: prd.mastra-project-setup.md#nfr5] — _No fixes needed; every documented command and expected result matched the real run._
- [x] **Task 4: Confirm doc-only boundary (IV1) and update `source-tree.md` planned markers** (AC: 1 — IV1)
  - [x] Run `git status --short` after authoring and confirm the only changes are `README.md`, `AGENTS.md`, this story's docs, and (optionally) `source-tree.md` — **no** change under `src/mastra/`, `package.json`, `package-lock.json`, or `tsconfig.json`. [Source: epic.5#definition-of-done; prd.mastra-project-setup.md#nfr3]
  - [x] Update `docs/architecture/concepts/source-tree.md` to drop the *(planned, Story 5.3)* qualifier on the `README.md`/`AGENTS.md` rows now that they exist (keeps source-tree truthful per NFR8/FR16 — the same anti-drift discipline Story 5.2 applied). [Source: docs/architecture/concepts/source-tree.md#L28-L37]

## Dev Notes

### ⚠️ Critical context (read first)

- **Neither `README.md` nor `AGENTS.md` exists yet.** Both were deferred to this story; `source-tree.md` already lists them as *(planned, Story 5.3)*. This story **creates** them — it is not editing existing onboarding docs. [Source: `ls -a` repo root (no README.md/AGENTS.md); docs/architecture/concepts/source-tree.md#L28-L29]
- **The procedure already exists in a runbook — do not reinvent or duplicate it.** `docs/runbooks/run-mastra-server.md` is the verified deep reference (build/boot, env setup, agent invocation, troubleshooting, port override, rollback). README should carry the **canonical short procedure** (the five FR17 steps + expected results) and **link** to the runbook for depth. Duplicating the runbook verbatim would re-create exactly the drift Epic 5 exists to pay down. [Source: docs/runbooks/run-mastra-server.md]
- **Doc-only (IV1/NFR3).** Do NOT touch `src/mastra/`, `package.json`, `package-lock.json`, `tsconfig.json`, or the instance composition. The runtime is the thing being *verified*, not changed. Running `npm install`/`build`/`dev` for AC2 is read-only against source (it writes only to the git-ignored `.mastra/` and `src/mastra/public/`). [Source: prd.mastra-project-setup.md#nfr3; docs/runbooks/run-mastra-server.md#generated-artifacts]

### The verification procedure (authoritative command list)

FR17 defines the procedure; the commands MUST match `package.json` scripts. [Source: prd.mastra-project-setup.md#fr17; package.json#scripts]

| Step | Command | Expected result |
| --- | --- | --- |
| 1. Install | `npm install` | Clean install, no errors (Node ≥ 22.13.0). `package-lock.json` is the source of truth (NFR5). |
| 2. Type-check | `npx tsc --noEmit` | Exit 0, no errors (NFR1). |
| 3. Build | `npm run build` (`mastra build`) | "Build successful…" — artifacts in `.mastra/output/`. |
| 4. Boot | `npm run dev` (`mastra dev`) | Studio on `http://localhost:4111`, API on `…/api`; example agent listed (NFR4). |
| 5. Invoke | Studio **Agents → Weather Agent**, or `curl POST /api/agents/weather-agent/generate` | Agent returns a response; trace visible (FR17/NFR7). |

[Source: docs/runbooks/run-mastra-server.md#build-and-boot, #verify-an-agent; package.json#scripts]

- **Node:** `engines.node` is `>=22.13.0`. [Source: package.json#engines]
- **Scripts:** `dev` → `mastra dev`, `build` → `mastra build`, `start` → `mastra start`; `test` is a stub (`echo … && exit 1` — no test runner). [Source: package.json#scripts]
- **Provider key:** the runtime boots without a key, but invoking an agent needs the provider key matching the agent's `model` string. Default `weatherAgent` uses `google/gemini-2.5-flash` → reads **`GOOGLE_API_KEY`** (not `GOOGLE_GENERATIVE_AI_API_KEY`). [Source: docs/runbooks/run-mastra-server.md#environment-setup, #troubleshooting]
- **Synthetic data:** `weatherTool` returns `temperatureC: 21, conditions: Clear` — the only outbound call is to the LLM provider. [Source: docs/runbooks/run-mastra-server.md#verify-an-agent]
- **Port override:** `MASTRA_DEV_PORT=4222 npm run dev` if 4111 is busy (NFR4). [Source: prd.mastra-project-setup.md#nfr4; docs/runbooks/run-mastra-server.md#port-override]

### README.md vs AGENTS.md split (AC1 "and/or")

AC1 accepts README **and/or** AGENTS. Chosen split (least duplication, both files are new):
- **`README.md`** — canonical home of the verification procedure (human onboarding entry point). Holds the five steps + expected results + provider-key caveat + runbook link.
- **`AGENTS.md`** — short agent/contributor orientation that **cross-links** the README procedure (single source of truth) and points at the always-load architecture concept docs. No duplicated step list.

This matches the `source-tree.md` planned descriptions: `README.md` (project entry) and `AGENTS.md` (*agent/contributor guidance*). [Source: docs/architecture/concepts/source-tree.md#L28-L29]

### Previous Story Insights (5.1 / 5.2)

- **Lockfile/disk are authoritative, not memory.** 5.1 reconciled versions to the committed `package-lock.json`; 5.2 reconciled `source-tree.md` to the on-disk tree. Same discipline here: the README procedure must be the one that *actually runs* on this checkout (AC2), and `source-tree.md`'s README/AGENTS markers must be flipped to truth once the files exist. [Source: story.5.1; story.5.2 Dev Notes — Critical Reconcile Truth]
- **Doc-only boundary held by `git status` check.** 5.2 used `git diff --name-only` to prove the runtime/owner-reviewed PRD were untouched; mirror that for IV1 here (only doc files change). [Source: story.5.2 Manual Testing Steps — IV1]
- **No test runner.** `npm test` is a stub; verification is by running the procedure + content cross-check, not unit tests. [Source: docs/architecture/concepts/tech-stack.md#tooling--ops; story.5.2 Testing]

### Git History Insights

- `docs/runbooks/run-mastra-server.md` was authored/verified by **Story 1.6** (the Studio smoke test, PR #13) and is the verified procedure this story surfaces into `README.md`. Reuse it; do not re-derive the steps. [Source: docs/runbooks/run-mastra-server.md#L5, #references]
- Stories 5.1 (`tech-stack.md`) and 5.2 (`source-tree.md`) reconciled the always-load concept docs to reality and established the "mark-as-planned → flip-to-real once it exists" pattern this story closes for `README.md`/`AGENTS.md`. [Source: `git log --oneline` — story.5.1/5.2 commits; source-tree.md#L28-L37]

### File Locations

- **Files created by this story:**
  - `README.md` (repo root) — canonical verification procedure (AC1).
  - `AGENTS.md` (repo root) — agent/contributor guidance cross-linking the README procedure (AC1).
- **File edited (optional, AC1/NFR8 hygiene):** `docs/architecture/concepts/source-tree.md` — drop the *(planned, Story 5.3)* qualifier on the README/AGENTS rows.
- **Files read but NOT edited:** `package.json`, `docs/runbooks/run-mastra-server.md`, `docs/architecture/concepts/{tech-stack,source-tree,coding-standards}.md`, `prd.mastra-project-setup.md`.
- Do **NOT** edit anything under `src/mastra/`, `package.json`, `package-lock.json`, or `tsconfig.json` (IV1/NFR3).

### Project Structure Notes

- `README.md`/`AGENTS.md` belong at the **repo root** (confirmed by `source-tree.md` top-level layout). No conflict with the project structure — they are the planned-but-missing entries the layout doc already reserves a slot for. [Source: docs/architecture/concepts/source-tree.md#top-level-layout]
- Doc edits must follow `docs/development/documentation-standards.md` conventions. [Source: epic.5 — Compatibility Requirements]

### Testing

- **No automated test suite applies.** `npm test` is a stub; `tech-stack.md` records no test runner is configured. Verification is by **executing the documented procedure** (AC2) and content cross-check, not unit/integration tests. [Source: docs/architecture/concepts/tech-stack.md#tooling--ops; story.5.2 Testing]
- **Verification standard:** AC1 — the five-step procedure appears in `README.md`/`AGENTS.md` with commands matching `package.json`; AC2 — running the procedure on a clean checkout yields a runnable runtime (boot + agent listed; agent invocation is key-gated); IV1 — `git status` shows doc-only changes. The Manual Testing Steps below are the verification of record.

### Manual Testing Steps

**Prerequisites:**
- Repo checked out; Node ≥ 22.13.0 (`node --version`).
- For the agent-invocation step: a populated `.env` with the provider key matching the `weatherAgent` model (`GOOGLE_API_KEY` for the default `google/gemini-2.5-flash`). Without it, verification stops at the boot/registration boundary.

**Verification Steps:**
- **AC1 (procedure documented):**
  ```bash
  test -f README.md && grep -qE 'npm install' README.md && grep -qE 'tsc --noEmit' README.md \
    && grep -qE 'mastra build|npm run build' README.md && grep -qE 'mastra dev|npm run dev' README.md \
    && echo "AC1 README: procedure present" || echo "AC1 README: MISSING STEP"
  test -f AGENTS.md && grep -qi 'README' AGENTS.md && echo "AC1 AGENTS: cross-links README" || echo "AC1 AGENTS: missing"
  ```
- **AC2 (fresh-clone runnable — run the procedure):**
  ```bash
  npm install                         # clean, no errors
  npx tsc --noEmit                    # exit 0
  npm run build                       # "Build successful", .mastra/output/ populated
  npm run dev &                       # Studio on http://localhost:4111
  sleep 8 && curl -s http://localhost:4111/api/agents | grep -q 'weather-agent' \
    && echo "AC2: agent registered + Studio up" || echo "AC2: boot/registration failed"
  # With a provider key set, also invoke (expect a synthetic 'Clear, 21°C' response):
  # curl -s -X POST http://localhost:4111/api/agents/weather-agent/generate \
  #   -H 'Content-Type: application/json' \
  #   -d '{"messages":[{"role":"user","content":"What is the weather in London?"}]}'
  kill $(lsof -ti:4111) 2>/dev/null
  ```
- **IV1 (doc-only):**
  ```bash
  git status --short | grep -vE 'README.md|AGENTS.md|source-tree.md|story.5.3' \
    && echo "VIOLATION — non-doc change present" || echo "OK — doc-only"
  # Explicitly confirm runtime untouched:
  git status --short -- src/mastra package.json package-lock.json tsconfig.json | grep . \
    && echo "VIOLATION — runtime touched" || echo "OK — runtime untouched"
  ```

**Edge Cases / Key Risks:**
- **Runbook duplication trap:** copying the entire runbook into README re-introduces drift. README carries the short canonical procedure + a link; the runbook stays the deep reference.
- **Provider-key over-claim:** do not assert a live agent response if no key was available — record the boot/registration boundary honestly and leave invocation as the documented manual step (NFR5 is about a runnable project from a clean install, not about shipping a provider key).
- **NVM shadowing:** an `nvm` shell function can print help text before command output; exit codes remain authoritative. Use `node_modules/.bin/...` direct paths if it interferes. [Source: docs/runbooks/run-mastra-server.md#build-and-boot]
- **Port 4111 busy:** use `MASTRA_DEV_PORT` or `kill $(lsof -ti:4111)`.

### Rollback Plan

- **What to revert:** delete `README.md` and `AGENTS.md`; revert the `source-tree.md` marker edit. [Source: epic.5 — Rollback]
- **Revert steps:** `git revert` the story's commit, or `git checkout -- docs/architecture/concepts/source-tree.md && rm README.md AGENTS.md` before commit. No migrations, no build artifacts to unwind (`.mastra/` and `src/mastra/public/` are git-ignored and regenerable).
- **Impact of rollback:** the repo loses its onboarding/verification entry point; `source-tree.md` returns README/AGENTS to *(planned)*. Zero runtime impact.
- **Rollback complexity:** **Simple** (remove two new docs + one marker edit).

### Technical Constraints

- Node ≥ 22.13.0; strict ESM/ES2022/bundler TypeScript; `package.json#type: module`. [Source: package.json#engines, #type; prd.mastra-project-setup.md#nfr1-nfr2]
- `package-lock.json` is the committed source of truth for the install (NFR5). [Source: prd.mastra-project-setup.md#nfr5]
- Branches/commits/PR follow Gitflow v3.0 + Conventional Commits (CR4/NFR9). [Source: epic.5 — Compatibility Requirements]
- No secret in committed files — `.env` is git-ignored; README must reference `.env.example`, never a real key (NFR6). [Source: prd.mastra-project-setup.md#nfr6]

## QA Handoff

**Completed**: 2026-06-03
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.5.3.verification-procedure
**PR**: [to be added at Step 4]

### Summary of Changes

Created the two planned-but-missing root onboarding docs and reconciled the layout doc to reality — all doc-only:

- **`README.md`** (new, repo root): canonical FR17 verification procedure. One-paragraph project description, a Prerequisites section (Node ≥ 22.13.0, `.env` provider key + the `GOOGLE_API_KEY` gotcha), the five-step procedure as a command/expected-result table (`npm install` → `npx tsc --noEmit` → `npm run build` → `npm run dev` → invoke agent), a headless `curl` alternative with the expected response shape, the boot-vs-invoke / synthetic-data / port-override caveats, and a "Learn more" section linking the runbook, AGENTS.md, and the architecture concepts. Commands match `package.json` scripts verbatim; depth is **linked** to `docs/runbooks/run-mastra-server.md`, not duplicated (DRY).
- **`AGENTS.md`** (new, repo root): short contributor/agent orientation. Describes the repo (Mastra runtime + docs-driven workflow), points at the three always-load architecture concepts, **cross-links** the README procedure as the single source of truth (no duplicated step list), and lists conventions (ESM, additive registration, Gitflow + Conventional Commits, never commit `.env`).
- **`docs/architecture/concepts/source-tree.md`** (modified): dropped the *(planned, Story 5.3)* qualifier on the `README.md` / `AGENTS.md` rows and updated the trailing note (only `workflows/` remains planned) — same anti-drift discipline as Stories 5.1/5.2.

**Decision**: the AC1 "README and/or AGENTS" split was resolved as README = canonical procedure, AGENTS = cross-link (least duplication; both files are new).

### Testing Instructions for QA

- **AC1 (procedure documented):**
  ```bash
  test -f README.md && grep -qE 'npm install' README.md && grep -qE 'tsc --noEmit' README.md \
    && grep -qE 'npm run build' README.md && grep -qE 'npm run dev' README.md && echo "AC1 README OK"
  test -f AGENTS.md && grep -qi 'README' AGENTS.md && echo "AC1 AGENTS cross-links README"
  ```
- **AC2 (fresh-clone runnable):** run `npm install` → `npx tsc --noEmit` → `npm run build` → `npm run dev`, then `curl -s http://localhost:4111/api/agents | grep weather-agent`. With a `GOOGLE_API_KEY` set, POST to `/api/agents/weather-agent/generate` and expect the synthetic `Clear, 21°C` response.
- **IV1 (doc-only):** `git status --short -- src/mastra package.json package-lock.json tsconfig.json` returns nothing.

### Areas Requiring Special Attention

- **Runbook duplication trap:** confirm README links to the runbook rather than copying it (the runbook stays the deep reference).
- **No over-claim risk here:** a real provider key was available, so the live invocation was genuinely executed and the response captured — not asserted. QA can reproduce key-free up to the registration boundary.
- **NVM shadowing:** `node --version` prints nvm help preamble in some shells; exit codes remain authoritative (documented in README/runbook). Used `node_modules/.bin/...` direct paths during validation.

### Known Limitations

- No automated test suite applies (`npm test` is a stub). Verification is by running the procedure + content/`git status` checks, as designed.
- `README.md` documents `npx tsc --noEmit` as a direct command (there is no `typecheck` npm script) — intentional and matches the runbook.

### Real-run validation results (AC2 / NFR5) — captured 2026-06-03 on this checkout (Node v24.13.1 ≥ 22.13.0)

| Step | Command | Observed result |
| --- | --- | --- |
| 1. Install | `npm install` | Clean; 2 low-sev advisories only, no errors. `package-lock.json` unchanged. |
| 2. Type-check | `npx tsc --noEmit` | Exit 0, no output. |
| 3. Build | `npm run build` (`mastra build`) | "Build successful…", artifacts in `.mastra/output/`. |
| 4. Boot | `npm run dev` (`mastra dev`) | Studio up on `http://localhost:4111`; `/api/agents` lists `weather-agent` with `weatherTool` wired. |
| 5. Invoke | `POST /api/agents/weather-agent/generate` | Live response: `"The weather in London is Clear with a temperature of 21 degrees Celsius."` (matches synthetic `21°C/Clear`). |

Every documented command and expected result matched reality — no README fixes were required.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing — N/A (no test runner; verified by running the procedure)
- [x] Integration tests passing (if applicable) — N/A
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in (doc-only change)
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-03
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.5.3.qa.1.verification-procedure.md](./story.5.3.qa.1.verification-procedure.md)
- **Gate File**: [story.5.3.gate.1.verification-procedure.yml](./story.5.3.gate.1.verification-procedure.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 2/2 (AC1, AC2) + IV1 verified
- **Tests Executed**: procedure run end-to-end (no automated suite — `npm test` is a stub)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified. README/AGENTS document the five-step FR17 procedure (commands match `package.json`); the procedure was validated against a real run incl. a live agent invocation (AC2/NFR5); doc-only boundary held (IV1/NFR3); no secrets committed (NFR6).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date       | Version | Description                           | Author   |
| ---------- | ------- | ------------------------------------- | -------- |
| 2026-06-03 | 1.0     | Initial draft created by Scrum Master | SM Agent |
| 2026-06-03 | 1.1     | Created GitHub issue #37; linked as sub-issue of epic #28 (board: P2, 4h) | SM Agent |
| 2026-06-03 | 1.2     | Review passed (9.5/10, 0 critical/important) — applied 2 optional tweaks; status → Ready for Development | Review-Story |
| 2026-06-03 | 1.3     | Implemented: created `README.md` + `AGENTS.md`; flipped `source-tree.md` planned markers; validated procedure end-to-end (incl. live agent invocation); IV1 doc-only confirmed. Status → Ready for Review | Dev Agent |
| 2026-06-03 | 1.4     | QA PASS (100/100, gate.1); DoD verified (dod.1) — status → Accepted | QA + Finalise |
