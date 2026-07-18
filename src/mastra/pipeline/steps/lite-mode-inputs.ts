/**
 * Pure, `@mastra/core`-free work-item-doc parsers for the FR3 lite-mode conditions (Story 12.3) and
 * the FR17 traceability-mapper gate signals (Story 10.5; Task 14).
 *
 * Derives `riskLevel`, `taskCount`, `moduleCount`, and the AC/SC gate signals from the raw resolved
 * work-item markdown so the `createStep` wrapper (`detect-lite-mode-step.ts`) can feed them into
 * `decideLiteMode` / `shouldRunTraceabilityMapper`. Imports nothing from `@mastra/core` and does no fs
 * of its own — the wrapper supplies `node:fs`, specs pass synthetic content — so this module loads
 * under `node --experimental-strip-types`.
 * Mirrors the injectable-`FileReader` pattern from `src/mastra/tools/develop-story/story-status.ts`.
 *
 * Dual vocabulary (Task 14): each section parser recognises BOTH the develop-story headings and the
 * develop-task headings, so the develop-task pipeline classifies and gates on the same FR3 / FR17
 * rules as develop-story. The `pipelines/` → `pipeline/` layering is one-way, so the task heading
 * strings are encoded here as local regex alternation — never imported from `taskDescriptor`. The
 * develop-story path stays byte-equivalent: the story heading/matcher is always tried first and
 * matches exactly as before; task vocabulary is purely additive.
 * [Source: project memory — test-runner-strip-types-constraints; story-status.ts:10-13; task.14 plan]
 */
import type { LiteModeInputs } from './detect-lite-mode';

/** Injectable file reader — the wrapper supplies `node:fs`; specs override with a fixed string. */
export type FileReader = (file: string) => string;

// ── risk_level ──────────────────────────────────────────────────────────────
/**
 * Read the `risk_level:` frontmatter field (quoted or unquoted), lowercased. Absent → `undefined`
 * (which the FR3 rule treats as a pass).
 */
