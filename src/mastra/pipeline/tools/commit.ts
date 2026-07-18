import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
// Runtime relative import: the shared credential scrubber (NFR8). Plain string→string with no
// imports of its own, so it type-strips cleanly and this module + its spec still run under
// `node --experimental-strip-types --test`.
import { scrub } from '../scrub.ts';
// Type-only — erased at runtime (provision.ts pattern), so type-stripping never resolves it.
import type { GitCredential } from '../tracker/auth/git-auth';

const execFileAsync = promisify(execFile);

// Kept runtime-light on purpose (node:test caveat): the git runner is INJECTED and the error class
// is defined locally; the only sibling resolved is the shared `scrub` helper above, so this module
// runs under type-stripping without pulling a provider runtime.
export class CommitToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommitToolError';
  }
}

/** Injectable git runner — returns stdout (needed for `git rev-parse HEAD`). Mirrors the
 *  stdout-returning runner in rematerialize-gate-step.ts, not provision.ts's void variant. */
export type GitRunner = (
  args: string[],
  cwd: string,
) => Promise<{ stdout: string; stderr: string }>;

export const defaultGitRunner: GitRunner = async (args, cwd) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

/** Default pathspec excluding the CR6 in-progress implementation report (`*.implementation.*.md`). */
const DEFAULT_REPORT_PATHSPEC = '*.implementation.*.md';

/** task.42 — vendored tooling trees that must never be swept into a work-item commit unless the item
 *  explicitly targets them. In the task.39 dogfood run a `prettier --write .` reformatted the tracked
 *  `.agents/**` tree and an un-scoped `git add -u` leaked 322 of those files into the PR. Scoped staging
 *  keeps them out structurally (the work-item scope never reaches them); these prefixes are the denylist
 *  for the under-scope drop guard — a tracked mod beneath them is an intentional skip, not a dropped
 *  deliverable, so it is not flagged. */
const VENDORED_PREFIXES = ['.agents', '.claude'] as const;

/** Lockfiles that a package manager regenerates as a SIDE EFFECT of a manifest change (`npm install`
 *  rewrites `package-lock.json`, `pnpm install` rewrites `pnpm-lock.yaml`, …). The implementing agent
 *  routinely records the manifest it edited (`package.json`) in `lastFilesModified` but NOT the lockfile
 *  it never opened — so a scoped stage drops the lockfile and the PR ships a manifest/lockfile mismatch
 *  that breaks `npm ci` (dogfood develop-task run, 2026-06-28). These basenames are auto-pulled into
 *  scope whenever their sibling manifest is in scope; see `lockfileCompanions`. */
const LOCKFILE_BASENAMES = [
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
] as const;

/** The manifest whose edit regenerates a lockfile. A lockfile is only an in-scope companion when the
 *  manifest in its OWN directory is explicitly in scope (so a monorepo's `apps/web/package-lock.json`
 *  follows `apps/web/package.json`, never a sibling package's). */
const MANIFEST_BASENAME = 'package.json';

/** Given a normalised (clone-relative, slash-trimmed) scope and the set of tracked modifications,
 *  return the lockfile paths that should join scope: a tracked-modified lockfile sitting in the same
 *  directory as a `package.json` that is itself in scope. Pure + deterministic — relies on the agent's
 *  manifest entry, not on the agent remembering the lockfile. Returns clone-relative paths already
 *  present in `trackedMods` (so a subsequent `git add -- <path>` never targets a non-existent file). */
export function lockfileCompanions(normScope: string[], trackedMods: string[]): string[] {
  const manifestDirs = new Set(
    normScope.filter((p) => path.basename(p) === MANIFEST_BASENAME).map((p) => path.dirname(p)),
  );
  if (manifestDirs.size === 0) return [];
  return trackedMods.filter(
    (p) =>
      (LOCKFILE_BASENAMES as readonly string[]).includes(path.basename(p)) &&
      manifestDirs.has(path.dirname(p)),
  );
}

