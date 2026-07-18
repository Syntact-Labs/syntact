---
id: task.3.plan
title: "Implementation Plan: QA bug-report artifact parity"
type: plan
task-ref: task.3.qa-bug-report-artifacts.md
---

# Implementation Plan: QA bug-report artifact parity

> Requirements and success criteria: [task.3.qa-bug-report-artifacts.md](task.3.qa-bug-report-artifacts.md)

## Overview

Add a pure, strip-types-safe `bug-report.ts` helper (mirroring `gate-file.ts` + `qa-cycle.ts`), then wire two deterministic side-effects into `qa-loop-body-step.ts` — **create/upsert** bug files after the gate, **inject** open bugs into the `qaFixAgent` prompt — and register `bug` in the Resume Artifact Contract (`artifacts.ts`). Idempotency is ID-keyed (an embedded marker per `top_issue.id`).

## Key Patterns and References

- **Pure helper + injectable I/O:** `gate-file.ts:16-46` — `FileWriter`/`DirReader` defaults over `node:fs`, overridden in specs. Copy this exactly.
- **Numbering scan:** `qa-cycle.ts:26-69` — `cycleRegex(epic, story, type)` + `Math.max(...nums)`. Extend the same shape to `type='bug'`, `ext='md'`.
- **Direct-from-step call:** `qa-loop-body-step.ts:128-136` (`writeGateFile` local wrapper) and `:478`/`:580` (call sites) — the step inlines `gateFileName` + `writeFileSync` (numbering by `cycleNum`); it does **not** call the pure `gate-file.ts` helper. The bug-report side-effect should follow the same *direct-from-step, no-`createTool`-wrapper* approach, but the helper it calls (`bug-report.ts`) should be shaped like the **pure** `gate-file.ts` (injectable I/O, scan-based numbering) so it is spec-testable.
- **Prompt-append parity:** `qa-loop-body-step.ts:501-510` — the existing `answersBlock` shows the exact "append a block only when non-empty" idiom to copy for `bugBlock`.
- **Strip-types constraint:** project memory `test-runner-strip-types-constraints` — keep `bug-report.ts` free of `@mastra/core`; import only `node:*` and the `QaGate`/`topIssue` *type* from `qa-gate-output.ts` (zod-only, loads fine, as `gate-file.ts` already does).
- **Types:** `qa-gate-output.ts:18-24` (`topIssue`: `id`, `severity ∈ {low,medium,high}`, `finding`, `suggested_action`, `suggested_owner`), `:61` (`QaGate`).
- **Bug-report format:** documented inline in `.claude/skills/qa-story/SKILL.md:1448-1470` (no `docs/templates/bug-report-template.md` exists — embed the format).
- **Consumer contract:** `.claude/skills/qa-fix/SKILL.md:71-73` (load `story.{epic}.{story}.bug.*.md`), `:386-387` (only New/Reopened).
- **ADR 0001:** invariant 2 (file I/O is the step's, agents stay pure) + invariant 4 (idempotent on re-entry).

## Phase-by-Phase Implementation Guide

### Phase 1: Pure `bug-report.ts` helper

**Files to create:** `src/mastra/tools/develop-story/bug-report.ts`, `src/mastra/tools/develop-story/bug-report.spec.ts`

**Exact shape** (mirror `gate-file.ts` / `qa-cycle.ts`):

```ts
import path from 'node:path';
import fs from 'node:fs';
import type { QaGate } from '../../agents/develop-story/qa-gate-output.ts';

export type DirReader = (dir: string) => string[];
export type FileWriter = (file: string, contents: string) => void;
export type Now = () => Date;

const defaultDirReader: DirReader = (dir) => { try { return fs.readdirSync(dir); } catch { return []; } };
const defaultWriter: FileWriter = (file, contents) => fs.writeFileSync(file, contents, 'utf8');
const defaultNow: Now = () => new Date();

type Issue = QaGate['top_issues'][number]; // { id, severity, finding, suggested_action, suggested_owner }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ISSUE_MARKER = (id: string) => `<!-- qa-issue-id: ${id} -->`;

/** story.{epic}.{story}.bug.{num}.{slug}.md — captures {num}. Mirror qa-cycle.ts:cycleRegex. */
function bugRegex(epic: string, story: string): RegExp {
  return new RegExp(`^story\\.${escapeRe(epic)}\\.${escapeRe(story)}\\.bug\\.(\\d+)\\..+\\.md$`);
}

/** Highest existing bug number (0 when none). Numbers are never reused. */
export function bugCycleCount(opts: { storyDirAbs: string; epic: string; story: string; readDir?: DirReader }): number {
  const re = bugRegex(opts.epic, opts.story);
  const nums = (opts.readDir ?? defaultDirReader)(opts.storyDirAbs)
    .map((n) => re.exec(n)).filter(Boolean).map((m) => Number(m![1]));
  return nums.length ? Math.max(...nums) : 0;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 50);
}

// QA gate severity (low|medium|high) → bug-report Priority / Severity labels (SKILL.md:1448+).
const SEVERITY_MAP: Record<'high' | 'medium', { priority: string; severity: string }> = {
  high: { priority: 'High', severity: 'Major' },
  medium: { priority: 'Medium', severity: 'Minor' },
};

export function renderBugReport(opts: {
  epic: string; story: string; num: number; issue: Issue; now?: Now;
}): { fileName: string; contents: string } {
  const { epic, story, num, issue } = opts;
  const map = SEVERITY_MAP[issue.severity as 'high' | 'medium'];
  const slug = slugify(`${issue.id}-${issue.finding}`);
  const fileName = `story.${epic}.${story}.bug.${num}.${slug}.md`;
  const date = (opts.now ?? defaultNow)().toISOString().slice(0, 10);
  const contents =
`${ISSUE_MARKER(issue.id)}
**Bug ID**: story.${epic}.${story}.bug.${num}.${slug}
**Related Story**: story.${epic}.${story}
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

/** ID-keyed upsert: HIGH/MEDIUM only; existing marker → overwrite in place; else next number. */
export function upsertBugReports(opts: {
  storyDirAbs: string; epic: string; story: string; issues: Issue[];
  now?: Now; readDir?: DirReader; writer?: FileWriter; readFile?: (f: string) => string;
}): { created: string[]; updated: string[] } {
  const readDir = opts.readDir ?? defaultDirReader;
  const writer = opts.writer ?? defaultWriter;
  const readFile = opts.readFile ?? ((f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } });
  const names = readDir(opts.storyDirAbs).filter((n) => bugRegex(opts.epic, opts.story).test(n));
  // Map existing files by their embedded marker id.
  const byId = new Map<string, string>();
  for (const n of names) {
    const m = /qa-issue-id:\s*(\S+)\s*-->/.exec(readFile(path.join(opts.storyDirAbs, n)));
    if (m) byId.set(m[1], n);
  }
  let next = bugCycleCount({ storyDirAbs: opts.storyDirAbs, epic: opts.epic, story: opts.story, readDir });
  const created: string[] = [], updated: string[] = [];
  for (const issue of opts.issues) {
    if (issue.severity !== 'high' && issue.severity !== 'medium') continue; // LOW → QA report only
    const existing = byId.get(issue.id);
    if (existing) {
      // Re-render with the SAME number parsed from the existing name → overwrite in place (no new number).
      const num = Number(bugRegex(opts.epic, opts.story).exec(existing)![1]);
      const { contents } = renderBugReport({ ...opts, num, issue });
      writer(path.join(opts.storyDirAbs, existing), contents);
      updated.push(existing);
    } else {
      next += 1;
      const { fileName, contents } = renderBugReport({ ...opts, num: next, issue });
      writer(path.join(opts.storyDirAbs, fileName), contents);
      byId.set(issue.id, fileName);
      created.push(fileName);
    }
  }
  return { created, updated };
}