export function parseRiskLevel(content: string): string | undefined {
  const m = content.match(/^\s*risk_level:\s*["']?([A-Za-z]+)["']?\s*$/m);
  return m ? m[1].toLowerCase() : undefined;
}

// ── top-level Task / phase count ─────────────────────────────────────────────
/**
 * Count top-level work items, recognising either work-item vocabulary. The leading `- ` anchor matches
 * only top-level items — indented `  - [ ]` subtasks/sub-items are excluded in both branches.
 *
 * - **story** `## Tasks / Subtasks`: count `- [ ] **Task N** …` rows via the `Task\b` matcher. This
 *   branch is byte-equivalent to the pre-Task-14 behaviour — it must NOT be relaxed to a bare checkbox,
 *   or a story with a non-`Task` top-level checkbox would gain phantom task counts.
 * - **task** `## [N.] Progress Tracking`: count bare top-level `- [ ]` / `- [x]` rows (phases). Task
 *   progress rows are written `- [ ] Phase N …`, with no `Task` keyword, so they need the bare matcher.
 *
 * The story section is tried first; the task section is only consulted when no story section exists, so
 * the two vocabularies never collide. An optional `N.` numeric heading prefix is tolerated in both.
 */
export function parseTaskCount(content: string): number {
  const storySection = sliceSection(content, /^##\s+(?:\d+\.\s+)?tasks\s*\/\s*subtasks\s*$/im);
  if (storySection) {
    // unchanged story matcher: top-level `- [ ] **Task N** …` rows only (byte-equivalent).
    return storySection.match(/^- \[[ xX]\]\s+\*?\*?Task\b/gm)?.length ?? 0;
  }
  const taskSection = sliceSection(content, /^##\s+(?:\d+\.\s+)?progress tracking\s*$/im);
  if (!taskSection) return 0;
  // task rows are `- [ ] Phase N …` — count top-level checkboxes (no `Task` keyword anchor).
  return taskSection.match(/^- \[[ xX]\]\s+/gm)?.length ?? 0;
}

// ── module breadth ───────────────────────────────────────────────────────────
// Recognized roots in priority order: monorepo `apps|packages|libs/<name>` (2-segment), then the
// 3-segment `src/<area>/<sub>` (so `src/mastra/workflows` and `src/mastra/tools` are DISTINCT roots),
// falling back to a 2-segment `src/<area>` only for shorter paths.
const MODULE_PREFIXES = [
  /^(apps\/[^/]+)/,
  /^(packages\/[^/]+)/,
  /^(libs\/[^/]+)/,
  /^(src\/[^/]+\/[^/]+)/,
  /^(src\/[^/]+)/,
];

/** Map a source path to its module root via the recognized prefixes; fall back to the path itself. */
export function moduleRoot(path: string): string {
  const p = path.replace(/^\.?\//, '');
  for (const re of MODULE_PREFIXES) {
    const m = p.match(re);
    if (m) return m[1];
  }
  return p; // fallback: the path itself counts as its own module
}

/**
 * Count distinct module roots referenced by the work item's file-listing section, recognising either
 * vocabulary:
 * - **story** Dev-Notes **`### File Locations`** subsection (sliced at the next `###` OR `##` so it
 *   does not bleed into sibling Dev-Notes subsections and inflate the count, review #1).
 * - **task** **`## [N.] Files Summary`** level-2 section (used only when no `### File Locations`
 *   subsection exists), which lists the touched files in backticked paths.
 *
 * No matching section or no paths → `1` (single, in-scope) so absence never forces `standard`. The
 * story subsection is tried first, keeping the develop-story path byte-equivalent.
 */
export function parseModuleCount(content: string): number {
  const section =
    sliceSubsection(content, /^###\s+file locations\s*$/im) ??
    sliceSection(content, /^##\s+(?:\d+\.\s+)?files summary\s*$/im);
  if (!section) return 1;
  const paths = [...section.matchAll(/`([^`]+\.[a-z]{1,4})`/gi)]
    .map((m) => m[1])
    .filter((s) => s.includes('/'));
  if (paths.length === 0) return 1;
  const roots = new Set(paths.map(moduleRoot));
  return roots.size;
}

// ── AC/SC gate signals (FR17 traceability mapper) ────────────────────────────
/**
 * Parse the work item's criteria section into the FR17 traceability-mapper gate signals, recognising
 * either vocabulary. Extracted from `detect-lite-mode-step.ts` so it is pure/import-free and can be
 * unit-tested under `node --experimental-strip-types` (the step wrapper imports `@mastra/core` and
 * cannot have a spec). [Source: task.14 plan Phase 2; test-runner-strip-types-constraints]
 *
 * - Header: `## [N.] Acceptance Criteria` (story) OR `## [N.] Success Criteria …` (task). The optional
 *   `N.` prefix tolerates `## 9. Success Criteria`; the trailing `.*` (via `\b.*$`) lets
 *   `## Success Criteria Verification` match while the leading `##` anchor keeps it a level-2 heading.
 * - Items: counts BOTH numbered (`1.`) items (stories) AND checkbox (`- [ ]` / `- [x]`) items (tasks),
 *   so a task's checkbox-style criteria are no longer invisible to the count.
 *
 * Byte-equivalent for stories: a `## Acceptance Criteria` section with numbered items has no top-level
 * checkboxes, so `checkboxes = 0` and `acCount` equals the prior numbered-only count.
 */
export function parseSuccessCriteria(content: string): {
  hasSuccessCriteriaTable: boolean;
  acCount: number;
} {
  const section = sliceSection(
    content,
    /^##\s+(?:\d+\.\s+)?(?:acceptance|success) criteria\b.*$/im,
  );
  if (section === undefined) return { hasSuccessCriteriaTable: false, acCount: 0 };
  const numbered = section.match(/^\d+\.\s/gm)?.length ?? 0;
  const checkboxes = section.match(/^- \[[ xX]\]\s/gm)?.length ?? 0;
  const acCount = numbered + checkboxes;
  return { hasSuccessCriteriaTable: acCount >= 1, acCount };
}

// ── helpers ──────────────────────────────────────────────────────────────────
/** Slice from `header` to the next level-2 (`##`) heading — for level-2 sections (e.g. Tasks). */
function sliceSection(content: string, header: RegExp): string | undefined {
  const m = content.match(header);
  if (!m) return undefined;
  // Anchor on the regex match position (`m.index`), NOT `indexOf(m[0])`: the heading text can appear
  // earlier as inline prose (e.g. a doc that mentions `## Progress Tracking` in a backtick), and
  // `indexOf` would mis-anchor the slice onto that prose mention and count 0 items. (task.16 / M3 fix)
  const start = (m.index ?? content.indexOf(m[0])) + m[0].length;
  const rest = content.slice(start);
  const next = rest.match(/^##\s/m);
  return next ? rest.slice(0, next.index) : rest;
}

/** Like `sliceSection` but stops at the next `##` OR `###` — for level-3 subsections (File Locations). */
function sliceSubsection(content: string, header: RegExp): string | undefined {
  const m = content.match(header);
  if (!m) return undefined;
  // Anchor on the regex match position (`m.index`), NOT `indexOf(m[0])`: the heading text can appear
  // earlier as inline prose (e.g. a doc that mentions `## Progress Tracking` in a backtick), and
  // `indexOf` would mis-anchor the slice onto that prose mention and count 0 items. (task.16 / M3 fix)
  const start = (m.index ?? content.indexOf(m[0])) + m[0].length;
  const rest = content.slice(start);
  const next = rest.match(/^#{2,3}\s/m);
  return next ? rest.slice(0, next.index) : rest;
}

/**
 * Derive all three FR3 inputs from the raw story markdown in a single pass. The wrapper passes the
 * content it already read; `readFile`/`storyFileAbs` are accepted for parity with the
 * injectable-`FileReader` pattern when a caller prefers to delegate the read.
 */
export function parseLiteModeInputs(
  content: string,
  opts?: { storyFileAbs?: string; readFile?: FileReader },
): LiteModeInputs {
  const text =
    opts?.storyFileAbs !== undefined && opts.readFile !== undefined
      ? opts.readFile(opts.storyFileAbs)
      : content;
  return {
    riskLevel: parseRiskLevel(text),
    taskCount: parseTaskCount(text),
    moduleCount: parseModuleCount(text),
  };
}
