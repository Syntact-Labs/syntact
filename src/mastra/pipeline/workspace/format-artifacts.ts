import { readdirSync } from 'node:fs';
import path from 'node:path';

// task.51 (F1) — format the pipeline's OWN generated artifacts with the CONSUMER's formatter so they
// match a whole-tree format gate (`prettier --check .` / `biome format .`). Surfaced by the 2026-06-28
// dogfood run: unformatted `docs/tasks/<item>/*.{implementation,gate,review,bug,dod}.*` artifacts failed
// `format:check` every QA cycle and a `prettier --write .` step reformatted unrelated docs into the PR.
//
// Strip-safe by design (mirrors gates/run-lint.ts + gates/test-runner-gate.ts): NO runtime `@mastra/core`
// import. Command execution is INJECTED as a runner — the step call sites pass
// `(cmd, args) => runRepoCommand(sandbox, cmd, args)` (the NFR9 sandbox seam) — so this module and its
// co-located spec load under `node --experimental-strip-types --test`.

/** Injectable directory reader — default over node:fs (missing dir ⇒ []). Mirrors artifacts.ts. */
export type DirReader = (dir: string) => string[];
const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

/** The command runner the helper executes through (a thin slice of `runRepoCommand`'s CommandResult). */
export type ArtifactFormatRunner = (
  command: string,
  args: string[],
) => Promise<{ exitCode: number; stdout?: string; stderr?: string }>;

export type FormatterKind = 'prettier' | 'biome' | 'none';

// Generated-artifact basenames, prefix-agnostic so BOTH `story.{epic}.{story}.*` and `task.{id}.*`
// match. The `{implementation,review,qa,bug,dod}` set mirrors the report base name + the `ArtifactType`s
// in tools/develop-story/artifacts.ts; `gate` is YAML, the rest markdown. A name like
// `task.1.gate.2.qa-task.yml` or `task.1.implementation.1.md` both match.
const MD_TYPE_INFIX = /\.(implementation|review|qa|bug|dod)\.\d+(\.|$)/;
const GATE_TYPE_INFIX = /\.gate\.\d+(\.|$)/;

/** True when `name` is a pipeline-generated artifact (NOT a consumer source doc). */
export function isGeneratedArtifact(name: string): boolean {
  if (GATE_TYPE_INFIX.test(name)) return /\.ya?ml$/.test(name);
  if (MD_TYPE_INFIX.test(name)) return /\.md$/.test(name);
  return false;
}

/** Argv (after the binary) to format the given files in place: prettier vs biome shapes differ. */
export function formatterArgv(which: 'prettier' | 'biome', files: string[]): string[] {
  return which === 'biome' ? ['format', '--write', ...files] : ['--write', ...files];
}

// Prettier config-file names that, when present, indicate a prettier-gated repo (no script signal).
// Mirrors prettier's own cosmiconfig search list — kept conservative (the common, documented names).
const PRETTIER_CONFIG_FILES = [
  '.prettierrc',
  '.prettierrc.json',
  '.prettierrc.json5',
  '.prettierrc.yaml',
  '.prettierrc.yml',
  '.prettierrc.toml',
  '.prettierrc.js',
  '.prettierrc.cjs',
  '.prettierrc.mjs',
  'prettier.config.js',
  'prettier.config.cjs',
  'prettier.config.mjs',
];

/** Which formatter the consumer's `format` / `format:check` npm script invokes, or 'none'.
 *  `format:check` is consulted first (it is the CI gate). When a single script names BOTH formatters
 *  (e.g. `prettier --write . && npm run lint:biome`), the one invoked FIRST (earliest in the string)
 *  wins — that is the formatter the script actually runs over the tree; this also keeps the tie-break
 *  consistent with the binary-presence fallback's "first match" semantics. */
function formatterFromScripts(pkg: { scripts?: Record<string, unknown> } | null): FormatterKind {
  const scripts = pkg?.scripts ?? {};
  for (const key of ['format:check', 'format']) {
    const cmd = scripts[key];
    if (typeof cmd !== 'string') continue;
    const biomeAt = cmd.search(/\bbiome\b/);
    const prettierAt = cmd.search(/\bprettier\b/);
    if (biomeAt === -1 && prettierAt === -1) continue;
    if (prettierAt === -1) return 'biome';
    if (biomeAt === -1) return 'prettier';
    return biomeAt < prettierAt ? 'biome' : 'prettier';
  }
  return 'none';
}