/** Contents of open (New/Reopened) bug files for the qaFixAgent prompt. */
export function openBugReports(opts: {
  storyDirAbs: string; epic: string; story: string; readDir?: DirReader; readFile?: (f: string) => string;
}): string[] {
  const readDir = opts.readDir ?? defaultDirReader;
  const readFile = opts.readFile ?? ((f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } });
  return readDir(opts.storyDirAbs)
    .filter((n) => bugRegex(opts.epic, opts.story).test(n))
    .map((n) => readFile(path.join(opts.storyDirAbs, n)))
    .filter((c) => /\*\*Status\*\*:\s*(🆕 New|♻️ Reopened|Reopened)/.test(c)); // anchor to the Status line; group the alternation
}
```

**Spec cases** (`bug-report.spec.ts`, injecting `readDir`/`writer`/`readFile`/`now`):
- `bugCycleCount`: `[]` → 0; `['story.9.4.bug.1.x.md','story.9.4.bug.3.y.md']` → 3.
- `upsertBugReports`: `[high, medium, low]` → 2 created (low skipped); names match `bugRegex`.
- **Idempotency:** seed one file with marker `SEC-1`; upsert `[SEC-1(high)]` → `updated:[that file]`, `created:[]`, number unchanged. Then upsert `[SEC-1, PERF-2]` → `PERF-2` is `.bug.{prev+1}`.
- `renderBugReport`: marker present; `SEVERITY_MAP` correct; slug ≤ 50 chars, deterministic.
- `openBugReports`: New included, a Closed-status file excluded.

### Phase 2: Create-after-gate wiring

**File:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

Import the helper near the other tool imports (~line 9):

```ts
import { upsertBugReports, openBugReports } from '../../../tools/develop-story/bug-report';
```

Inside `execute`, in the `if (!skipToCommit) { ... }` block, **after** Step 3 sets `gate` and **before** the Step 5 exit check (around line 456-474), add:

```ts
// Task 3 (F2) — deterministic bug-report side-effect (ADR 0001 inv. 2). ID-keyed upsert so the
// per-cycle re-review / resume re-entry updates one file per issue id rather than duplicating
// (inv. 4). HIGH/MEDIUM only; LOW stays in the gate/QA report. WAIVED-with-issues still documents.
upsertBugReports({ storyDirAbs, epic: epicId, story: storyId, issues: gate.top_issues });
```

> Placement note: it sits inside `!skipToCommit`, so a qa-fix *resume* (which jumps to commit) does not re-create. It runs before the Step 5 `isQaGateExit` return so a WAIVED exit with non-empty `top_issues` still writes bugs.

### Phase 3: Inject-before-fix wiring

**File:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

At Step 8, extend the existing `answersBlock` pattern (lines 500-510):

```ts
const sortedIssues = prioritizeIssues(gate.top_issues, gate.nfr_validation);
const answersBlock = resolved.qaClarificationAnswers?.length ? /* unchanged */ : '';
// Task 3 — inject open bug reports (qa-fix input contract #4; only New/Reopened, SKILL.md:386-387).
const openBugs = openBugReports({ storyDirAbs, epic: epicId, story: storyId });
const bugBlock = openBugs.length
  ? `\n## Open Bug Reports\n${openBugs.join('\n\n---\n\n')}\n`
  : '';
