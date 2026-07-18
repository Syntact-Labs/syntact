---
id: task.10.plan
title: "Implementation Plan: Registry status automation"
type: plan
task-ref: task.10.registry-sync-automation.md
---

# Implementation Plan: Registry status automation

> Requirements and success criteria: [task.10.registry-sync-automation.md](task.10.registry-sync-automation.md)

## Overview

Build a small repo-maintenance tool that treats both `epic-registry.md` and `task-registry.md` as **derived views** of work-item frontmatter. A pure helper module does all parsing/reconciliation (so it is unit-testable under `node --experimental-strip-types`); a thin CLI does file resolution + fs I/O and exposes `--write` (default) and `--check` (CI gate). The hard part is *not* the I/O — it is rewriting **only** the Status column without disturbing the rest of the markdown table, and mapping the **task** registry's frontmatter lifecycle vocabulary onto its display labels.

The repo has **no existing `scripts/` dir**. CI **already exists** (`.github/workflows/ci.yml`, task.6 landed) running typecheck + lint + test — this task adds one `--check` step to it. Follow the codebase's established **tool/pure-helper split** (e.g. `gate-file.ts` helpers vs the step that calls them; `file-edit-ops` pure ops vs the tool) — keep all logic in side-effect-free functions, push fs to the edge.

## Key Patterns and References

- **Pure-helper / type-strip-safe discipline** (memory: *test-runner-strip-types-constraints*, *develop-story-workflow-step-patterns*): the helper module must have **no top-level fs**, **no `@mastra/*` import**, and no side effects at import time — only then can `node --experimental-strip-types --test` load its spec. The CLI file (`sync-registry.ts`) is the only one allowed `node:fs`.
- **Co-located spec** (`test-co-location-enforcer`): `scripts/registry-sync.spec.ts` sits beside `scripts/registry-sync.ts`. Because `npm test` globs `src/**/*.spec.ts` today, extend it to also glob `scripts/**/*.spec.ts` (Phase 2) or the spec is silently never run.
- **Source-of-truth files:**
  - Epic main file: `{Location}/epic.{N}.{slug}.md` where `{Location}` is column 5 of each epic-registry row (already a directory path ending `/`). Frontmatter `status:` is *nearly* the registry vocabulary but carries `✅ Done` (epic.7/8) — canonicalize (`✅ Done`→`✅ Complete`), not raw passthrough.
  - Task main file: `docs/tasks/task.{ID}.{slug}/task.{ID}.{slug}.md`. Frontmatter `status:` uses **lifecycle** words — normalize.
- **Status vocabularies (re-verified 2026-06-18 — note the glyph drift):**
  - Epic registry: `✅ Complete`, `🔄 In Progress`, `📋 Planned`. Epic frontmatter: same **plus** `✅ Done`
    (epic.7, epic.8) → must canonicalize to `✅ Complete`. Epic side is therefore a small map, not a passthrough.
  - Task registry: `✅ Completed`, `📋 Planned`, and `🔄 In Progress` — **plus drift:** task.12's cell is
    `✅ Accepted` today (to be canonicalized to `✅ Completed` by `--write`).
  - Task frontmatter (lifecycle): `📋 Planned`, `accepted` / `Accepted` / `"accepted"`, **`✅ Accepted`
    (task.12)**, **`✅ Complete` (task.5)**, plus the broader lifecycle in `references/document-status-lifecycle.md`.
    The normalizer must **glyph-strip** (`✅ `/`🔄 `/`📋 `) before matching.

## Phase-by-Phase Implementation Guide

### Phase 1 — Pure helpers + spec

**Files to create:** `scripts/registry-sync.ts`, `scripts/registry-sync.spec.ts`

**`scripts/registry-sync.ts` — exact surface:**