/** True when `relPath` exists in the consumer repo, probed through the runner (`test -f <relPath>`). */
async function fileExists(run: ArtifactFormatRunner, relPath: string): Promise<boolean> {
  try {
    return (await run('test', ['-f', relPath])).exitCode === 0;
  } catch {
    return false; // sandbox/probe error → treat as absent; never block detection
  }
}

/** Detect the formatter the consumer's format GATE uses — NOT merely which binary is installed — in
 *  strict precedence order so a biome-gated repo carrying transitive prettier is not mis-formatted:
 *    1. Script-first (authoritative): the formatter named by the `format`/`format:check` npm script.
 *    2. Config-file presence (fallback): `biome.json(c)` → biome; a `.prettierrc*` file or a top-level
 *       `prettier` key in package.json → prettier.
 *    3. Binary presence (final fallback): `node_modules/.bin/<bin> --version`, prettier then biome —
 *       preserves prior behaviour for single-formatter repos with no script/config signal.
 *  ALL probing flows through the injected `run` seam (sandbox-safe — the call sites run it inside the
 *  clone via `runRepoCommand`; local fs would break when the clone root isn't locally mounted), and
 *  EVERY probe falls through to the next signal on failure/throw — detection must never block the run. */
export async function detectFormatter(run: ArtifactFormatRunner): Promise<FormatterKind> {
  // Read + parse package.json once via the runner — reused by the script signal and the prettier-key
  // signal (a single parse; both helpers below read from this object).
  let pkg: { scripts?: Record<string, unknown>; prettier?: unknown } | null = null;
  try {
    const r = await run('cat', ['package.json']);
    if (r.exitCode === 0 && r.stdout) {
      try {
        pkg = JSON.parse(r.stdout);
      } catch {
        pkg = null; // malformed package.json → no script/prettier-key signal; fall through to config files
      }
    }
  } catch {
    // no package.json / sandbox error → no script or prettier-key signal; fall through to config files
  }

  // (1) Script-first — the real gate overrides any conflicting config-file presence.
  const fromScript = formatterFromScripts(pkg);
  if (fromScript !== 'none') return fromScript;

  // (2) Config-file presence — biome config wins over prettier config when both are present.
  if ((await fileExists(run, 'biome.json')) || (await fileExists(run, 'biome.jsonc')))
    return 'biome';
  for (const f of PRETTIER_CONFIG_FILES) {
    if (await fileExists(run, f)) return 'prettier';
  }
  if (pkg?.prettier !== undefined) return 'prettier'; // inline `prettier` config key in package.json

  // (3) Binary presence (final fallback). A relative `node_modules/.bin/<bin>` resolves against the
  //     sandbox's clone-root cwd. prettier wins, then biome (unchanged order).
  for (const which of ['prettier', 'biome'] as const) {
    try {
      const r = await run(`node_modules/.bin/${which}`, ['--version']);
      if (r.exitCode === 0) return which;
    } catch {
      // probe failed (binary absent / sandbox error) → try the next, then fall through to 'none'
    }
  }
  return 'none';
}

/**
 * Best-effort: format the pipeline-generated artifacts in `workItemDirAbs` with the consumer's own
 * formatter, immediately before they are staged. NON-BLOCKING — any failure (no sandbox, no formatter,
 * non-zero exit, thrown error) is logged and swallowed; a formatting hiccup must NEVER fail the run.
 *
 * @param run  null when there is no sandbox (harness / `file://` runs) ⇒ no-op. Otherwise the injected
 *             NFR9 sandbox runner.
 * @param workingDir  clone root — artifact paths are passed clone-relative (the sandbox's cwd).
 */
export async function formatGeneratedArtifacts(opts: {
  workItemDirAbs: string;
  workingDir: string;
  run: ArtifactFormatRunner | null;
  readDir?: DirReader;
  log?: (message: string) => void;
}): Promise<void> {
  const { workItemDirAbs, workingDir, run } = opts;
  const log = opts.log ?? console.warn;
  if (!run || !workItemDirAbs) return;
  try {
    const readDir = opts.readDir ?? defaultDirReader;
    const names = readDir(workItemDirAbs).filter(isGeneratedArtifact);
    if (names.length === 0) return;
    const which = await detectFormatter(run);
    if (which === 'none') return;
    const rel = path.relative(workingDir, workItemDirAbs);
    const files = names.map((n) => (rel ? `${rel}/${n}` : n));
    const res = await run(`node_modules/.bin/${which}`, formatterArgv(which, files));
    if (res.exitCode !== 0) {
      log(
        `⚠️ artifact format (${which}) exited ${res.exitCode} on ${files.length} file(s) — left as-is (non-blocking)`,
      );
    }
  } catch (err) {
    log(
      `⚠️ artifact format skipped (non-blocking): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