const fixResult = await qaFixAgent.generate(
  `Apply fixes for the QA gate '${gate.gate}' (cycle ${cycleNum}). ` +
    `Address these dev-owned issues in priority order:\n` +
    `${sortedIssues.map((i) => `- [${i.severity}] ${i.id}: ${i.finding} → ${i.suggested_action}`).join('\n')}` +
    `\n\n${storyText}${answersBlock}${bugBlock}`,
  { requestContext, structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true } },
);
```

Empty `openBugs` ⇒ `bugBlock === ''` ⇒ prompt byte-identical to HEAD.

### Phase 4: Resume Artifact Contract

**Files:** `src/mastra/tools/develop-story/artifacts.ts`, `src/mastra/tools/develop-story/artifact-verification-tool.ts`, `src/mastra/tools/develop-story/artifacts.spec.ts`

```ts
export type ArtifactType = 'review' | 'qa' | 'gate' | 'dod' | 'bug';   // + bug

const TYPE_EXT: Record<ArtifactType, string> = {
  review: 'md', qa: 'md', gate: 'yml', dod: 'md', bug: 'md',           // + bug
};

export interface ArtifactReport {
  review: ArtifactSignal; qa: ArtifactSignal; gate: ArtifactSignal; dod: ArtifactSignal;
  bug: ArtifactSignal;                                                  // + bug
}
```

In `verifyArtifacts()` add the `bug` scan exactly like the others (`bug: signalFor('bug')` in the returned object) — confirmed: the function returns an explicitly enumerated `{ review, qa, gate, dod }` object (`artifacts.ts:78+`), so `bug` must be added there.

**Consumer chain — REQUIRED edit, not just a check:** `verifyArtifacts` → `artifactVerificationTool` → the summary string the calling step injects into `resumeDetectorAgent`. `artifact-verification-tool.ts` `outputSchema.artifacts` enumerates `review/qa/gate/dod` explicitly (lines 25-30), so zod **strips** any `bug` field `verifyArtifacts` returns unless you add `bug: artifactSignalSchema` there. Edit `artifact-verification-tool.ts`:
```ts
outputSchema: z.object({
  storyDir: z.string()...,
  artifacts: z.object({
    review: artifactSignalSchema, qa: artifactSignalSchema,
    gate: artifactSignalSchema, dod: artifactSignalSchema,
    bug: artifactSignalSchema,   // + bug
  }),
}),
```
Also update the tool `description` string (`"...review/qa/gate/dod..."` → include `bug`). The `resumeDetectorAgent` itself is unchanged — it reasons over whatever summary it receives.

**Spec (`artifacts.spec.ts`):** add a case asserting `verifyArtifacts` reports `bug` count/latest/files from a seeded dir, and `exists:false` when absent.

## Testing Approach

- **Unit:** `npm test` runs `bug-report.spec.ts` + the extended `artifacts.spec.ts` under `node --experimental-strip-types`. All I/O injected — no real fs.
- **Harness:** extend an existing QA-cycle harness (under `src/mastra/workspace/develop-story/*.harness.ts`) to seed a CONCERNS gate with one HIGH issue, run two cycles, and assert: (1) exactly one `.bug.1.*.md` after cycle 1, (2) still one after cycle 2 (same id), (3) cycle-2 `qaFixAgent` prompt contains the bug contents. If no QA-cycle harness exists, add a focused one.
- **Resume:** run the resume harness over the seeded story; assert the resume-detector summary lists the bug artifact.
- **Regression:** the full existing suite (52 specs + harnesses) green unchanged — the proof that the additive change is behaviour-preserving when no HIGH/MEDIUM issues exist.
