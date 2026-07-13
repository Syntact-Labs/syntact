---
id: task.29
title: "Curated syntact baseline skills layered under target-repo workspace skills"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-21
updated: 2026-06-21
completed_date: 2026-06-21
estimated_effort_hours: 10
github_issue: 235
pr_number: 237
---

# Task 29 — Curated Syntact Baseline Skills (Layered Under Target-Repo Skills)

> **Review**: ✅ All review recommendations from `task.29.review.1.workspace-skill-baseline.md` implemented 2026-06-21 — readiness 9/10, READY TO IMPLEMENT.

## Overview

Layer a small, syntact-shipped **baseline** skill set beneath the target-repo `.agents/skills/`
introduced in Task 28, so the develop/qa-fix agents always have a default set of develop-relevant
skills even when a target repo ships none — while a repo's own skills always **win** on name collision.
Because the per-run filesystem is `LocalFilesystem({ contained: true })` rooted at the clone, the
baseline cannot be a path inside the workspace (would escape `contained`, and `git add -A` in
commit-push would sweep it into the target repo's PR). The baseline is therefore a **separate
host-side, module-singleton skill provider** merged with the repo provider in the hand-rolled tool
layer, with repo-wins precedence.

**Key Deliverables:**
- `src/mastra/skills/` — a curated set of develop-relevant `SKILL.md` folders + `README.md` (NOT the 111-skill `.agents/skills/`)
- `src/mastra/pipeline/tools/skill-baseline.ts` — a lazily-init'd, host-rooted baseline `SkillProvider` singleton (absolute path via `import.meta.url`)
- `skill-ops.ts` precedence — repo provider before baseline; dedupe-by-name keeps repo
- `skill-tools.ts` — `resolveRunSkills` returns `[repoProvider, baselineProvider]`
- Tests: precedence/fallback specs + harness assertions
- Docs: baseline note in `dogfood-test-repo.md` / ADR 0002 row

**Expected Outcome:** With no repo skills, agents see the baseline. With repo skills, repo skills are
listed and win any name clash; baseline-only skills still appear. The baseline never lands in the
target repo's working tree or PR.

---

## Motivation

### Current Problems

1. **Dormant until adoption (post-Task 28).** Today's dogfood/target repos ship no `.agents/skills/`, so Task 28's capability surfaces nothing until repos opt in. A baseline makes the feature useful from day one.
2. **No shared develop defaults.** Common develop/qa conventions (e.g. "how to record progress", "how to run tests in this pipeline") have no home that travels with every run regardless of target repo.
3. **Baseline can't live in the clone.** A naive "just add another path" breaks `contained` and risks polluting the target repo's PR — it needs a host-side source merged in code.

### Benefits of Solution

- **Always-on defaults** with **repo override** — the documented "local > managed" precedence, implemented explicitly.
- **Zero PR pollution** — baseline reads from the host, never from `workingDir`; commit-push's `git add -A` can't see it.
- **Provider-independent** — skill *reads* don't need the sandbox, so the baseline works identically under `local` and `remote-stub`.

---

## Technical Background

### Builds on Task 28
- Task 28 delivers: `skills: ['.agents/skills']` on the per-run workspace; `skill-ops.ts` provider
  contract + ordered-provider helpers; `skill-tools.ts` resolving `requestContext.get('workspace').skills`;
  tools registered on both agents.

### Target Architecture (this task)
- **Baseline provider**: a filesystem-only Mastra `Workspace` (or `LocalSkillSource`) rooted at the
  absolute host path of `src/mastra/skills/`, constructed once at module load and `init()`-ed lazily.
  Wrapped into the Task 28 `SkillProvider` contract.
- **Precedence**: `resolveRunSkills(requestContext)` returns `[repoProvider, baselineProvider]`
  (repo first). `skill-ops.ts` `listSkills` dedupes by name keeping the first (repo) — so repo skills
  override baseline skills of the same name; `getSkill`/`readSkillFile` consult repo first, then baseline.
- **Path resolution**: baseline path is absolute, derived from `new URL('../../skills', import.meta.url)`
  — never cwd-relative (`mastra dev` runs with cwd `src/mastra/public/`).
- Mastra version: `@mastra/core@^1.43.0`.

### Why a separate provider, not a second `skills:` path
`LocalFilesystem({ contained: true })` blocks paths outside `workingDir`, and a host path placed inside
the clone would be committed by the develop agent. A host-rooted provider sidesteps both, and since we
already hand-roll the tools, merging two providers is trivial and explicit.

---

## Scope

### In Scope
- ✅ Curated `src/mastra/skills/` baseline content + README (start minimal: 1–2 real skills).
- ✅ Host-rooted baseline `SkillProvider` singleton with absolute, cwd-independent path.
- ✅ Repo-wins precedence in `skill-ops.ts`; `skill-tools.ts` wiring of the two-provider list.
- ✅ Precedence/fallback specs + harness coverage.
- ✅ Packaging note so the baseline ships with `mastra build`.

### Out of Scope
- ❌ Task 28's repo-skill discovery and base tool seam (prerequisite).
- ❌ External/published skills via `VersionedSkillSource` / blob store.
- ❌ BM25 / vector search.
- ❌ Re-using the 111-skill `.agents/skills/` of this repo as the baseline (orchestration noise — explicitly excluded).

---

## Breaking Changes

**None — additive over Task 28.** `resolveRunSkills` goes from one provider to two; existing repo-skill
behavior is preserved (repo still wins). Repos with skills see their skills plus any non-colliding
baseline skills. No state or signature change.

---

## Implementation Plan

> Detailed implementation guide: [task.29.plan.workspace-skill-baseline.md](task.29.plan.workspace-skill-baseline.md)

### Phase 0 — Build/packaging spike (Risk: Medium) — **do first, de-risks the task**
- Files: none (investigation); record findings in the plan + Risk Assessment.
- [x] Run `mastra build` and inspect `.mastra/output/`: confirm whether a non-TS data dir under
      `src/mastra/skills/` is copied into the bundle, and **where** (the output is flattened `.mjs`
      bundles, so an `import.meta.url`-relative dir will NOT resolve at the same offset by default).
- [x] Decide the runtime path-resolution strategy that works in **both** `mastra dev` (cwd
      `src/mastra/public/`, source layout) **and** the built bundle. Options to evaluate: (a) a build
      copy step that preserves the `../../skills` offset; (b) resolve from a known runtime anchor
      (repo root / output root) instead of `import.meta.url`; (c) accept ship-empty + documented
      fallback. Lock the choice before writing Phase 2 so the provider is built against a real path.
- [x] Outcome feeds Phase 2 (path constant) and Phase 5 (packaging step + post-build assertion).

### Phase 1 — Curated baseline content (Risk: Low)
- Files: `src/mastra/skills/repo-conventions/SKILL.md`, `src/mastra/skills/README.md`
- [x] Author the concrete starter skill **`repo-conventions`** (valid `SKILL.md` frontmatter per
      agentskills.io): instruct the agent to check `.agents/skills/` for repo-specific skills first
      (they override this baseline), then follow the target repo's discoverable build/test/lint
      conventions before editing. Keep it to this one skill for the initial ship; a second skill is
      a follow-up, not a requirement.
- [x] README: purpose, that repo `.agents/skills/` overrides, how to add a baseline skill.

### Phase 2 — Baseline provider singleton (Risk: Medium)
- Files: `src/mastra/pipeline/tools/skill-baseline.ts`, `src/mastra/pipeline/tools/skill-tools.ts`
- [x] Build a filesystem-only skills source rooted at the path resolved in Phase 0 (absolute, cwd- and
      bundle-independent), wrapping the Mastra `Workspace({ filesystem: LocalFilesystem, skills: ['.'] })`.
- [x] Lazy `init()`; wrap into the `SkillProvider` contract; tolerate absent/empty dir.
- [x] **Parameterize the source label.** `adaptWorkspaceSkills` in `skill-tools.ts` is currently private
      and hard-codes `source: 'repo'` (line ~50). Export it and add a `source` argument
      (`adaptWorkspaceSkills(skills, source: 'repo' | 'baseline')`) so the baseline provider labels its
      skills `'baseline'` — the `skill-ops.ts` `SkillSummary.source` doc and the `skillSummarySchema`
      description both already anticipate `'baseline'`. Repo call site keeps `'repo'`.

### Phase 3 — Precedence + tool wiring (Risk: Low)
- Files: `pipeline/tools/skill-ops.ts`, `pipeline/tools/skill-tools.ts`
- [x] Confirm/extend dedupe-by-name keeps the first (repo) provider. (`listSkills`/`getSkill`/
      `readSkillFile` in `skill-ops.ts` already implement first-wins + ownership — verify, add specs.)
- [x] `resolveRunSkills` returns `[repoProvider, baselineProvider]` (baseline-only when repo skills absent),
      with the baseline provider obtained from `getBaselineSkillProvider()` and adapted with `source: 'baseline'`.

### Phase 4 — Tests (Risk: Low)
- Files: `pipeline/tools/skill-ops.spec.ts` (extend), `pipeline/tools/skill-tools.harness.ts` (extend)
- [x] Specs: repo wins on name clash; baseline-only fallback; merged list dedup.
- [x] Harness: empty repo `.agents/skills/` ⇒ baseline skills resolve; colliding name ⇒ repo content returned.

### Phase 5 — Packaging + docs (Risk: Medium)
- Files: build config / `package.json` as needed; `docs/development/dogfood-test-repo.md`; `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`
- [x] Ensure `src/mastra/skills/` is present in the `mastra build` output (it is read from disk at runtime).
- [x] Document the baseline + precedence; add an ADR 0002 row for the workspace-skills disposition.

---

## Files Summary

### New Files
1. ✅ `src/mastra/skills/README.md` — baseline purpose + override semantics
2. ✅ `src/mastra/skills/repo-conventions/SKILL.md` — curated starter baseline skill
3. ✅ `src/mastra/pipeline/tools/skill-baseline.ts` — host-rooted baseline provider singleton

### Modified Files
4. ✅ `src/mastra/pipeline/tools/skill-ops.ts` — confirm repo-wins dedupe (extend tests)
5. ✅ `src/mastra/pipeline/tools/skill-tools.ts` — export + parameterize `adaptWorkspaceSkills(skills, source)`; `resolveRunSkills` → `[repo, baseline]`
6. ✅ `src/mastra/pipeline/tools/skill-ops.spec.ts` — precedence/fallback specs
7. ✅ `src/mastra/pipeline/tools/skill-tools.harness.ts` — fallback/collision assertions
8. ✅ `docs/development/dogfood-test-repo.md` — baseline note
9. ✅ `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — disposition row
10. ✅ build config / `package.json` — only if needed to ship `src/mastra/skills/`

---

## Testing Strategy

### Unit Tests (`skill-ops.spec.ts`)
- Two providers: name collision → repo content; baseline-only name → baseline content; merged list de-duped; ordering stable. `npm test`; logic stays `@mastra/core`-free.

### Runtime Harness (`skill-tools.harness.ts`)
- Empty repo `.agents/skills/` ⇒ baseline skills listed/loadable. Repo skill named same as a baseline skill ⇒ `skillTool.get` returns the repo version. Run under both sandbox providers.

### Build/Packaging Check
- After `mastra build`, confirm `src/mastra/skills/` content is resolvable from the built output (or copied by the build step). For `mastra dev`, confirm the absolute `import.meta.url`-derived path resolves despite cwd `src/mastra/public/`.

### Full Suite Regression
- `npm run typecheck && npm run lint && npm test`.

---

## Success Criteria

### Functional
- [x] With no repo skills, baseline skills are discoverable/loadable by both agents.
- [x] With a repo skill of the same name as a baseline skill, the repo skill is returned (repo wins).
- [x] Baseline-only skills still appear alongside repo skills.
- [x] Baseline skills are labelled `source: 'baseline'` (repo skills remain `'repo'`) in `list` output.
- [x] Baseline never appears in the target repo's working tree / PR.

### Performance
- [x] Baseline provider initialised once (singleton), not per run; lazy first-use init.
- [x] No sandbox/network cost for baseline reads (host filesystem).

### Code Quality
- [x] `skill-ops.ts` remains `@mastra/core`-free and type-strip-safe; precedence covered by specs.
- [x] `npm run typecheck`, `npm run lint`, `npm test` pass.

### Migration
- [x] `dogfood-test-repo.md` + ADR 0002 updated; build ships the baseline dir.

---

## Risk Assessment

### MEDIUM RISK
1. **Baseline not shipped by `mastra build`** — *Risk*: the `.mastra/output/` bundle is flattened `.mjs`
   files, so a markdown data dir resolved via `import.meta.url` will not be present at the same relative
   offset — baseline is empty in deployed runs. *Likelihood is high, not contingent* — treat as near-certain
   until the **Phase 0 spike** proves otherwise. *Mitigation*: Phase 0 determines the actual build behaviour
   and locks the resolution strategy (copy step + post-build assertion, or a runtime anchor other than
   `import.meta.url`) before the provider is written; `mastra dev` reads from source regardless.
   *Probability*: Medium *Impact*: Medium. *Rollback*: ship baseline empty (repo skills still work).
2. **Path resolution under `mastra dev`** — *Risk*: cwd `src/mastra/public/` breaks a relative baseline path. *Mitigation*: absolute path via `import.meta.url`; harness asserts under dev cwd. *Probability*: Low *Impact*: Medium.

### LOW RISK
3. **Precedence inversion** — *Risk*: baseline silently overrides a repo skill. *Mitigation*: repo-first ordering + dedupe-keeps-first spec. *Probability*: Low *Impact*: Medium.
4. **Baseline noise** — *Risk*: dumping too many baseline skills overwhelms the agent. *Mitigation*: curate to a minimal develop-relevant set; explicitly exclude `.agents/skills/` orchestration skills. *Probability*: Low *Impact*: Low.

---

## Rollback Plan

### Immediate Rollback (< 10 minutes)
- **Triggers**: baseline skills break discovery or pollute a target PR.
- **Steps**: make `resolveRunSkills` return only `[repoProvider]` (one-line revert) — reverts to Task 28 behavior; baseline files become inert.
- **Validation**: `npm test` green; a run with no repo skills produces empty discovery, no error.

### Partial Rollback
- Keep the provider but point it at an empty dir, or gate it behind an env flag (e.g. `SYNTACT_SKILL_BASELINE=0`).

### Forward Fix
- Packaging gaps fixed forward in the build config; precedence bugs fixed in `skill-ops.ts` with an added spec.

---

## Progress Tracking

### Phase 0: build/packaging spike
- [x] `mastra build` inspected; resolution strategy locked
### Phase 1: baseline content
- [x] curated `SKILL.md` + README
### Phase 2: baseline provider
- [x] host-rooted singleton, absolute path, lazy init
### Phase 3: precedence + wiring
- [x] repo-wins dedupe; two-provider `resolveRunSkills`
### Phase 4: tests
- [x] precedence/fallback specs + harness
### Phase 5: packaging + docs
- [x] build ships baseline; dogfood + ADR docs

### Quality Gates
- [x] typecheck / lint / test / harness / post-build check pass

---

## References
- GitHub Issue: [#235](https://github.com/Gamaroff/syntact/issues/235)
- Plan: [task.29.plan.workspace-skill-baseline.md](task.29.plan.workspace-skill-baseline.md)
- Prerequisite: `task.28.workspace-skill-discovery` ([#233](https://github.com/Gamaroff/syntact/issues/233))
- Mirrors: `file-edit-tools.ts` / `file-edit-ops.ts` (hand-rolled, requestContext-resolved seam)
- `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`

## Implementation Notes

**Implemented:** 2026-06-21 — all phases complete; status `Ready for Review`.

### What was built
- **Phase 0 (build spike) — resolved.** `mastra build` emits flattened `.mjs` bundles under
  `.mastra/output/` with **no** source data tree, and the bundler config exposes no copy hook. The
  baseline code bundles into `.mastra/output/mastra.mjs` (output root). **Locked strategy:** (a) the
  provider resolves `BASELINE_DIR` via an ordered candidate list — env override → `../../skills` (source
  layout: `mastra dev`, harness, strip-types) → `./skills` / `../skills` (built-bundle offsets); (b) a
  `postbuild` copy step ships `src/mastra/skills/` → `.mastra/output/skills/`; (c) an absent dir degrades
  to the empty provider (ship-empty fallback). Verified end-to-end: from the built output root, `./skills`
  resolves to `.mastra/output/skills` and `repo-conventions/SKILL.md` is present.
- **Phase 1.** `src/mastra/skills/repo-conventions/SKILL.md` (starter baseline skill) + `README.md`.
- **Phase 2.** `src/mastra/pipeline/tools/skill-baseline.ts` — lazy module-singleton baseline
  `SkillProvider` (filesystem-only `Workspace({ filesystem: LocalFilesystem, skills: ['.'] })`, host-rooted,
  cwd/bundle-independent, tolerant of an absent dir). Exported + parameterized `adaptWorkspaceSkills(skills,
  source)` in `skill-tools.ts` so baseline skills are labelled `'baseline'`.
- **Phase 3.** `resolveRunSkills` now returns `[repo, baseline]` (repo first → repo wins); `skill-ops.ts`
  first-wins dedupe/ownership confirmed (unchanged — Task 28 already implemented it).
- **Phase 4.** Extended `skill-ops.spec.ts` (baseline-source labels, baseline-only fallback) and
  `skill-tools.harness.ts` (IV7 baseline fallback, IV8 collision repo-wins, absent-dir tolerance) — run
  under `local` + `remote-stub`.
- **Phase 5.** `scripts/copy-baseline-skills.ts` + `postbuild`/`copy-baseline-skills` npm scripts;
  `dogfood-test-repo.md` + ADR 0002 row updated.

### Operator override / rollback
`SYNTACT_SKILL_BASELINE_DIR` — set to a custom dir to override the baseline, or to a missing/empty path to
disable it (reverts to Task 28 repo-only behaviour) without a code change.

### Quality gates (all green)
`npm run typecheck` ✅ · `npm run lint` ✅ · `npm test` ✅ · `npm run harness` ✅ (IV1–IV8 + absent-dir) ·
`mastra build` + `postbuild` copy + post-build resolution assertion ✅.

### Files
New: `src/mastra/skills/README.md`, `src/mastra/skills/repo-conventions/SKILL.md`,
`src/mastra/pipeline/tools/skill-baseline.ts`, `scripts/copy-baseline-skills.ts`.
Modified: `src/mastra/pipeline/tools/skill-tools.ts`, `skill-ops.spec.ts`, `skill-tools.harness.ts`,
`package.json`, `docs/development/dogfood-test-repo.md`,
`docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`.
Unchanged (verified): `skill-ops.ts` (already `@mastra/core`-free, first-wins dedupe — no edit needed).

### Change Log
- 2026-06-21 — Implemented Phases 0–5; baseline provider layered under repo provider with repo-wins
  precedence; packaging + post-build resolution verified; status → Ready for Review.

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-21
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.29.qa.1.workspace-skill-baseline.md](./task.29.qa.1.workspace-skill-baseline.md)
- **Gate File**: [task.29.gate.1.workspace-skill-baseline.yml](./task.29.gate.1.workspace-skill-baseline.yml)

### Test Coverage Summary
- **Tests Executed**: full unit suite (805 assertions) + runtime harness (IV1–IV8 + absent-dir) + build/post-build resolution assertion
- **Phases Verified**: 6/6
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. All 14 success criteria traced to passing specs/harness; additive change, no breaking changes. Deployment APPROVED.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.29.qa.1.workspace-skill-baseline.md` · **Gate File**: `task.29.gate.1.workspace-skill-baseline.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified (parallel DoD checks):

✅ **Success Criteria:** 14/14 traced to implementing code + tests (0 gaps)
✅ **Tests:** full unit suite + harness (IV1–IV8 + absent-dir) + build/post-build resolution assertion
✅ **PR:** #237 (base develop); CI green after task-registry drift remediation
✅ **Documentation:** README, dogfood-test-repo.md, ADR 0002 row, Implementation Notes
✅ **Security:** PASS — no secrets, no path-traversal, host-resident/never-in-PR, no untrusted exec
✅ **Compliance:** PASS — coding standards (ESM, named exports, kebab-case, strip-safe ops); GDPR/PCI/WCAG N/A
✅ **NFRs:** Performance, Reliability, Maintainability all PASS

**Detailed Verification Log:** See `task.29.dod.1.workspace-skill-baseline.md`.

**Task marked as ACCEPTED on:** 2026-06-21

---

## QA Artifacts
- QA report: `task.29.qa.1.workspace-skill-baseline.md`
- Quality gate: `task.29.gate.1.workspace-skill-baseline.yml`
- DoD verification: `task.29.dod.1.workspace-skill-baseline.md`
- Bug reports: none (no issues found)
