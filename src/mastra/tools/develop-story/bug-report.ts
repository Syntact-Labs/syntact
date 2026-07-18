import path from 'node:path';
import fs from 'node:fs';
import type { QaGate } from '../../agents/shared/qa-gate-output.ts';
import { buildWorkItemStem, type WorkItemKind } from '../../agents/shared/work-item-stem.ts';

/**
 * Pure, `@mastra/core`-free bug-report side-effect helper for the develop-story QA loop (Task 3 / F2).
 *
 * Mirrors the pure `gate-file.ts` shape: injectable `DirReader`/`FileWriter`/`Now` defaults over
 * `node:fs`, overridden in specs, and imports only `zod`-free `node:*` + the `QaGate` *type* (with a
 * `.ts` extension) so it loads under the configured test runner (`node --experimental-strip-types`).
 * The step calls these functions directly — no `createTool` wrapper (ADR 0001: file I/O is the step's,
 * agents stay pure reasoning nodes).
 * [Source: project memory — test-runner-strip-types-constraints; gate-file.ts pattern]
 *
 * Bug numbering is scan-based + ID-keyed (NOT cycle-keyed like the gate): each bug file embeds a
 * `<!-- qa-issue-id: {id} -->` marker, so a re-surfaced issue updates one file in place rather than
 * allocating a new number on every cycle / resume re-entry (ADR 0001 invariant 4 — idempotent on
 * re-entry). Only HIGH/MEDIUM `top_issues` produce bug files; LOW stays in the gate/QA report.
 */

/** Injectable directory reader — default over node:fs; spec overrides with a fixed list. */
export type DirReader = (dir: string) => string[];
/** Injectable writer — default over node:fs; spec overrides to capture the written contents. */
export type FileWriter = (file: string, contents: string) => void;
/** Injectable file reader — default over node:fs; spec overrides to seed marker contents. */
export type FileReader = (file: string) => string;
/** Injectable clock — default `new Date()`; spec overrides for a deterministic Created date. */
export type Now = () => Date;

const defaultDirReader: DirReader = (dir) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};
const defaultWriter: FileWriter = (file, contents) => fs.writeFileSync(file, contents, 'utf8');
const defaultReadFile: FileReader = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};
const defaultNow: Now = () => new Date();

/** A single QA gate finding: `{ id, severity, finding, suggested_action, suggested_owner }`. */
type Issue = QaGate['top_issues'][number];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ISSUE_MARKER = (id: string) => `<!-- qa-issue-id: ${id} -->`;

/**
 * `{stem}.bug.{num}.{slug}.md` — captures {num}, anchored to the kind-aware stem (`task.{id}` or
 * `story.{epic}.{story}`). task.44: a story-anchored `^story\.` regex would mis-scan/mis-number a task
 * run's `task.{id}.bug.*` files, so the prefix is built from `buildWorkItemStem`. Mirror qa-cycle.ts:cycleRegex.
 */
function bugRegex(opts: { kind?: WorkItemKind; epic: string; story: string }): RegExp {
  const stem = buildWorkItemStem({
    kind: opts.kind,
    epicId: opts.epic,
    storyId: opts.story,
    workItemId: opts.story,
  });
  return new RegExp(`^${escapeRe(stem)}\\.bug\\.(\\d+)\\..+\\.md$`);
}

/** Highest existing bug number (0 when none). Numbers are never reused. */
export function bugCycleCount(opts: {
  storyDirAbs: string;
  kind?: WorkItemKind;
  epic: string;
  story: string;
  readDir?: DirReader;
}): number {
  const re = bugRegex(opts);
  const nums = (opts.readDir ?? defaultDirReader)(opts.storyDirAbs)
    .map((n) => re.exec(n))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : 0;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 50)
    .replace(/-$/, '');
}

// QA gate severity (low|medium|high) → bug-report Priority / Severity labels.
// [Source: .claude/skills/qa-story/SKILL.md bug-report format]
const SEVERITY_MAP: Record<'high' | 'medium', { priority: string; severity: string }> = {
  high: { priority: 'High', severity: 'Major' },
  medium: { priority: 'Medium', severity: 'Minor' },
};