```ts
// PURE. No fs, no @mastra import, no top-level side effects.

export type RegistryKind = "epic" | "task";

/** Pull the `status:` value out of a leading YAML frontmatter block. Returns null if absent. */
export function parseFrontmatterStatus(md: string): string | null {
  const fm = md.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return null;
  const line = fm[1].split("\n").find((l) => /^status:/.test(l.trim()));
  if (!line) return null;
  return line.replace(/^status:\s*/, "").replace(/^["']|["']$/g, "").trim();
}

/** Drop a leading status glyph (`✅ ` / `🔄 ` / `📋 ` / `⛔ `) so glyph-prefixed and bare tokens match. */
const stripGlyph = (s: string): string => s.replace(/^[✅🔄📋⛔]️?\s*/u, "").trim();

/**
 * Epic side — small canonicalization map (NOT a pure passthrough).
 * Live frontmatter carries `✅ Done` (epic.7/epic.8) which must render as `✅ Complete`.
 */
export function normaliseEpicStatus(raw: string): string {
  const v = stripGlyph(raw.replace(/^["']|["']$/g, "").trim()).toLowerCase();
  if (v === "complete" || v === "done") return "✅ Complete";
  if (v === "in progress" || v === "in-progress") return "🔄 In Progress";
  if (v === "planned") return "📋 Planned";
  throw new Error(`Unmapped epic status: ${JSON.stringify(raw)}`);
}

/** Task frontmatter lifecycle word → task-registry display label. Glyph-stripped. Throws on unmapped. */
export function normaliseTaskStatus(raw: string): string {
  // Glyph-strip first so `✅ Accepted` (task.12) and `✅ Complete` (task.5) match the bare words.
  const v = stripGlyph(raw.replace(/^["']|["']$/g, "").trim()).toLowerCase();
  if (v === "📋 planned" || v === "proposed" || v === "draft" || v === "planned")
    return "📋 Planned";
  if (v === "accepted" || v === "done" || v === "completed" || v === "complete")
    return "✅ Completed";
  if (v === "in progress" || v === "in-progress" || v === "developing")
    return "🔄 In Progress";
  throw new Error(`Unmapped task status: ${JSON.stringify(raw)}`);
}

export interface CellDiff { key: string; from: string; to: string; }

/**
 * Rewrite ONLY the Status cell of each pipe-table row, keyed by the row's first-column value.
 * Everything else (other columns, alignment, row order, surrounding prose) is byte-identical.
 *  - tableBlock: the full markdown file content
 *  - statusColIndex / keyColIndex: 0-based cell indices within a row (epic: key=0/status=3; task: key=0/status=4)
 *  - statusByKey: desired display label per row key
 */
export function reconcileStatusColumn(
  fileMd: string,
  keyColIndex: number,
  statusColIndex: number,
  statusByKey: Map<string, string>,
): { content: string; diffs: CellDiff[] } { /* … */ }

/** Convenience for --check: the changed cells between current and reconciled content. */
export function diffStatusColumn(beforeMd: string, afterMd: string): CellDiff[] { /* … */ }
```

**`reconcileStatusColumn` implementation notes (the careful bit):**
- Split the file into lines. A table data row is a line that starts with `|`, is **not** the header, and **not** the `| --- | --- |` separator. Detect the table region by the header row containing `Status`.
- For each data row: `const cells = line.split("|")` — note leading/trailing empty cells from the outer pipes; preserve them. Trim only to read `cells[keyColIndex+1]` / `cells[statusColIndex+1]` (the `+1` accounts for the empty cell before the first `|`).
- Look up `statusByKey.get(key.trim())`. If present and different, **replace the cell's text while preserving its surrounding spaces** (the table is space-padded for alignment — re-pad to the same visual width is *nice-to-have*; at minimum keep one space each side: `| ${label} |`). Record a `CellDiff`.
- Re-join with the original line endings. Rows whose key isn't in `statusByKey` are emitted unchanged.
- **Idempotence:** running it on its own output yields zero diffs — assert this in the spec.

**Status cell column indices (verify against the live headers before hardcoding):**
- Epic registry header: `| Epic | Title | Domain | Status | Location |` → key col 0, Status col 3.
- Task registry header: `| ID | Title | Category | Priority | Status | Created | Issue |` → key col 0, Status col 4.
- Prefer **deriving** the Status index from the header row (`headerCells.indexOf("Status")`) over hardcoding — resilient if a column is added later.

**`scripts/registry-sync.spec.ts` — cover:**
- `parseFrontmatterStatus`: quoted (`status: "✅ Complete"`), unquoted (`status: accepted`), no-frontmatter → null.
- `normaliseEpicStatus`: `✅ Complete` round-trips; **`✅ Done` → `✅ Complete`**; `🔄 In Progress`/`📋 Planned` pass; `normaliseEpicStatus("nonsense")` throws.
- `normaliseTaskStatus`: `accepted`/`"accepted"`/`Accepted` → `✅ Completed`; **`✅ Accepted` → `✅ Completed`**; **`✅ Complete` → `✅ Completed`**; `📋 Planned`/`proposed` → `📋 Planned`; `in progress` → `🔄 In Progress`; `xyz` throws.
- `reconcileStatusColumn`: a 2-row fixture where one Status differs → exactly one `CellDiff`, the other row byte-identical, non-Status columns untouched, idempotent on re-run.
- `diffStatusColumn`: returns the `{key, from, to}` set.

### Phase 2 — CLI wiring

**Files:** `scripts/sync-registry.ts` (new), `package.json`

**`scripts/sync-registry.ts` skeleton:**

