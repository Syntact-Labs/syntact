---
id: task.10
title: "Registry status automation — sync epic & task registries from frontmatter (durable F4 fix)"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-13
updated: 2026-06-18
completed_date: 2026-06-18
assignee: unassigned
estimated_effort_hours: 7
risk_level: low
epic: null
github_issue: 161
pr_number: 200
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.10, Phase 4)"
---

# Task 10: Registry status automation

**GitHub Issue**: [#161](https://github.com/Gamaroff/syntact/issues/161)

**Review**: ✅ All critical + important review recommendations from `task.10.review.1.registry-sync-automation.md` implemented 2026-06-18. Re-validated by `task.10.review.2.registry-sync-automation.md` (10/10 current-state claims verified, READY TO IMPLEMENT) — promoted to Ready for Development 2026-06-18.

> Detailed implementation guide: [task.10.plan.registry-sync-automation.md](task.10.plan.registry-sync-automation.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — finding **F4** (Medium), Phase 4. This is the *durable* fix for F4; **task.4** fixes the data once by hand, this keeps it fixed.

## 1. Overview

**One-sentence description:** Add a `sync-registry` script that regenerates the Status column of both `docs/development/epic-registry.md` and `docs/tasks/task-registry.md` from each work item's own frontmatter, plus a `--check` mode wired into CI that fails when a registry has drifted out of sync — and, in `--check` mode only, also drift-checks the hand-maintained status columns of `docs/development/pipeline-review-remediation-plan.md`.

**Scope:** Tooling + one CI step. A single repo-maintenance script (`scripts/sync-registry.ts`, run via the repo's existing `node --experimental-strip-types` runner — no new dependency), a co-located pure-helper spec, and a drift-check step added to the per-PR `ci.yml` introduced by **task.6**. No pipeline behaviour, no agent logic, no state schema, no runtime source touched.

> **Scope addendum (2026-06-15): remediation-plan drift-check (check-only).** The remediation plan claims to be a living tracker ("always re-verify against live frontmatter") but its status columns are hand-edited and rot the moment a PR merges — observed twice on 2026-06-15 (story.14.3.1, then 14.4/14.5 showed Draft/Blocked while their frontmatter was `accepted`). This task originally **excluded** that file (§4, "free-form, not a registry"). It is now **in scope for `--check` only**: the plan is *not* rewritten (its rows relocate between tables on completion, items are dual-listed, and issue glyphs come from GitHub — all hostile to safe auto-writing). Instead the check resolves each keyed row (`task.N`, `story.N.M`, `epic.N`, `prd.A`/`prd.B`) to its frontmatter status, maps **both** sides to a coarse **bucket** (`done` / `in-progress` / `planned` / `blocked`), and fails CI naming any row whose bucket disagrees with reality. Bucket (not exact-string) comparison absorbs the display-vocab gap (the plan shows `✅ Done`/`✅ Approved`/`📋 Draft`; frontmatter says `accepted`/`Approved`/`Draft`). The fix stays a human edit — but a CI-prompted one, not a blind spot.

**Key deliverables:**
1. `scripts/registry-sync.ts` — pure, type-strip-safe helpers: parse frontmatter `status:`, normalize per-registry, reconcile a markdown table's Status column, diff against the on-disk table.
2. `scripts/sync-registry.ts` — thin CLI: `--write` (default, regenerate + save the two registries) and `--check` (CI gate, exit non-zero on drift, write nothing) — `--check` covers the two registries **and** the remediation plan.
3. `scripts/registry-sync.spec.ts` — co-located unit tests for the pure helpers (discoverable by `npm test`).
4. `package.json` — `"sync-registry"` script; test glob extended to include `scripts/**/*.spec.ts`.
5. A drift-check step in `.github/workflows/ci.yml` (from task.6): `npm run sync-registry -- --check`.

**Expected outcome:** After task.4 reconciles the data once, no registry Status cell can silently re-drift: any PR that updates an epic/task `status:` without regenerating its registry is caught by CI, and `npm run sync-registry` is the one-command fix. The same `--check` run flags any remediation-plan row whose status bucket no longer matches its source-of-truth frontmatter. The registries and the plan stay trustworthy project indexes without silent rot.

## 2. Motivation

**Current problems:**
1. **F4 is a recurring defect, not a one-off.** `epic-registry.md` went badly stale (epics 1–5, 9–13 complete in their files but `📋 Planned` in the registry) — flagged in `epic.13.review.2` and left unfixed for multiple cycles. **task.4** corrects the data, but nothing prevents the *next* status change from re-introducing the same drift. Hand-maintained index columns rot by default.
2. **The same risk applies to the task registry.** `docs/tasks/task-registry.md`'s Status column is also hand-maintained against task-doc frontmatter (e.g. task.2's frontmatter is `status: accepted`, registry cell `✅ Completed`). Every `/finalise` that flips a task to accepted must remember to also edit the registry row — an easy, invisible miss.
3. **No machine check exists.** There is no script and no CI that compares a registry's Status column against the source-of-truth frontmatter, so drift is only ever found by a human re-reading every file (which is exactly how F4 was found, late).

**Benefits of the solution:**
1. **Durable F4 fix** — the registry can be regenerated from frontmatter on demand and the drift gate makes a stale registry a red CI check, not a latent surprise.
2. **One vocabulary, one command** — contributors run `npm run sync-registry` instead of hand-editing two index tables; the script owns the per-registry status mapping.
3. **Covers both indexes** — epic *and* task registries are kept honest by the same tool (user-confirmed scope), closing the whole drift class rather than just F4's instance.
4. **Cheap to run, hard to bypass** — the `--check` step adds negligible CI time (pure file reads) and blocks the exact PR that would have introduced drift.
5. **Frontmatter stays the single source of truth** — the registries become derived views, consistent with the docs-first model the remediation plan already adopts.

## 3. Technical Background

### Current state (verified 2026-06-13)

| Aspect | Finding | Evidence |
| --- | --- | --- |
| Epic registry | `docs/development/epic-registry.md` — 15-row markdown table; columns `Epic \| Title \| Domain \| Status \| Location` | `epic-registry.md` table (epics 1–15) |
| Epic frontmatter | Each epic main file (`{Location}/epic.{N}.{slug}.md`) carries `status: "<value>"` | `epic.7.*.md:4` → `status: "🔄 In Progress"` |
| Epic vocabulary | **Nearly** the same tokens — registry uses `✅ Complete` / `🔄 In Progress` / `📋 Planned`, but frontmatter also carries `✅ Done` (epic.7, epic.8). The epic side is therefore a **small canonicalization map** (`✅ Done`→`✅ Complete`), **not** a pure passthrough. | `grep "^status:" …/epic.*.md` (2026-06-18) → `11 ✅ Complete, 2 ✅ Done, 2 🔄 In Progress`. The epic-registry header documents the `Done`/`Complete` divergence as a known cleanup. |
| Task registry | `docs/tasks/task-registry.md` — markdown table; columns `ID \| Title \| Category \| Priority \| Status \| Created \| Issue` | `task-registry.md:11–21` |
| Task frontmatter | Each task main file (`task.{N}.{slug}/task.{N}.{slug}.md`) carries `status:` — but in **lifecycle** vocabulary, **not** the registry's | `task.2.*.md` → `status: accepted`; `task.4.*.md` → `status: 📋 Planned` |
| Task vocabulary **mismatch** | Registry uses `✅ Completed` / `📋 Planned` / `✅ Accepted` (drifted — task.12); frontmatter uses `accepted` / `"accepted"` / `📋 Planned` / `✅ Accepted` / `✅ Complete` (inconsistent quoting/case/glyph) | `grep "^status:" docs/tasks/.../task.*.md` (2026-06-18) → `4 📋 Planned, 6 accepted, 1 "accepted", 1 ✅ Accepted, 1 ✅ Complete`. The normalizer must glyph-strip and map all "done-ish" inputs → `✅ Completed`. |
| Tooling | **No** `scripts/` directory (still true). `package.json` scripts now = `test, typecheck, lint, lint:fix, format, format:check, harness, eval, eval-report, dev, build, start` (task.6 added typecheck/lint/format; task.9 added eval/eval-report) | `package.json` (2026-06-18) |
| Test runner | `node --experimental-strip-types --test "src/**/*.spec.ts"` — globs `src/` only (glob extension still required) | `package.json` |
| CI | **Exists** — `.github/workflows/ci.yml` (task.6 landed, commit `81f5c6e`) runs typecheck + lint + test on every PR. This task adds one `--check` step to it. | `.github/workflows/ci.yml` |

> **Corrections vs the remediation plan:**
> 1. Plan scopes task.10 to "the registry" (singular, epic). **Expanded to both registries** (epic + task) — user-confirmed — because `task-registry.md` carries the identical drift risk.
> 2. The plan implies a uniform regeneration. In fact the two registries are **asymmetric**: the **epic** side is *nearly* a passthrough but still needs a **small canonicalization map** (`✅ Done`→`✅ Complete` — epic.7/epic.8 carry `✅ Done` in frontmatter); the **task** side needs a fuller **lifecycle→registry-label normalization map** (`accepted`/`✅ Accepted`/`✅ Complete`→`✅ Completed`, etc.), glyph-stripped and tolerant of the existing quote/case inconsistency. This asymmetry (and the fact that *both* sides map, not just the task side) is the core implementation subtlety.
> 3. The plan offers "run in CI (fail on drift) **and/or** invoke from the finalise stage". **Finalise-stage auto-sync is deferred** (user-confirmed) — the CI drift gate is the durable mechanism; wiring `--write` into the Mastra finalise step touches pipeline source and is a separate follow-up.

### Target state

```
scripts/
  registry-sync.ts        # PURE helpers (no top-level fs / no @mastra import → type-strip-safe & unit-testable):
                          #   parseFrontmatterStatus(md) · normaliseEpicStatus(s) · normaliseTaskStatus(s)
                          #   reconcileStatusColumn(table, statusByKey) · diffStatusColumn(before, after)
                          #   statusBucket(s) · extractPlanRows(md) · checkPlanDrift(md, statusByKey)   # plan check
  sync-registry.ts        # THIN CLI: resolves file paths, reads frontmatter, calls helpers, --write | --check
  registry-sync.spec.ts   # co-located node --test specs for the pure helpers

package.json:
  scripts.sync-registry = "node --experimental-strip-types scripts/sync-registry.ts"
  scripts.test          = node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"   # glob extended

.github/workflows/ci.yml (task.6):
  + step: npm run sync-registry -- --check        # after typecheck/lint, before or alongside test
```

### Remediation-plan drift-check (check-only) — design notes

The plan is checked, never rewritten. Three reusable pieces already built for the registries are
shared: `parseFrontmatterStatus`, the status normalizers, and the frontmatter-by-ID resolver. The
plan-specific additions:

- **`statusBucket(s): 'done' | 'in-progress' | 'planned' | 'blocked'`** — collapses every known
  display/lifecycle token to a coarse bucket so the plan's vocab (`✅ Done`, `✅ Approved`, `📋 Draft`)
  and frontmatter vocab (`accepted`, `Approved`, `Draft`, …) compare cleanly. **Glyph-strip first**
  (drop a leading `✅ `/`🔄 `/`📋 `/`⛔ ` before matching) so `✅ Approved` ≡ `Approved`, `✅ Done` ≡ `done`.
  Mapping:
  `accepted`/`Accepted`/`✅ Accepted`/`✅ Complete`/`✅ Done`/`Resolved`/`Approved`/`✅ Approved` → **done**;
  `🔄 In Progress` → **in-progress**; `📋 Planned`/`Draft`/`proposed` → **planned**;
  `⛔ Blocked` (plan-side only) → **blocked**. Unknown token → throw (fail loud).
- **`extractPlanRows(md)`** — scan the plan's status-bearing tables and pull `{ key, statusBucket }`
  for every row keyed by a resolvable ID: `task.N`, `story.N.M` (incl. `14.3.1`), `epic.N`,
  and the two PRD aliases `prd.A` → `prd.pipeline-framework`, `prd.B` → `prd.develop-task-workflow`.
  Rows with no resolvable key (PRD-parent prose, notes) are skipped.
- **`checkPlanDrift(md, statusByKey)`** — for each extracted row, resolve the item's frontmatter
  bucket and report `{ key, planBucket, actualBucket }` where they differ. The CLI prints these and
  exits 1; it writes nothing.
- **Frontmatter resolver hardening** (shared, also helps the registries): strip a trailing
  `# …` inline comment from a `status:` value — one task file carries
  `status: Accepted # or Proposed if the team wants a review beat first`, which must parse as
  `Accepted`, not crash.
- **Story/PRD resolution globs:** `story.N.M` → `docs/prd/**/epics/epic.N.*/stories/story.N.M.*/story.N.M.*.md`;
  `prd.A|B` → the two `docs/prd/development/prd.*/prd.*.md` files via the alias map above.

### Decision flow (write vs check)

```mermaid
flowchart TD
    A[npm run sync-registry] --> B{--check flag?}
    B -- no (default) --> C[Read epic + task frontmatter]
    C --> D[Reconcile both Status columns]
    D --> E[Write registries to disk]
    E --> F[Report cells changed]
    B -- yes --> G[Read frontmatter + current tables]
    G --> H[Compute desired Status columns]
    H --> I{Any cell differs?}
    I -- no --> J[exit 0 · in sync]
    I -- yes --> K[Print per-cell drift diff]
    K --> L[exit 1 · CI fails]
```

## 4. Scope

**In scope:**
- ✅ `scripts/registry-sync.ts` pure helpers + `scripts/sync-registry.ts` CLI (`--write` default, `--check` for CI).
- ✅ Reconcile **both** `epic-registry.md` and `task-registry.md` Status columns from frontmatter.
- ✅ Per-registry status normalization: epic = passthrough; task = lifecycle→label map, quote/case-insensitive.
- ✅ **Remediation-plan drift-check (`--check` only):** resolve each keyed plan row (`task.N` / `story.N.M` / `epic.N` / `prd.A`|`prd.B`) to its frontmatter status, compare by **canonical bucket**, report (never rewrite) drifted rows.
- ✅ Co-located `scripts/registry-sync.spec.ts`; extend the `test` glob to discover `scripts/**/*.spec.ts`.
- ✅ `"sync-registry"` npm script.
- ✅ Add `npm run sync-registry -- --check` as a step in task.6's `.github/workflows/ci.yml`.
- ✅ Document the script + drift gate in `AGENTS.md` / `README.md`.
- ✅ Update the remediation plan's status row (task.10 → Done) + Change Log on merge.

**Out of scope:**
- ❌ **Finalise-stage auto-sync** (invoking `--write` from the Mastra finalise step) — deferred follow-up; touches pipeline source.
- ❌ Reconciling any column other than **Status** (Title/Priority/Location/Issue stay hand-maintained; the script must leave them byte-identical).
- ❌ **`--write` for the remediation plan** — only the two registries are rewritten. The plan is **check-only**: its rows relocate between the Active/Completed tables on completion, items are dual-listed (Active backlog + sizing table), and the issue ✅/⭕ glyphs come from GitHub state, not frontmatter — all of which make safe auto-writing infeasible. Drift is reported for a human to fix.
- ❌ Verifying the plan's **issue open/closed glyphs**, Seq order, dependency notes, or prose — only the per-row **status bucket** is checked.
- ❌ Editing/normalizing the **frontmatter** itself (e.g. standardizing the `accepted` vs `"accepted"` quoting) — the script reads frontmatter as-is; cleaning it is a separate docs pass.
- ❌ **task.4's one-time data correction** — that lands first and independently; this task assumes the data is already correct and keeps it so. (If run before task.4, `--write` simply performs the same correction; `--check` would just report the existing drift — neither conflicts.)
- ❌ Inventing the CI workflow file — that is **task.6**; this task only adds one step to it.

## 5. Breaking Changes

**None — additive tooling only.**

- New files (`scripts/*`) and one new npm script are purely additive; `test, dev, build, start` keep their behaviour. The only edit to an existing script is **extending the `test` glob** to also match `scripts/**/*.spec.ts` — additive (it discovers strictly more specs; `src/**` matches are unchanged).
- The CI change is a single added step in task.6's `ci.yml`. **Developer-workflow effect (not a runtime break):** once live, a PR that changes a `status:` without running `sync-registry` will fail the `--check` step. Migration: run `npm run sync-registry` before pushing (documented in `AGENTS.md`/README) — the same one command also fixes it.
- `--write` rewrites only the Status cells of the two registry tables; every other character (other columns, row order, surrounding prose) must be preserved exactly. Verified by the round-trip spec (write is idempotent: a second `--write` produces no diff).

## 6. Implementation Plan

> Detailed implementation guide: [task.10.plan.registry-sync-automation.md](task.10.plan.registry-sync-automation.md)

### Phase 1 — Pure helpers + spec (Risk: Low)

**Files:** `scripts/registry-sync.ts` (new), `scripts/registry-sync.spec.ts` (new)

- [x] `parseFrontmatterStatus(md: string): string | null` — extract the `status:` value from a frontmatter block, stripping quotes/whitespace **and a trailing `# …` inline comment** (one task file uses `status: Accepted # or Proposed …`).
- [x] `normaliseEpicStatus(s)` — **canonicalize** against the epic vocabulary: glyph-strip + map `✅ Done`/`✅ Complete` → `✅ Complete`, `🔄 In Progress` → `🔄 In Progress`, `📋 Planned` → `📋 Planned`; throw on a truly unknown token. (Not a pure passthrough — epic.7/epic.8 carry `✅ Done` in frontmatter and must render as `✅ Complete`.)
- [x] `normaliseTaskStatus(s)` — map lifecycle words → registry labels, **glyph-stripped** so `✅ `-prefixed tokens match: `accepted`/`Accepted`/`✅ Accepted`/`✅ Complete`/`done`/`completed` → `✅ Completed`; `📋 Planned`/`proposed`/`draft` → `📋 Planned`; in-progress lifecycle → `🔄 In Progress`), quote/case-insensitive; throw on an unmapped value (fail loud, never silently mislabel). (Live frontmatter today includes `✅ Accepted` (task.12) and `✅ Complete` (task.5) — both must map to `✅ Completed`.)
- [x] `reconcileStatusColumn(tableMd, statusByKey, opts)` — rewrite only the Status cell of each row keyed by epic number / task ID, leaving all other cells and formatting byte-identical.
- [x] `diffStatusColumn(beforeMd, afterMd)` — return the list of `{ key, from, to }` changed cells (drives both `--check` output and the `--write` summary).
- [x] **`statusBucket(s): 'done'|'in-progress'|'planned'|'blocked'`** — collapse any plan/frontmatter token to a coarse bucket (mapping per §3); throw on unknown.
- [x] **`extractPlanRows(md): { key, bucket }[]`** — pull keyed rows (`task.N`/`story.N.M`/`epic.N`/`prd.A|B`) from the plan's status tables; skip unkeyed rows.
- [x] **`checkPlanDrift(planMd, statusByKey): { key, planBucket, actualBucket }[]`** — report rows whose plan bucket ≠ frontmatter bucket (read-only; no rewrite).
- [x] Co-located spec: fixtures for both registries **and a plan-table fixture**; assert epic canonicalization (`✅ Done`→`✅ Complete`, `✅ Complete` round-trips), task normalization (incl. quote/case variants, **glyph-prefixed `✅ Accepted`/`✅ Complete`→`✅ Completed`**, + inline-comment strip), Status-only mutation, idempotent re-write, a thrown error on a truly unmapped status, **`statusBucket` equivalences with glyph-stripping (e.g. `✅ Done`≡`✅ Approved`≡`accepted`→done), `extractPlanRows` key resolution (incl. `story.14.3.1` + `prd.A` alias), and `checkPlanDrift` flagging a Draft-vs-accepted row**.

### Phase 2 — CLI wiring (Risk: Low)

**Files:** `scripts/sync-registry.ts` (new), `package.json`

- [x] Resolve epic rows: parse `epic-registry.md`, for each row read `Location` → open `epic.{N}.{slug}.md` → `parseFrontmatterStatus` → `normaliseEpicStatus`.
- [x] Resolve task rows: parse `task-registry.md`, for each `ID` → open `docs/tasks/task.{ID}.{slug}/task.{ID}.{slug}.md` → `parseFrontmatterStatus` → `normaliseTaskStatus`.
- [x] **Plan check (`--check` only):** build a `statusByKey` map for every `task.N`/`story.N.M`/`epic.N`/`prd.A|B` resolvable from frontmatter (reusing the registry resolvers + story/PRD globs), then run `checkPlanDrift(readPlan(), statusByKey)`; merge its findings into the `--check` exit code/report. A plan row whose key can't be resolved to any file → warn (not fail) so renamed/removed items don't wedge CI.
- [x] Arg parsing: `--check` (report registry **and** plan drift, exit 1 if any, write nothing) vs default `--write` (apply + save the two registries + print summary; **does not touch the plan**). Missing epic/task file → clear error naming the row. The CLI **wraps `normalise*Status` throws with the source filename** (the pure helpers only know the bad value) so an unmapped token names the exact file to fix.
- [x] Add `"sync-registry": "node --experimental-strip-types scripts/sync-registry.ts"` to `package.json`.
- [x] Extend the `test` script glob to `"src/**/*.spec.ts" "scripts/**/*.spec.ts"`.

### Phase 3 — CI drift gate (Risk: Low)

**Files:** `.github/workflows/ci.yml` (from task.6), `AGENTS.md`, `README.md`

- [x] Add a `npm run sync-registry -- --check` step to `ci.yml` (after `typecheck`/`lint`).
- [x] Document the script and the drift gate in `AGENTS.md` (pre-PR sequence) and `README.md`.

### Phase 4 — Verify (Risk: Low)

- [x] `npm run sync-registry -- --check` exits 0 on a tree where task.4 has landed (registries already match frontmatter) **and the remediation plan is in sync**.
- [x] **Expected first-run diff:** the very first `--write` on the current tree legitimately rewrites task.12's registry cell `✅ Accepted → ✅ Completed` (registry display drift; not corruption). Confirm this is the only "unexpected" cell change and that it matches frontmatter.
- [x] Mutate one epic and one task frontmatter `status:` in a scratch commit → `--check` exits 1 and names exactly those cells; `--write` fixes them; re-run `--check` → 0.
- [x] **Plan drift:** flip a single plan status cell (e.g. set story.14.6's row to `✅ Done` while its frontmatter is `Draft`) in a scratch commit → `--check` exits 1 naming `story.14.6` with `planBucket=done` vs `actualBucket=planned`; revert → `--check` → 0. Confirm `--write` leaves the plan byte-identical.
- [x] `npm test` green (existing suite + the new `scripts/` spec discovered via the extended glob).
- [x] `npm run typecheck` (`tsc --noEmit`) clean.

**Dependencies:** **task.4** (data corrected first) and **task.6** (`ci.yml`) — **both landed (`accepted`) as of 2026-06-18**, so this task is unblocked: the registries are reconciled and `ci.yml` exists to receive the `--check` step. Phases 1→2→3 remain sequential (CLI uses the helpers; CI uses the script).

## 7. Files Summary

**Scripts (new):**
1. ✅ `scripts/registry-sync.ts` — NEW: pure, type-strip-safe reconciliation helpers.
2. ✅ `scripts/sync-registry.ts` — NEW: CLI entry (`--write` / `--check`), file resolution, fs I/O.
3. ✅ `scripts/registry-sync.spec.ts` — NEW: co-located `node --test` specs for the helpers.

**Build config:**
4. ✅ `package.json` — MODIFY: add `sync-registry` script; extend `test` glob to include `scripts/**/*.spec.ts`.

**CI:**
5. ✅ `.github/workflows/ci.yml` — MODIFY (task.6's file): add the `sync-registry -- --check` step.

**Documentation:**
6. ✅ `AGENTS.md` — MODIFY: document `npm run sync-registry` + the drift gate in the pre-PR sequence.
7. ✅ `README.md` — MODIFY: reference the registry-sync script / CI gate.
8. ✅ `docs/development/pipeline-review-remediation-plan.md` — MODIFY (on merge): Status Tracker row + Change Log.

**Reference (read-only — source of truth):**
9. `docs/development/epic-registry.md` — read for table parse; Status column written by `--write`.
10. `docs/tasks/task-registry.md` — read for table parse; Status column written by `--write`.
11. Epic main files `docs/prd/**/epics/epic.{N}.*/epic.{N}.*.md`, story main files `docs/prd/**/epics/epic.{N}.*/stories/story.{N}.{M}.*/story.{N}.{M}.*.md`, task main files `docs/tasks/task.{N}.*/task.{N}.*.md`, and PRD files `docs/prd/development/prd.*/prd.*.md` — frontmatter `status:` is the source of truth (read-only).
12. `docs/development/pipeline-review-remediation-plan.md` — read for the `--check` drift scan; **never written** by this script (its status row + Change Log are still updated by hand on merge).

## 8. Testing Strategy

**Unit tests (primary):** `scripts/registry-sync.spec.ts`, run by `npm test` via the extended glob.
- `parseFrontmatterStatus` — quoted / unquoted / missing frontmatter.
- `normaliseEpicStatus` — `✅ Complete` round-trips, `✅ Done` → `✅ Complete`, `🔄 In Progress`/`📋 Planned` pass through; an unknown token throws.
- `normaliseTaskStatus` — `accepted`, `"accepted"`, `Accepted`, `✅ Accepted`, `✅ Complete` → `✅ Completed`; `📋 Planned`/`proposed` → `📋 Planned`; in-progress → `🔄 In Progress`; unmapped → throws.
- `reconcileStatusColumn` — only the Status cell changes; other columns, row order, and whitespace are byte-identical; rows keyed correctly by epic number / task ID.
- Idempotence — `reconcile(reconcile(x)) === reconcile(x)`.
- `diffStatusColumn` — returns exactly the changed `{key, from, to}` set.

**Integration / manual:**
- Clean tree (post-task.4): `npm run sync-registry -- --check` → exit 0, "registries in sync".
- Inject drift in a scratch commit (flip one epic + one task `status:`): `--check` → exit 1 listing those cells; `--write` → fixes them; `git diff` shows only those Status cells changed; re-run `--check` → 0; **revert the scratch commit**.

**Regression:**
- `npm test` — same `src/**` pass count as HEAD **plus** the new `scripts/` specs.
- `npm run typecheck` (`tsc --noEmit`) — clean.
- After `--write`, confirm `git diff --stat` touches only the two registry files and only their Status column (no reordering, no other columns).

## 9. Success Criteria

**FUNCTIONAL:**
- [x] `npm run sync-registry` (default `--write`) regenerates the Status column of both registries from frontmatter and is idempotent (second run → no diff).
- [x] `npm run sync-registry -- --check` exits 0 when in sync, exits 1 and prints the drifted cells when not, and never writes.
- [x] Epic statuses are canonicalized (`✅ Done`→`✅ Complete`); task statuses are correctly mapped (`accepted`/`✅ Accepted`/`✅ Complete`→`✅ Completed`, etc.) glyph-stripped and tolerant of quote/case variants **and trailing inline comments**; an unmapped status fails loudly.
- [x] Only registry Status cells are ever rewritten — all other columns/rows/prose byte-identical; **the remediation plan is never written.**
- [x] **`--check` also flags any remediation-plan row (`task.N`/`story.N.M`/`epic.N`/`prd.A|B`) whose status bucket disagrees with its frontmatter**, naming the row and both buckets; an unresolvable plan key warns (does not fail).
- [x] `.github/workflows/ci.yml` runs the `--check` step on every PR.

**PERFORMANCE:**
- [x] `--check` adds negligible CI time (bounded file reads + string compares; no network).

**CODE QUALITY:**
- [x] `npm test` green, including the new `scripts/registry-sync.spec.ts` (discovered via the extended glob).
- [x] `npm run typecheck` (`tsc --noEmit`) clean.
- [x] Pure helpers carry no top-level fs/side-effects and no `@mastra/*` import (type-strip-safe and unit-testable), mirroring the repo's tool/helper-split idiom.

**MIGRATION:**
- [x] `AGENTS.md` pre-PR sequence and `README.md` document `npm run sync-registry` and the drift gate.
- [ ] This plan's Status Tracker row (task.10) → ✅ Done; Change Log appended on merge.

## 10. Risk Assessment

**LOW RISK:**
1. **Table rewrite corrupts non-Status content.**
   - Risk: a naive regex over the markdown table mangles other columns, row order, or surrounding prose.
   - Probability: Low–Medium; Impact: Medium (a maintenance script that damages the index is worse than the drift).
   - Mitigation: reconcile by parsing rows and replacing **only** the Status field by column index; assert byte-identity of all other cells in the spec; idempotence test; `--write` prints a per-cell summary and the human reviews `git diff` before commit.
   - Rollback: `git checkout` the registry file (write is local and diff-reviewed).
2. **Status vocabulary drift breaks the normalizer.**
   - Risk: a frontmatter token that the normalizer doesn't map → throw, failing `--check`/`--write`.
   - **Already realized (2026-06-18):** epic.7/epic.8 carry `✅ Done`; task.12 `✅ Accepted`; task.5 `✅ Complete` — all unmapped by the original design. These are handled in the corrected maps above (glyph-stripped, `✅ Done`→`✅ Complete`, `✅ Accepted`/`✅ Complete`→`✅ Completed`). The residual risk is a *future* new word (e.g. `in-review`).
   - Probability: Medium (lifecycle vocabulary is loosely enforced today).
   - Impact: Low (loud, immediate, and correct-by-design — better than silently writing a wrong label).
   - Mitigation: throw with a message naming the file and the unmapped value; document the canonical lifecycle→label map next to the normalizer and in the plan; reference `references/document-status-lifecycle.md`. Adding a mapping is a one-line change.
   - Rollback: extend the map, or temporarily exclude the offending row.
3. **Wrong epic/task main file resolved.**
   - Risk: the resolver opens a `*.review.*`/`*.qa.*`/`*.plan.*` sibling instead of the canonical main file and reads its (absent/foreign) frontmatter.
   - Probability: Low; Impact: Medium (reads the wrong status).
   - Mitigation: resolve epics from the registry's `Location` column to `epic.{N}.{slug}.md` and tasks to `task.{N}.{slug}/task.{N}.{slug}.md` by exact main-file pattern (exclude dotted variants); error if the main file is missing rather than guessing.
   - Rollback: n/a (read-only path); fix the resolver.
4. **CI step ordering coupling with task.6.** — **RESOLVED (2026-06-18).** task.6 has landed (`accepted`, commit `81f5c6e`); `.github/workflows/ci.yml` exists and runs typecheck + lint + test. There is no longer a missing-file risk — this task simply adds the `--check` step after `lint`. (Retained for history; no mitigation needed.)

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 1 hour):**
- Triggers: `--write` corrupts a registry; the `--check` step blocks all PRs incorrectly; `npm test` regression from the glob change.
- Steps: revert the PR (self-contained, additive). Or remove just the `ci.yml` step to disable the gate while keeping the script.
- Validation: `npm test` + `npm run typecheck` (`tsc --noEmit`) green; both registries unchanged vs pre-task baseline.

**PARTIAL ROLLBACK (< 30 min):**
- When: only the CI gate is problematic (script is fine).
- Steps: remove the `sync-registry -- --check` step from `ci.yml`; keep the script for manual/local use. Re-add once stabilized.

**FORWARD FIX:**
- When: a single status mapping is missing or one cell is mis-resolved.
- Approach: extend `normaliseTaskStatus` / fix the resolver forward — no revert needed.

**ROLLBACK TRIGGERS:**
- Critical: registry corruption from `--write`; CI gate blocking legitimate PRs; test regression from the glob change.
- Non-critical: an unmapped status word, doc wording — fix forward.

---

## Progress Tracking

- [x] Phase 1 — pure helpers + co-located spec
- [x] Phase 2 — CLI (`--write`/`--check`) + `package.json` (script + extended test glob)
- [x] Phase 3 — CI drift step in `ci.yml` + `AGENTS.md`/README docs
- [x] Phase 4 — verify (check/write round-trip; `npm test`; `npm run typecheck`)
- [ ] QA review (`/qa-task`) — gate decision
- [ ] DoD accepted (`/finalise`)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-18
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.10.qa.1.registry-sync-automation.md](./task.10.qa.1.registry-sync-automation.md)
- **Gate File**: [task.10.gate.1.registry-sync-automation.yml](./task.10.gate.1.registry-sync-automation.yml)

### Test Coverage Summary
- **Tests Executed**: 814 (28 new co-located `scripts/registry-sync.spec.ts`)
- **Phases Verified**: 4/4
- **Critical Issues**: 0 (1 LOW housekeeping observation)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. All success criteria met; typecheck + lint + `sync-registry --check` green; `--write` reconciliation is Status-cell-only and idempotent. Status remains `Ready for Review` pending `/finalise` (which sets `accepted` and flips the plan's task.10 row to ✅ Done atomically, keeping the self-referential drift-check green).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (95/100) — `task.10.gate.1.registry-sync-automation.yml`

All Definition of Done criteria verified:

✅ **Success Criteria:** 4/4 phases; FUNCTIONAL / PERFORMANCE / CODE QUALITY all met; MIGRATION docs done.
✅ **Tests & PR:** PR #200 (Closes #161); `npm test` 814 pass incl. 28 new `scripts/registry-sync.spec.ts`.
✅ **Code Quality:** `tsc --noEmit` clean; `biome lint .` 0 errors; pure helpers type-strip-safe.
✅ **Documentation:** `AGENTS.md` + `README.md` document the script + drift gate.
✅ **Security:** PASS — read-only over frontmatter; no network/secrets/credential surface.
✅ **Compliance:** N/A — internal repo-maintenance tooling.
✅ **Breaking Changes:** None (additive).

**Detailed Verification Log:** See [`task.10.dod.1.registry-sync-automation.md`](./task.10.dod.1.registry-sync-automation.md).

**Task marked as ACCEPTED on:** 2026-06-18

## QA Artifacts (created by QA)

- QA report: `task.10.qa.{number}.registry-sync-automation.md`
- Bug reports (if any): `task.10.bug.{N}.{name}.md`
- Quality gate: `task.10.gate.{number}.registry-sync-automation.yml` (co-located in this directory)

## Next Steps

This skill produced documentation only. To implement, invoke
**`/develop-task docs/tasks/task.10.registry-sync-automation/task.10.registry-sync-automation.md`** as a separate step.
**task.4** (data correction) and **task.6** (`ci.yml`) have already landed, so the task is unblocked.
Mostly deterministic tooling with one judgement call (the status→label maps, now corrected for the live
`✅ Done`/`✅ Accepted`/`✅ Complete` tokens) — a candidate for the pipeline's standard cycle, or lite mode
given the Low risk.

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-18 | **Implemented (develop-task pipeline).** Added `scripts/registry-sync.ts` (pure helpers incl. `parseFrontmatterStatus` w/ inline-comment strip, `normaliseEpicStatus`, `normaliseTaskStatus` — extended to map `ready for review`→`🔄 In Progress` per Risk #2, `statusColumnIndex`, `reconcileStatusColumn`, `diffStatusColumn`, `statusBucket`, `extractPlanRows` w/ leading-status-phrase parse for prose-bearing cells, `checkPlanDrift`), `scripts/sync-registry.ts` (CLI `--write`/`--check` + remediation-plan scan w/ unresolved-key warnings), `scripts/registry-sync.spec.ts` (28 tests). Wired `npm run sync-registry -- --check` into `ci.yml` after Lint; documented in AGENTS.md + README. **First reconciliation (user-approved "correct data to reality"):** `--write` fixed 9 task-registry cells (tasks 3–9 `📋 Planned`→`✅ Completed`, task.12 `✅ Accepted`→`✅ Completed`, task.10→`🔄 In Progress`) and 1 epic cell (epic.15→`✅ Complete`). Corrected stale source-of-truth frontmatter the check surfaced: epic.14/epic.15 `🔄 In Progress`→`✅ Complete` (PRs #186/#197 merged), prd.B `Draft`→`Approved`; aligned the remediation plan's task.11 row (`⛔ Blocked`→`📋 Planned`, matching frontmatter) and set task.10's plan rows to `🔄 In Progress`. **Beyond original file list:** extended `tsconfig.json` `include` + `biome.jsonc` `files.includes` to cover `scripts/**` so the new code is typechecked + linted. All gates green: `tsc --noEmit`, `biome lint .`, `npm test` (814), `--check` exit 0. |
| 2026-06-18 | **Review fixes applied (`task.10.review.1`).** Re-verified against the live tree: (C1) epic frontmatter carries `✅ Done` (epic.7/epic.8) — epic side is now a canonicalization map (`✅ Done`→`✅ Complete`), **not** a passthrough; (C2) task frontmatter carries `✅ Accepted` (task.12) and `✅ Complete` (task.5) — normalizers now glyph-strip and map all done-ish tokens → `✅ Completed`. Refreshed the stale Current-state table (CI/`ci.yml` exists, package.json scripts expanded), marked Risk #4 resolved and Risk #2 as already-realized, dropped the "land task.4/task.6 first / if task.6 unmerged" hedging (both deps now `accepted`), noted the expected first-run `✅ Accepted→✅ Completed` diff for task.12, and added glyph-strip handling + spec cases for `statusBucket`. Plan code blocks updated to match. |
| 2026-06-15 | **Scope extended: remediation-plan drift-check (check-only)** — user-confirmed. The remediation plan's hand-edited status columns drifted twice on 2026-06-15 (14.3.1, then 14.4/14.5); this task originally excluded the plan as "free-form". Now in scope for `--check` **only** (no `--write` — rows relocate, items are dual-listed, issue glyphs are GitHub-sourced). Added helpers `statusBucket` / `extractPlanRows` / `checkPlanDrift`, coarse-bucket comparison (absorbs the `✅ Done`-vs-`accepted`-vs-`Approved` vocab gap), keyed-row resolution for `task.N`/`story.N.M`/`epic.N`/`prd.A|B`, an inline-comment strip in `parseFrontmatterStatus` (one task file has `status: Accepted # …`), and corresponding spec + verify cases. Reuses the existing parser/normalizer/resolver — estimated +2–3h. Effort revised 4h → ~6–7h. |
| 2026-06-13 | Task created from remediation plan (F4, Phase 4 — durable fix). Decisions (user-confirmed): **both registries** (epic + task) in scope; **finalise-stage auto-sync deferred** (CI drift-gate is the durable mechanism); script runs via **`node --experimental-strip-types`** (no new dep). CI-wiring: add a `--check` step to **task.6's `ci.yml`** (recommended default; CI question was left unanswered). Corrections vs plan: scope widened to both indexes; the two registries are **asymmetric** — epic = 1:1 frontmatter passthrough, task = lifecycle→label normalization (`accepted`→`✅ Completed`) tolerant of quote/case variance; `scripts/` spec requires the `test` glob to be extended to stay discoverable. Effort 4h, risk Low. Depends on task.4 + task.6. |