/** Split git porcelain/name-only stdout into trimmed, non-empty path lines. */
function splitGitLines(stdout: string): string[] {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Split NUL-delimited git output (`-z`) into non-empty paths. Unlike {@link splitGitLines} this does NOT
 *  trim and does NOT split on newlines: `-z` output is exact and unquoted (git skips the `core.quotePath`
 *  C-quoting it would otherwise apply to non-ASCII/control-char names), and a filename may legitimately
 *  contain a leading/trailing space. Used everywhere an enumerated path is compared to scope or fed to
 *  `git add` (task.85 — a C-quoted path fatals `git add` and false-leaks the task.42 guard). */
function splitGitLinesNul(stdout: string): string[] {
  return stdout.split('\0').filter((p) => p.length > 0);
}

/** Normalise scope entries to a clone-relative, trailing-slash-free form (was inline in
 *  `reportOutOfScopeUntracked`, now shared). `scope` mixes an absolute `state.workItemDir`
 *  (`path.dirname` of an absolute doc path) with relative `lastFilesModified` entries; git pathspecs
 *  and `git status`/`git diff` output are clone-relative, so an absolute entry must be normalised
 *  before any pathspec/match or it never matches clone-relative git output. Empty results (an entry
 *  equal to `workingDir`) are dropped so they can never become an empty `''` pathspec. */
export function normaliseScope(scope: string[], workingDir: string): string[] {
  return scope
    .map((entry) =>
      (path.isAbsolute(entry) ? path.relative(workingDir, entry) : entry).replace(/\/+$/, ''),
    )
    .filter(Boolean);
}

/** A clone-relative path is within scope when it equals a (normalised) scope entry or sits beneath
 *  one (`<entry>/…`). Shared by scoped staging, the bidirectional guard, and the untracked observer. */
function isWithinScope(p: string, normScope: string[]): boolean {
  return normScope.some((entry) => p === entry || p.startsWith(`${entry}/`));
}

/** True when `p` is itself a vendored tree or sits beneath one (`.agents/…`, `.claude/…`). */
function isVendored(p: string): boolean {
  return VENDORED_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

export const ALLOWED_TYPES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'chore',
  'ci',
  'build',
] as const;

const CONVENTIONAL_RE =
  /^(feat|fix|docs|style|refactor|perf|test|chore|ci|build)(\([a-z0-9-]+\))?(!)?: .+/;

/** Validate a fully-assembled commit message against the Conventional-Commit format (CR5).
 *  Throws `CommitToolError` on a disallowed type / empty description — before any git mutation (IV2). */
export function validateConventionalCommit(message: string): void {
  if (!CONVENTIONAL_RE.test(message)) {
    throw new CommitToolError(
      `Commit message is not a valid Conventional Commit (<type>(<scope>): <description>): "${message.split('\n')[0]}"`,
    );
  }
}

/** Assemble `<type>(<scope>): <description>` (scope optional → `<type>: <description>`), trim, then
 *  validate before returning — rejects empty description / disallowed type early (AC2, IV2). */
export function buildCommitMessage(args: {
  type: string;
  scope?: string;
  description: string;
  body?: string;
  footer?: string;
}): string {
  const { type, scope, description, body, footer } = args;
  if (!description?.trim()) throw new CommitToolError('Commit description is required');
  // Sanitize the scope to the Conventional-Commit charset (`[a-z0-9-]`). Agents naturally emit dotted
  // story ids as the scope (e.g. `story.1.1`), which the validator rejects — normalise dots/underscores/
  // spaces to hyphens (→ `story-1-1`) rather than fail the commit on a cosmetic scope. [Source: dogfood debug]
  const safeScope = scope
    ?.toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const header = safeScope
    ? `${type}(${safeScope}): ${description.trim()}`
    : `${type}: ${description.trim()}`;
  const message = [header, body?.trim(), footer?.trim()].filter(Boolean).join('\n\n');
  validateConventionalCommit(message);
  return message;
}

/** Commit scope for a work-item stage commit, correct per work-item kind: `task.{id}` for a task,
 *  `story.{epic}.{story}` for a story. `buildCommitMessage` then normalises the dots to the
 *  Conventional-Commit charset (`task.1` → `task-1`, `story.1.1` → `story-1-1`). task.52 (Finding C):
 *  the qa-fix commit hardcoded `story-${epicId}.${storyId}` on every path, so a task (empty `epicId`,
 *  bare dotted `storyId`) produced the story-shaped `story--1`. */
export function workItemCommitScope(args: {
  kind: 'task' | 'story';
  epicId: string;
  storyId: string;
}): string {
  return args.kind === 'task' ? `task.${args.storyId}` : `story.${args.epicId}.${args.storyId}`;
}

/** Compose the Commit Agent's user prompt for the terminal Stage-8 commit, grounded in the REAL change
 *  set. The Commit Agent's instructions promise the prompt "supplies … a list of modified/added/deleted
 *  files and a summary of their purposes" — but the step historically sent only a bare work-item ref, so
 *  the agent had nothing to infer from and defaulted to a generic `feat: implement … functionality`
 *  header. On the terminal commit that header is semantically wrong: the implementation was already
 *  committed by the develop/qa-fix stages, and Stage 8 records the work item's FINALISATION artifacts
 *  (the Definition-of-Done checklist, the QA gate file, the implementation report, and the status
 *  promotion). [task.53 bug 3]
 *
 *  We pass the actual `changedPaths` (so the agent infers the type from the files — all-`.md`/`.yml`
 *  finalisation artifacts ⇒ `docs`/`chore`, not `feat`) PLUS an explicit terminal-commit hint, rather
 *  than hardcoding a `docs` type — when Stage 8 happens to also carry source the file list keeps the
 *  inference correct. Pure string assembly: no git, no agent, type-strips cleanly + unit-testable. */
export function buildCommitPrompt(args: { messageRef: string; changedPaths?: string[] }): string {
  const { messageRef, changedPaths = [] } = args;
  const fileBlock = changedPaths.length
    ? `\n\nChanged files in this commit:\n${changedPaths.map((p) => `- ${p}`).join('\n')}`
    : '';
  return (
    `Compose the final Conventional-Commit message for ${messageRef}.\n\n` +
    `This is the pipeline's terminal commit. The implementation was already committed by earlier ` +
    `stages, so this commit typically records the work item's finalisation artifacts — the ` +
    `Definition-of-Done checklist, the QA gate file, the implementation report, and the status ` +
    `promotion. Infer the commit type from the changed files below: when they are documentation/` +
    `metadata only (.md / .yml), use 'docs' or 'chore' and describe the commit as recording ` +
    `finalisation artifacts — do NOT use 'feat: implement … functionality', which mislabels a ` +
    `finalisation commit. Only choose 'feat'/'fix' when the changed files clearly include new ` +
    `source or behaviour.${fileBlock}`
  );
}

/** Read-only list of the working tree's changed paths (modified, added, deleted, untracked),
 *  clone-relative, for grounding `buildCommitPrompt`'s type inference in the real change set. Parses
 *  `git status --porcelain` (status columns + path; the rename `old -> new` arrow is normalised to the
 *  new path). Mirrors the injectable `GitRunner` pattern so it loads + tests under type-stripping. */
export async function listChangedPaths(args: {
  workingDir: string;
  runGit?: GitRunner;
}): Promise<string[]> {
  const { workingDir, runGit = defaultGitRunner } = args;
  const { stdout } = await runGit(['status', '--porcelain'], workingDir);
  return stdout
    .split('\n')
    .map((line) => line.slice(3).trim())
    .map((p) => (p.includes(' -> ') ? p.slice(p.indexOf(' -> ') + 4) : p))
    .filter(Boolean);
}

/** SECRET-BEARING — transient only; never log/persist. Mirrors provision.ts authenticatedCloneUrl
 *  and git-auth.ts toAuthenticatedUrl. Kept inline so this module stays relative-import-free;
 *  exported solely so the co-located spec can assert byte-for-byte parity with toAuthenticatedUrl. */
export function authenticatedRemoteUrl(repoUrl: string, cred: GitCredential): string {
  const u = new URL(repoUrl);
  u.username = encodeURIComponent(cred.username);
  u.password = encodeURIComponent(cred.token);
  return u.toString();
}

/** Stage intended changes excluding the in-progress implementation report via a git pathspec.
 *  `reportPath` (relative to the clone) overrides the default `*.implementation.*.md` glob (AC1).
 *
 *  Two staging strategies, selected by `scope`:
 *  - **Allowlist (opt-in, `scope` non-empty)** — stage ALL tracked modifications repo-wide (every path
 *    in `git diff --name-only`, minus the vendored `.agents`/`.claude` trees and the in-progress report),
 *    while NEW (untracked) files stay constrained to the normalised `scope` set, with the report pathspec
 *    still excluded inside scope (exclude wins). NEVER `git add -A`. task.91: tracked mods are staged
 *    repo-wide (not scope-filtered) so a tracked source file the agent modified but omitted from
 *    `lastFilesModified` is not silently dropped — the committed diff equals the QA-tested working tree.
 *    This is safe because only ALREADY-TRACKED paths are added, so it can never sweep in a surprise
 *    *untracked* vendored artifact (the task.39 leak was 322 *untracked* `.agents/**` files a bare
 *    `git add -u` picked up after a `prettier --write .` — untracked additions remain scope-bounded here,
 *    and the vendored trees are excluded from the tracked pass too). Enumerate-then-add is used rather
 *    than `git add -u -- . :(exclude)…` because the latter FATALS when `.` matches no known tracked file
 *    (task.84 fatal-safety). After staging, a bidirectional guard (`assertStagedWithinScope`) fails
 *    loudly on an over-scope UNTRACKED leak (its scope is widened to the tracked-mod set so the repo-wide
 *    tracked staging does not trip it) and warns on an under-scope drop (now naturally empty for tracked
 *    mods).
 *  - **Denylist (default, `scope` absent/empty)** — `git add -A -- '.' :(exclude)<report>`, byte-for-byte
 *    the prior behaviour. Callers that do not pass `scope` see no change. (task.18) */
export async function stageChanges(args: {
  workingDir: string;
  reportPath?: string;
  scope?: string[];
  runGit?: GitRunner;
  log?: (message: string) => void;
}): Promise<void> {
  const { workingDir, reportPath, scope, runGit = defaultGitRunner, log = console.warn } = args;
  const exclude = reportPath ?? DEFAULT_REPORT_PATHSPEC;
  // Normalise up front so the branch decision is made on the NORMALISED set: a `scope` whose every
  // entry collapses to empty (e.g. an entry equal to `workingDir`) must fall through to the default
  // denylist rather than run a scoped `git add` with no positive pathspec (task.42 qa-fix cycle 1).
  const normScope = scope && scope.length > 0 ? normaliseScope(scope, workingDir) : [];
  if (normScope.length > 0) {
    // task.91 — stage ALL tracked modifications repo-wide (`git add -u`), not just those inside the
    // allowlist scope. A tracked path is already in history, so this can NEVER sweep in a surprise
    // *untracked* vendored artifact (the task.39 leak was 322 untracked `.agents/**` files an un-scoped
    // `git add -u` picked up after a `prettier --write .`); the vendored trees are still excluded from
    // the pass below, and untracked additions further down stay scope-bounded. This keeps the committed
    // diff equal to the QA-tested working tree — a tracked source file the agent modified but omitted
    // from `lastFilesModified` is no longer silently dropped (task.91 dogfood regression: `src/setupTests.ts`).
    // The `git diff --name-only` snapshot is still taken FIRST (before the add) so `lockfileCompanions`
    // and the Phase-2 guard scope see the full pre-add tracked-mod set.
    const { stdout: trackedMods } = await runGit(['diff', '--name-only', '-z'], workingDir);
    const trackedModList = splitGitLinesNul(trackedMods);
    // Pull regenerated lockfiles into scope alongside their in-scope manifest: the agent records
    // `package.json` but rarely the `package-lock.json` that `npm install` rewrites, so without this the
    // lockfile is dropped and the PR ships a manifest/lockfile mismatch that breaks `npm ci` (dogfood
    // develop-task run, 2026-06-28). Companions are themselves clone-relative paths, so they satisfy the
    // scope predicate too (`isWithinScope` treats an exact path as in scope).
    const effectiveScope = [...normScope, ...lockfileCompanions(normScope, trackedModList)];
    // Repo-wide tracked-mods pass — stage EVERY tracked modification (not just the in-scope subset),
    // MINUS the vendored trees and the in-progress report. This is what closes the drop: a tracked source
    // file the agent edited but omitted from `lastFilesModified` is now committed, so the committed diff
    // equals the QA-tested working tree. Enumerate-then-add over the real `git diff --name-only` set
    // rather than `git add -u -- . :(exclude)…`: a pathspec-based `git add` FATALS when the positive `.`
    // matches no known tracked file (e.g. an empty clone — the task.84 fatal-safety guarantee), whereas
    // `git add -- <explicit paths>` never does. Excluding vendored keeps the task.39/42 leak backstop (a
    // `prettier --write .` reformat of `.agents/**` is never swept in — an explicitly-scoped vendored
    // TRACKED mod is now excluded too, task.91 §Scope); excluding the report keeps the in-progress
    // implementation report out of the scoped commit (it is committed separately). Untracked additions
    // are untouched here and stay allowlist-constrained below. Deletions stage correctly — a deleted
    // tracked path appears in `git diff --name-only` and `git add -- <path>` records the removal.
    const isReportPath = (p: string): boolean =>
      exclude === DEFAULT_REPORT_PATHSPEC
        ? /\.implementation\..+\.md$/.test(path.basename(p))
        : p === exclude;
    // task.114 — a deleted tracked path is absent on disk; reuse `existsSync` (already used below for
    // the drop-visibility check) rather than a new `git diff --diff-filter=D` call, which would shift
    // the fakeRunner call-sequence assertions in commit.spec.ts.
    const isDeletion = (p: string): boolean => !existsSync(path.join(workingDir, p));
    const trackedModsToStage = trackedModList.filter((p) => {
      if (isVendored(p) || isReportPath(p)) return false;
      // task.114 — an out-of-scope DELETION (a rename's old side) is left unstaged so the commit never
      // contains a lone deletion whose untracked replacement stays scope-bounded (a half-applied
      // rename). In-scope deletions still stage; out-of-scope MODIFICATIONS still stage (task.91
      // completeness) — only the deletion side is newly guarded.
      if (isDeletion(p) && !isWithinScope(p, effectiveScope)) return false;
      return true;
    });
    if (trackedModsToStage.length > 0) {
      await runGit(['add', '--', ...trackedModsToStage], workingDir);
    }
    // New (untracked) files ONLY within scope; the report pathspec still wins inside scope (exclude
    // precedence). Enumerate with `git ls-files -o` rather than handing the raw agent-reported
    // `effectiveScope` straight to `git add`: `git add` FATALS on any positive pathspec that matches
    // nothing in the worktree, so a stale `lastFilesModified` entry the agent created-then-renamed or
    // -deleted (e.g. a legacy `.eslintrc.cjs` it replaced with a flat `eslint.config.js`) aborted the
    // whole `qa-loop-body` step before finalise (task.84). `git ls-files -o --exclude-standard` returns
    // NOTHING for an unmatched pathspec instead of erroring, and still honours `:(exclude)<report>`.
    // Deletions need no work here — a deleted tracked file is already staged by the tracked-mods add
    // above (it shows in `git diff --name-only`), so the new-files add only ever picks up files that
    // exist on disk; a phantom entry therefore has nothing to stage and is correctly skipped.
    // task.85: `-z` keeps a NON-ASCII/control-char untracked filename round-tripping unquoted — without it
    // git C-quotes the name in `ls-files -o` output, the quoted literal matches nothing and fatals the
    // `git add -- <newFiles>` below (and the `assertStagedWithinScope` guard's own reads would false-leak
    // it as out-of-scope). NUL-delimited output is emitted raw, so the enumerated path equals the on-disk
    // path exactly; `:(exclude)<report>` precedence is unaffected by the flag.
    const { stdout: untrackedInScope } = await runGit(
      [
        'ls-files',
        '-o',
        '-z',
        '--exclude-standard',
        '--',
        ...effectiveScope,
        `:(exclude)${exclude}`,
      ],
      workingDir,
    );
    const newFiles = splitGitLinesNul(untrackedInScope);
    if (newFiles.length > 0) {
      await runGit(['add', '--', ...newFiles], workingDir);
    }
    // Visibility (task.84): surface any reported scope path that produced NO staging effect — absent from
    // the worktree AND not in the staged set — so a genuinely-missing deliverable is logged loudly, not
    // silently swallowed. The staged-set check is what keeps the advisory trustworthy: a reported tracked
    // file the agent DELETED is staged as a deletion by the tracked-mods add above (so it IS in the staged
    // set) and must NOT be false-flagged as dropped, even though `existsSync` alone reports it absent from
    // disk. A genuine phantom (renamed-away) path is absent from BOTH disk and the staged set → logged.
    const { stdout: stagedForDrop } = await runGit(
      ['diff', '--cached', '--name-only', '-z'],
      workingDir,
    );
    const stagedSet = new Set(splitGitLinesNul(stagedForDrop));
    const missing = effectiveScope.filter(
      (p) => p !== '.' && !stagedSet.has(p) && !existsSync(path.join(workingDir, p)),
    );
    if (missing.length > 0) {
      log(
        `[stageChanges] dropped ${missing.length} reported path(s) absent from the worktree: ${missing.join(', ')}`,
      );
    }
    // task.42 — bidirectional staging guard: throw on an over-scope leak (the loud vendored/leak
    // backstop — any staged path outside scope, vendored or not, aborts the commit), warn on an
    // under-scope drop.
    // task.91 — widen the guard scope to include every tracked mod Phase 1 just staged (minus vendored,
    // which the tracked-mods pathspec already refused to stage). WITHOUT this, the over-scope leak check
    // (`git diff --cached --name-only` filtered `!isWithinScope`) throws on exactly those tracked mods:
    // it is evaluated BEFORE the drop check and does not distinguish tracked- from untracked-origin
    // staged paths, so it would convert the silent drop this task fixes into a hard commit failure. An
    // *untracked* file outside `effectiveScope` (including a vendored one) is never in `trackedModList`,
    // so it is NOT added to `guardScope` and the leak throw still fires on it — the task.39 backstop is
    // intact. The under-scope drop set is now naturally empty (Phase 1's `git add -u` staged every
    // tracked mod), so no relaxation of the drop predicate is needed.
    const guardScope = [...effectiveScope, ...trackedModList.filter((p) => !isVendored(p))];
    await assertStagedWithinScope({ workingDir, scope: guardScope, runGit, log });
  } else {
    // Default denylist — `scope` absent/empty OR normalised to empty (task.42 qa-fix cycle 1).
    await runGit(['add', '-A', '--', '.', `:(exclude)${exclude}`], workingDir); // unchanged default
  }
}

/** task.56 — stage the Format Gate self-heal diff for its own commit. The repo's `format:write` rewrote
 *  CONSUMER SOURCE files across the tree; this stages exactly those (`git add -A -- .`) so `format:check`
 *  is green at the PR, while EXCLUDING (a) the in-progress implementation report and (b) the whole
 *  work-item dir — whose pipeline-generated artifacts (report/gate/bug/review/dod) are formatted and
 *  committed by the scoped qa-fix stage (task.51/task.18), never swept into a "source format" commit
 *  (Risk #1: self-heal commit-scope leakage), and (c) the vendored `.agents`/`.claude` trees — the
 *  task.39/task.42 leak backstop (a whole-tree `prettier --write .` once swept 322 tracked `.agents/**`
 *  files into a PR). Returns `true` when something was staged so the caller can skip `commitAndPush`
 *  (which throws on an empty stage). The positive pathspec is the top-level `.`, so the `:(exclude)`
 *  magic pathspecs behave (the git ≤2.52 subdir-positive zeroing caveat does not apply — same shape as
 *  `stageChanges`'s default denylist `git add -A -- . :(exclude)<report>`). */
export async function stageFormatHeal(args: {
  workingDir: string;
  workItemDir?: string;
  reportPath?: string;
  runGit?: GitRunner;
}): Promise<boolean> {
  const { workingDir, workItemDir, reportPath, runGit = defaultGitRunner } = args;
  const exclude = reportPath ?? DEFAULT_REPORT_PATHSPEC;
  const pathspecs = ['.', `:(exclude)${exclude}`];
  // `workItemDir` is absolute (`path.dirname` of an absolute doc path) or relative; normalise to a
  // clone-relative, trailing-slash-free form before building the exclude pathspec (an entry equal to
  // `workingDir` normalises away → no exclude, which is correct: nothing to carve out).
  const [normItem] = workItemDir ? normaliseScope([workItemDir], workingDir) : [];
  if (normItem) pathspecs.push(`:(exclude)${normItem}`, `:(exclude)${normItem}/**`);
  // Vendored backstop (task.39/task.42): a whole-tree formatter must never sweep reformatted
  // `.agents`/`.claude` files into the source-format commit. Safe with the top-level `.` positive.
  for (const v of VENDORED_PREFIXES) pathspecs.push(`:(exclude)${v}`, `:(exclude)${v}/**`);
  await runGit(['add', '-A', '--', ...pathspecs], workingDir);
  const { stdout } = await runGit(['diff', '--cached', '--name-only'], workingDir);
  return splitGitLines(stdout).length > 0;
}

/** task.42 — bidirectional staging guard, run after a SCOPED `stageChanges`. Two independent checks
 *  over tracked paths (the task.39 leak was 322 tracked `.agents/**` files swept by an un-scoped
 *  `git add -u`). `scope` MUST already be clone-relative + normalised (pass `normaliseScope(...)`).
 *  - **Over-scoping (leak):** any path in `git diff --cached --name-only` outside the scope set is a
 *    leak → throw `CommitToolError`. A polluted, hundreds-of-files PR is worse than a hard fail. (The
 *    finalised report is staged later by `stageReport`, and always lives under the in-scope work-item
 *    dir, so it never trips this.)
 *  - **Under-scoping (drop):** any tracked modification still unstaged (`git diff --name-only`) that is
 *    outside the scope set AND outside the vendored trees is a candidate dropped deliverable — e.g. a
 *    file the develop/qa-fix stage changed but never recorded in `lastFilesModified`. Logged loudly +
 *    returned; NOT thrown — an incidentally-dirty clone file is a legitimate skip and over-blocking the
 *    commit on it would regress robustness (task §10 MEDIUM-risk mitigation). */
export async function assertStagedWithinScope(args: {
  workingDir: string;
  scope: string[];
  runGit?: GitRunner;
  log?: (message: string) => void;
}): Promise<{ leaked: string[]; dropped: string[] }> {
  const { workingDir, scope, runGit = defaultGitRunner, log = console.warn } = args;

  const { stdout: stagedOut } = await runGit(['diff', '--cached', '--name-only', '-z'], workingDir);
  const leaked = splitGitLinesNul(stagedOut).filter((p) => !isWithinScope(p, scope));
  if (leaked.length > 0) {
    throw new CommitToolError(
      `staging leak: ${leaked.length} staged path(s) outside scope — ${leaked.join(', ')}`,
    );
  }

  const { stdout: unstagedOut } = await runGit(['diff', '--name-only', '-z'], workingDir);
  const dropped = splitGitLinesNul(unstagedOut).filter(
    (p) => !isWithinScope(p, scope) && !isVendored(p),
  );
  if (dropped.length > 0) {
    log(
      `⚠️ staging drop: ${dropped.length} tracked modification(s) outside scope left unstaged ` +
        `(missing from lastFilesModified?): ${dropped.join(', ')}`,
    );
  }
  return { leaked, dropped };
}

/** Observability (NO mutation): after a scoped `stageChanges`, surface untracked (`??`) paths the
 *  allowlist deliberately left OUT of `scope`, so an out-of-scope artifact is never *silently* dropped.
 *  A path is in scope when it equals a scope entry or sits beneath one (`<entry>/…`). Emits a single
 *  warning line via `log` (default `console.warn`) and returns the out-of-scope paths. Pure read —
 *  no `git add`, no commit, no hold-aside. (task.18 Phase 3) */
export async function reportOutOfScopeUntracked(args: {
  workingDir: string;
  scope: string[];
  runGit?: GitRunner;
  log?: (message: string) => void;
}): Promise<string[]> {
  const { workingDir, scope, runGit = defaultGitRunner, log = console.warn } = args;
  const { stdout } = await runGit(['status', '--porcelain'], workingDir);
  const untracked = stdout
    .split('\n')
    .filter((line) => line.startsWith('??'))
    .map((line) => line.slice(3).trim())
    .filter(Boolean);
  // `git status --porcelain` paths are clone-RELATIVE, but scope entries can be ABSOLUTE clone paths
  // (e.g. `state.workItemDir`, which is `path.dirname` of an absolute doc path) mixed with relative
  // ones (`lastFilesModified`). `normaliseScope` makes every entry clone-relative + trailing-slash-free
  // (shared with scoped staging, task.42), else an absolute `workItemDir` never matches a relative
  // untracked path and its own in-scope files (the report, gate/bug artifacts) are wrongly out-of-scope.
  const normScope = normaliseScope(scope, workingDir);
  const outOfScope = untracked.filter((p) => !isWithinScope(p, normScope));
  if (outOfScope.length > 0) {
    log(`⚠️ staged in scope; left untracked (out of scope): ${outOfScope.join(', ')}`);
  }
  return outOfScope;
}

/** Explicitly stage the FINALISED implementation report into the commit (FR11) — overrides the
 *  default `*.implementation.*.md` exclusion that `stageChanges` applies. The commit stage calls this
 *  AFTER `stageChanges` so the completed report lands in the PR; create-pr deliberately does NOT call
 *  it, keeping the partial report out of the PR-open commit (FR8). `reportPath` is clone-relative or
 *  absolute — git resolves both against `workingDir`. */
export async function stageReport(args: {
  workingDir: string;
  reportPath: string;
  runGit?: GitRunner;
}): Promise<void> {
  const { workingDir, reportPath, runGit = defaultGitRunner } = args;
  await runGit(['add', '--', reportPath], workingDir);
}

/** Commit the staged changes as `message`, resolve the commit hash, and (unless `dryRun`) push to
 *  the credential-bearing remote URL. Throws `CommitToolError('No staged changes to commit')` before
 *  any `git commit` when staging is empty (AC6); scrubs the token from any push error (NFR8). */
export async function commitAndPush(args: {
  workingDir: string;
  message: string;
  branch: string;
  credential?: GitCredential;
  remote?: string;
  dryRun?: boolean;
  runGit?: GitRunner;
}): Promise<{ commitHash: string; pushed: boolean }> {
  const {
    workingDir,
    message,
    branch,
    credential,
    remote = 'origin',
    dryRun = false,
    runGit = defaultGitRunner,
  } = args;

  // Empty-staging guard (AC6): surface a clear error rather than a raw git failure.
  const { stdout: staged } = await runGit(['diff', '--cached', '--name-only'], workingDir);
  if (!staged.trim()) throw new CommitToolError('No staged changes to commit');

  await runGit(['commit', '-m', message], workingDir);
  const { stdout } = await runGit(['rev-parse', 'HEAD'], workingDir);
  const commitHash = stdout.trim();

  if (dryRun) return { commitHash, pushed: false };

  try {
    if (credential) {
      const { stdout: remoteUrl } = await runGit(['remote', 'get-url', remote], workingDir);
      const authed = authenticatedRemoteUrl(remoteUrl.trim(), credential);
      await runGit(['push', authed, `HEAD:${branch}`], workingDir);
    } else {
      await runGit(['push', remote, `HEAD:${branch}`], workingDir);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new CommitToolError(`git push failed: ${scrub(reason)}`); // NFR8 — token never surfaced
  }
  return { commitHash, pushed: true };
}

// ── Story 11.3 (Task 6): commit-stage re-entry idempotency (ADR 0001 §4) ──────────────────────
// The deterministic `commitAndPush` intentionally THROWS `No staged changes to commit` on empty
// staging (its AC6). So on a crash-and-resume the STAGE — not the tool — owns re-entry: these
// injectable, relative-import-free reads let the stage detect committed-but-unpushed → push, and
// committed-and-pushed → no-op, instead of surfacing the empty-staging throw as a failure. Each
// mirrors the `GitRunner` injection pattern above so they load + test under `--experimental-strip-types`.

/** True when the working tree has staged or unstaged changes (uncommitted work still to commit). */
export async function hasUncommittedChanges(args: {
  workingDir: string;
  runGit?: GitRunner;
}): Promise<boolean> {
  const { workingDir, runGit = defaultGitRunner } = args;
  const { stdout } = await runGit(['status', '--porcelain'], workingDir);
  return stdout.trim().length > 0;
}

/** True when local HEAD is ahead of its upstream `{remote}/{branch}` — a commit exists that has not
 *  been pushed (the crash-between-commit-and-push window). Counts commits on HEAD not on the
 *  remote-tracking ref. */
export async function hasUnpushedCommits(args: {
  workingDir: string;
  branch: string;
  remote?: string;
  runGit?: GitRunner;
}): Promise<boolean> {
  const { workingDir, branch, remote = 'origin', runGit = defaultGitRunner } = args;
  try {
    const { stdout } = await runGit(
      ['rev-list', '--count', `${remote}/${branch}..HEAD`],
      workingDir,
    );
    return Number(stdout.trim()) > 0;
  } catch {
    // Remote tracking branch doesn't exist — branch was never pushed, so all commits are unpushed.
    return true;
  }
}

/** Push the EXISTING HEAD (no new commit) to `{remote}/{branch}` — closes the
 *  crash-between-commit-and-push window. Resolves and returns the existing HEAD hash. Reuses the
 *  credentialed-URL push block from `commitAndPush` and scrubs any token from a push error (NFR8). */
export async function pushExisting(args: {
  workingDir: string;
  branch: string;
  credential?: GitCredential;
  remote?: string;
  runGit?: GitRunner;
}): Promise<{ commitHash: string; pushed: boolean }> {
  const { workingDir, branch, credential, remote = 'origin', runGit = defaultGitRunner } = args;
  const { stdout } = await runGit(['rev-parse', 'HEAD'], workingDir);
  const commitHash = stdout.trim();
  try {
    if (credential) {
      const { stdout: remoteUrl } = await runGit(['remote', 'get-url', remote], workingDir);
      const authed = authenticatedRemoteUrl(remoteUrl.trim(), credential);
      await runGit(['push', authed, `HEAD:${branch}`], workingDir);
    } else {
      await runGit(['push', remote, `HEAD:${branch}`], workingDir);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new CommitToolError(`git push failed: ${scrub(reason)}`); // NFR8 — token never surfaced
  }
  return { commitHash, pushed: true };
}

/** task.90 — Idempotently publish a branch REF (by name, never HEAD) to `{remote}/{branch}` so a
 *  downstream PR's base exists on the remote BEFORE openPR. Used to push the parent epic branch, which
 *  `ensureBranches` only creates locally (`git branch <epic> <base>`), so a story PR's `base=<epicBranch>`
 *  would otherwise 422 on a clean remote. No new commit — a ref publish only.
 *
 *  No-op-safe: git returns "Everything up-to-date" when the remote ref already matches. A non-`--force`
 *  push to a DIVERGED remote ref is rejected (non-fast-forward) and throws here — a loud hard-fail, not a
 *  silent no-op (acceptable: the epic branch is created locally-from-base and pushed once, so it cannot
 *  diverge in the normal flow; see task.90 Risk Assessment). Scrubs any token from a push error (NFR8).
 *
 *  CRITICAL (review 2026-07-09, I-1): pushes the branch BY REF NAME
 *  (`refs/heads/<branch>:refs/heads/<branch>`), NOT `HEAD:<branch>` as `commitAndPush`/`pushExisting` do
 *  — at create-pr time HEAD is the *story* branch, so a `HEAD:<branch>` refspec would publish the story
 *  HEAD onto the epic branch (a wrong-base bug the PR would silently accept). `--set-upstream` is applied
 *  ONLY on the plain named-remote path; the credentialed path pushes to the token-bearing URL WITHOUT
 *  `-u`, so the secret is never persisted into `.git/config` (NFR8) — mirroring `commitAndPush`/
 *  `pushExisting`, which omit `-u` on the authed path for the same reason. */
export async function pushBranch(args: {
  workingDir: string;
  branch: string;
  credential?: GitCredential;
  remote?: string;
  runGit?: GitRunner;
}): Promise<void> {
  const { workingDir, branch, credential, remote = 'origin', runGit = defaultGitRunner } = args;
  const refspec = `refs/heads/${branch}:refs/heads/${branch}`;
  try {
    if (credential) {
      const { stdout: remoteUrl } = await runGit(['remote', 'get-url', remote], workingDir);
      const authed = authenticatedRemoteUrl(remoteUrl.trim(), credential);
      // No `--set-upstream` on the authed path: it would write the token-bearing URL into .git/config (NFR8).
      await runGit(['push', authed, refspec], workingDir);
    } else {
      await runGit(['push', '--set-upstream', remote, refspec], workingDir);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new CommitToolError(`git push failed: ${scrub(reason)}`); // NFR8 — token never surfaced
  }
}

/** Resolve the current HEAD commit hash (used by the commit stage's committed-and-pushed no-op path). */
export async function resolveHead(args: {
  workingDir: string;
  runGit?: GitRunner;
}): Promise<string> {
  const { workingDir, runGit = defaultGitRunner } = args;
  const { stdout } = await runGit(['rev-parse', 'HEAD'], workingDir);
  return stdout.trim();
}

/** True when HEAD has at least one commit not reachable from `base` (e.g. `'origin/develop'`).
 *  Pass the remote-tracking ref so the check works even when the feature branch hasn't been pushed.
 *  Returns `true` on error (fail-open — lets the PR attempt surface the real failure). */
export async function hasCommitsAheadOf(args: {
  workingDir: string;
  base: string;
  runGit?: GitRunner;
}): Promise<boolean> {
  const { workingDir, base, runGit = defaultGitRunner } = args;
  try {
    const { stdout } = await runGit(['rev-list', '--count', `${base}..HEAD`], workingDir);
    return Number(stdout.trim()) > 0;
  } catch {
    return true; // fail-open: proceed with PR attempt
  }
}