```ts
import { readFile, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import {
  parseFrontmatterStatus, normaliseEpicStatus, normaliseTaskStatus,
  reconcileStatusColumn, type CellDiff,
} from "./registry-sync.ts";

const REPO = process.cwd();
const EPIC_REGISTRY = join(REPO, "docs/development/epic-registry.md");
const TASK_REGISTRY = join(REPO, "docs/tasks/task-registry.md");

interface RegistrySpec {
  label: string;
  path: string;
  keyCol: number;
  // returns desired status label per row key by reading each item's main file
  resolve: (registryMd: string) => Promise<Map<string, string>>;
}

// epic: for each row, column 5 (Location) → epic.{N}.{slug}.md → status passthrough
// task: for each row, ID → docs/tasks/task.{ID}.{slug}/task.{ID}.{slug}.md → normalise
async function run() {
  const check = process.argv.includes("--check");
  const allDiffs: { registry: string; diffs: CellDiff[] }[] = [];
  for (const reg of [epicSpec, taskSpec]) {
    const md = await readFile(reg.path, "utf8");
    const statusByKey = await reg.resolve(md);
    const statusCol = headerStatusIndex(md);           // derive, don't hardcode
    const { content, diffs } = reconcileStatusColumn(md, reg.keyCol, statusCol, statusByKey);
    if (diffs.length) allDiffs.push({ registry: reg.label, diffs });
    if (!check && diffs.length) await writeFile(reg.path, content, "utf8");
  }
  report(allDiffs, check);
  if (check && allDiffs.length) process.exit(1);
}
run().catch((e) => { console.error(e); process.exit(1); });
```

**Main-file resolution detail:**
- Epic: from the registry's Location cell (a dir path ending `/`), build `epic.{N}.{slug}.md` — the `{slug}` is the trailing path segment of Location. Simpler/robust: glob the Location dir for `epic.{N}.*.md` and pick the one **without** a dotted qualifier (`.review.`, `.qa.`, `.gate.`). Error if none.
- Task: `docs/tasks/` — find the dir matching `task.{ID}.*`, then its `task.{ID}.{slug}.md` main file (exclude `.plan.`/`.qa.`/`.gate.`/`.bug.`/`.dod.`/`.implementation.`/`.review.` variants). Error if the main file is missing.
- A missing source file must **throw with the row identity** ("epic 9 main file not found under …"), never be silently skipped.
- **Self-locating errors:** the pure `normalise*Status` helpers throw with only the bad value (they have no path context). The CLI must **catch and re-throw with the source filename** it just read — e.g. `catch (e) { throw new Error(\`${mainFile}: ${e.message}\`); }` — so a future unmapped token (the realized risk #2) names the exact file to fix, turning the next vocab drift into a one-line edit.

**`package.json` edits:**

```jsonc
"scripts": {
  "test": "node --experimental-strip-types --test \"src/**/*.spec.ts\" \"scripts/**/*.spec.ts\"",
  "sync-registry": "node --experimental-strip-types scripts/sync-registry.ts",
  // dev / build / start unchanged
}
```

> The `test` glob change is the only edit to an existing script. It strictly *adds* discovery of `scripts/` specs; all `src/**` matches are unchanged. If task.6 is being developed concurrently, coordinate this one-line glob edit to avoid a conflict (both tasks touch `package.json` scripts).

### Phase 3 — CI drift gate + docs

**Files:** `.github/workflows/ci.yml` (task.6's file), `AGENTS.md`, `README.md`

- Add, after the `lint`/`typecheck` steps in `ci.yml`:

```yaml
      - name: Registry drift check
        run: npm run sync-registry -- --check
```

  (No secrets/network needed — safe in the per-PR job.)
- `AGENTS.md`: in the pre-PR sequence, add "`npm run sync-registry` (regenerates epic/task registry Status from frontmatter; CI fails on drift)".
- `README.md`: one line in the contributing/verification section pointing at the script.

### Phase 4 — Verify

- `npm run sync-registry -- --check` on a post-task.4 tree → exit 0.
- Scratch test: flip `status:` in one epic main file and one task main file → `--check` exits 1 naming exactly those two cells → `--write` fixes them → `git diff` shows only those Status cells → `--check` exits 0. **Revert the scratch edits.**
- `npm test` (now includes `scripts/registry-sync.spec.ts`) green; `npm run typecheck` (`tsc --noEmit`) clean.
- `git diff --stat` after a real `--write`: only `epic-registry.md` / `task-registry.md`, Status column only.

## Testing Approach

- **Unit (primary):** pure helpers in `scripts/registry-sync.spec.ts` via `node --test` — fast, no fs, no network. This is where correctness lives (parsing, normalization, Status-only mutation, idempotence).
- **Integration (manual / harness-style):** the CLI round-trip against the real registries in a throwaway commit (above). No automated integration spec is required — the CLI is a thin shell over the unit-tested helpers; keep its own logic minimal so the pure tests carry the weight.
- **Guard rails:** assert byte-identity of non-Status content in the reconcile spec; assert the CLI throws (non-zero) on a missing main file and on an unmapped status, so a silent mislabel is impossible.