/** Render a bug-report markdown file (name + contents) for one HIGH/MEDIUM gate issue. */
export function renderBugReport(opts: {
  kind?: WorkItemKind;
  epic: string;
  story: string;
  num: number;
  issue: Issue;
  now?: Now;
}): { fileName: string; contents: string } {
  const { kind, epic, story, num, issue } = opts;
  const map = SEVERITY_MAP[issue.severity as 'high' | 'medium'];
  const slug = slugify(`${issue.id}-${issue.finding}`);
  // task.44 — kind-aware stem so a task bug file is `task.{id}.bug.*` (was `story..{id}.bug.*`).
  const stem = buildWorkItemStem({ kind, epicId: epic, storyId: story, workItemId: story });
  const resolvedKind: WorkItemKind = kind ?? (epic ? 'story' : 'task');
  const relatedLabel = resolvedKind === 'task' ? 'Related Task' : 'Related Story';
  const fileName = `${stem}.bug.${num}.${slug}.md`;
  const date = (opts.now ?? defaultNow)().toISOString().slice(0, 10);
  const contents = `${ISSUE_MARKER(issue.id)}
**Bug ID**: ${stem}.bug.${num}.${slug}
**${relatedLabel}**: ${stem}
**Status**: 🆕 New
**Priority**: ${map.priority}
**Severity**: ${map.severity}
**Created**: ${date}
**Assigned To**: unassigned
**QA Engineer**: QA Story Agent

## Bug Description

**Summary**: ${issue.finding}

**Expected Behavior**: Resolved per: ${issue.suggested_action}

**Actual Behavior**: ${issue.finding}

## Source

- Gate issue id: \`${issue.id}\`
- Severity: ${issue.severity}
- Suggested owner: ${issue.suggested_owner}
`;
  return { fileName, contents };
}

/**
 * ID-keyed upsert for HIGH/MEDIUM `top_issues`: an existing file whose embedded marker matches the
 * issue id is overwritten in place (same number — no duplicate); otherwise the next sequential number
 * is allocated. LOW issues are skipped (gate/QA report only). Idempotent on re-entry (ADR 0001 inv. 4).
 */
export function upsertBugReports(opts: {
  storyDirAbs: string;
  kind?: WorkItemKind;
  epic: string;
  story: string;
  issues: Issue[];
  now?: Now;
  readDir?: DirReader;
  writer?: FileWriter;
  readFile?: FileReader;
}): { created: string[]; updated: string[] } {
  const readDir = opts.readDir ?? defaultDirReader;
  const writer = opts.writer ?? defaultWriter;
  const readFile = opts.readFile ?? defaultReadFile;
  const re = bugRegex({ kind: opts.kind, epic: opts.epic, story: opts.story });
  const names = readDir(opts.storyDirAbs).filter((n) => re.test(n));
  // Map existing files by their embedded marker id.
  const byId = new Map<string, string>();
  for (const n of names) {
    const m = /qa-issue-id:\s*(\S+)\s*-->/.exec(readFile(path.join(opts.storyDirAbs, n)));
    if (m) byId.set(m[1], n);
  }
  let next = bugCycleCount({
    storyDirAbs: opts.storyDirAbs,
    kind: opts.kind,
    epic: opts.epic,
    story: opts.story,
    readDir,
  });
  const created: string[] = [];
  const updated: string[] = [];
  for (const issue of opts.issues) {
    if (issue.severity !== 'high' && issue.severity !== 'medium') continue; // LOW → gate/QA report only
    const existing = byId.get(issue.id);
    if (existing) {
      // Re-render with the SAME number parsed from the existing name → overwrite in place (no new number).
      const num = Number(re.exec(existing)![1]);
      const { contents } = renderBugReport({
        kind: opts.kind,
        epic: opts.epic,
        story: opts.story,
        num,
        issue,
        now: opts.now,
      });
      writer(path.join(opts.storyDirAbs, existing), contents);
      updated.push(existing);
    } else {
      next += 1;
      const { fileName, contents } = renderBugReport({
        kind: opts.kind,
        epic: opts.epic,
        story: opts.story,
        num: next,
        issue,
        now: opts.now,
      });
      writer(path.join(opts.storyDirAbs, fileName), contents);
      byId.set(issue.id, fileName);
      created.push(fileName);
    }
  }
  return { created, updated };
}

/**
 * Contents of open (New/Reopened) bug files for the `qaFixAgent` prompt — the qa-fix skill contract
 * loads only New/Reopened bugs as fix input (qa-fix SKILL.md:386-387). Closed bugs are excluded.
 */
export function openBugReports(opts: {
  storyDirAbs: string;
  kind?: WorkItemKind;
  epic: string;
  story: string;
  readDir?: DirReader;
  readFile?: FileReader;
}): string[] {
  const readDir = opts.readDir ?? defaultDirReader;
  const readFile = opts.readFile ?? defaultReadFile;
  const re = bugRegex({ kind: opts.kind, epic: opts.epic, story: opts.story });
  return readDir(opts.storyDirAbs)
    .filter((n) => re.test(n))
    .map((n) => readFile(path.join(opts.storyDirAbs, n)))
    .filter((c) => /\*\*Status\*\*:\s*(🆕 New|♻️ Reopened|Reopened)/.test(c));
}
