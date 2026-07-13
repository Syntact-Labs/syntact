// Registry-sync CLI (thin shell over the pure helpers in ./registry-sync.ts).
//
//   node --experimental-strip-types scripts/sync-registry.ts            # --write (default)
//   node --experimental-strip-types scripts/sync-registry.ts --check    # CI gate
//
// --write : regenerate the Status column of BOTH registries
//           (docs/development/epic-registry.md, docs/tasks/task-registry.md)
//           from each work item's own frontmatter, saving the files. Does NOT
//           touch the remediation plan.
// --check : report drift for the two registries AND the remediation plan; write
//           nothing; exit 1 if any drift is found.
//
// Frontmatter is the single source of truth; the registries are derived views.
// This file owns all fs I/O so the helper module stays type-strip-safe.

import type { Dirent } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  type CellDiff,
  type StatusBucket,
  checkPlanDrift,
  extractPlanRows,
  normaliseEpicStatus,
  normaliseTaskStatus,
  parseFrontmatterStatus,
  reconcileStatusColumn,
  statusBucket,
  statusColumnIndex,
} from './registry-sync.ts';

const REPO = process.cwd();
const DOCS = join(REPO, 'docs');
const EPIC_REGISTRY = join(DOCS, 'development/epic-registry.md');
const TASK_REGISTRY = join(DOCS, 'tasks/task-registry.md');
const PLAN = join(DOCS, 'development/pipeline-review-remediation-plan.md');

/** Recursively list every `.md` file under a root directory. */
async function listMarkdown(root: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string): Promise<void> {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) await walk(full);
      else if (e.name.endsWith('.md')) out.push(full);
    }
  }
  await walk(root);
  return out;
}

/** First file whose basename matches `re` (main files only — no dotted siblings
 *  since the slug pattern `[a-z0-9-]+` excludes `.review.`/`.qa.`/`.plan.` etc.). */
const findMain = (allMd: string[], re: RegExp): string | undefined =>
  allMd.find((p) => re.test(basename(p)));

/** Inner-cell rows of the first Status-bearing pipe table in `md`. */
function tableDataRows(md: string): string[][] {
  const rows: string[][] = [];
  let inTable = false;
  for (const line of md.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('|')) {
      if (inTable) break; // table ended
      continue;
    }
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (!inTable) {
      if (cells.includes('Status')) inTable = true;
      continue; // header row
    }
    if (/^[|\s:-]+$/.test(t) && t.includes('-')) continue; // separator
    rows.push(cells);
  }
  return rows;
}

/** Resolve a registry/plan key to its source-of-truth main file. */
function resolveKeyFile(key: string, allMd: string[]): string | undefined {
  const epic = key.match(/^epic\.(\d+)$/);
  if (epic) return findMain(allMd, new RegExp(`^epic\\.${epic[1]}\\.[a-z0-9-]+\\.md$`));
  const task = key.match(/^task\.(\d+)$/);
  if (task) return findMain(allMd, new RegExp(`^task\\.${task[1]}\\.[a-z0-9-]+\\.md$`));
  const story = key.match(/^story\.(\d+\.\d+(?:\.\d+)?)$/);
  if (story) {
    const esc = story[1].replace(/\./g, '\\.');
    return findMain(allMd, new RegExp(`^story\\.${esc}\\.[a-z0-9-]+\\.md$`));
  }
  // PRD aliases (task §3): prd.A → prd.pipeline-framework, prd.B → prd.develop-task-workflow.
  if (key === 'prd.A') {
    return (
      findMain(allMd, /^prd\.pipeline-framework\.md$/) ??
      findMain(allMd, /^prd\.pipeline-framework[.-].*\.md$/)
    );
  }
  if (key === 'prd.B') {
    return (
      findMain(allMd, /^prd\.develop-task-workflow\.md$/) ??
      findMain(allMd, /^prd\.develop-task-workflow[.-].*\.md$/)
    );
  }
  return undefined;
}

/** Read a main file's frontmatter status, throwing (with the filename) if absent. */
async function readStatus(file: string): Promise<string> {
  const raw = parseFrontmatterStatus(await readFile(file, 'utf8'));
  if (raw === null) throw new Error(`${file}: no \`status:\` in frontmatter`);
  return raw;
}

/** Build epic-number → display-label map by reading each epic's main file. */
async function resolveEpicStatuses(
  registryMd: string,
  allMd: string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const cells of tableDataRows(registryMd)) {
    const n = cells[0];
    const file = findMain(allMd, new RegExp(`^epic\\.${n}\\.[a-z0-9-]+\\.md$`));
    if (!file) throw new Error(`epic ${n}: main file epic.${n}.*.md not found under docs/`);
    const raw = await readStatus(file);
    try {
      out.set(n, normaliseEpicStatus(raw));
    } catch (e) {
      throw new Error(`${file}: ${(e as Error).message}`); // self-locating
    }
  }
  return out;
}

/** Build task-id → display-label map by reading each task's main file. */
async function resolveTaskStatuses(
  registryMd: string,
  allMd: string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const cells of tableDataRows(registryMd)) {
    const id = cells[0];
    const file = findMain(allMd, new RegExp(`^task\\.${id}\\.[a-z0-9-]+\\.md$`));
    if (!file) throw new Error(`task ${id}: main file task.${id}.*.md not found under docs/tasks/`);
    const raw = await readStatus(file);
    try {
      out.set(id, normaliseTaskStatus(raw));
    } catch (e) {
      throw new Error(`${file}: ${(e as Error).message}`); // self-locating
    }
  }
  return out;
}

interface RegistrySpec {
  label: string;
  keyLabel: string;
  path: string;
  resolve: (registryMd: string, allMd: string[]) => Promise<Map<string, string>>;
}

const REGISTRIES: RegistrySpec[] = [
  {
    label: 'epic-registry.md',
    keyLabel: 'epic',
    path: EPIC_REGISTRY,
    resolve: resolveEpicStatuses,
  },
  {
    label: 'task-registry.md',
    keyLabel: 'task',
    path: TASK_REGISTRY,
    resolve: resolveTaskStatuses,
  },
];

function printDiffs(spec: RegistrySpec, diffs: CellDiff[], check: boolean): void {
  if (!diffs.length) {
    console.log(`  ${spec.label}: in sync`);
    return;
  }
  console.log(`  ${spec.label}: ${diffs.length} cell(s) ${check ? 'DRIFTED' : 'updated'}`);
  for (const d of diffs) console.log(`    - ${spec.keyLabel} ${d.key}: ${d.from}  →  ${d.to}`);
}

async function run(): Promise<void> {
  const check = process.argv.includes('--check');
  const allMd = await listMarkdown(DOCS);
  let anyDrift = false;

  console.log(
    check ? 'Checking registry drift (read-only)…' : 'Reconciling registries from frontmatter…',
  );

  for (const spec of REGISTRIES) {
    const md = await readFile(spec.path, 'utf8');
    const statusByKey = await spec.resolve(md, allMd);
    const statusCol = statusColumnIndex(md);
    const { content, diffs } = reconcileStatusColumn(md, 0, statusCol, statusByKey);
    printDiffs(spec, diffs, check);
    if (diffs.length) anyDrift = true;
    if (!check && diffs.length) await writeFile(spec.path, content, 'utf8');
  }

  // Remediation-plan drift scan — check-only; never rewritten.
  if (check) {
    const planMd = await readFile(PLAN, 'utf8');
    const planKeys = [...new Set(extractPlanRows(planMd).map((r) => r.key))];
    const statusByKey = new Map<string, StatusBucket>();
    const unresolved: string[] = [];
    for (const key of planKeys) {
      const file = resolveKeyFile(key, allMd);
      if (!file) {
        unresolved.push(key);
        continue;
      }
      const raw = parseFrontmatterStatus(await readFile(file, 'utf8'));
      if (raw === null) {
        unresolved.push(key);
        continue;
      }
      try {
        statusByKey.set(key, statusBucket(raw));
      } catch (e) {
        throw new Error(`${file}: ${(e as Error).message}`);
      }
    }
    // The same key can appear in more than one plan table — report each once.
    const seenDrift = new Set<string>();
    const drift = checkPlanDrift(planMd, statusByKey).filter((d) => {
      const sig = `${d.key}:${d.planBucket}:${d.actualBucket}`;
      if (seenDrift.has(sig)) return false;
      seenDrift.add(sig);
      return true;
    });
    if (unresolved.length) {
      console.log(
        `  remediation-plan: ${unresolved.length} unresolved key(s) — warning, not a failure: ${unresolved.join(', ')}`,
      );
    }
    if (drift.length) {
      anyDrift = true;
      console.log(`  remediation-plan: ${drift.length} row(s) DRIFTED`);
      for (const d of drift)
        console.log(`    - ${d.key}: plan=${d.planBucket}  actual=${d.actualBucket}`);
    } else {
      console.log('  remediation-plan: in sync');
    }
  }

  if (check) {
    if (anyDrift) {
      console.error(
        '\n❌ Drift detected. Run `npm run sync-registry` to regenerate the registries; ' +
          'fix any remediation-plan rows by hand (the plan is never auto-written).',
      );
      process.exit(1);
    }
    console.log('\n✅ Registries and remediation plan are in sync.');
  } else {
    console.log(
      anyDrift
        ? '\n✅ Registries reconciled from frontmatter.'
        : '\n✅ Registries already in sync — nothing to write.',
    );
  }
}

run().catch((e: unknown) => {
  console.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
  process.exit(1);
});
