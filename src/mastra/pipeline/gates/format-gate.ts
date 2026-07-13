import { z } from 'zod';
import type { QaGate } from '../../agents/shared/qa-gate-output.ts';
import { detectFormatter, type FormatterKind } from '../workspace/format-artifacts.ts';

// task.56 — deterministic, SELF-HEALING Format Gate: the direct sibling of the Lint Gate
// (`gates/lint-gate.ts`). It runs the target repo's OWN `format:check` (`prettier --check .` /
// `biome format`) through the injected NFR9 sandbox runner; on a non-zero exit it runs the repo's
// `format`/`format:write` script, re-checks ONCE, and reports HEALED when the re-check passes — so a
// formatting-only failure is fixed deterministically (zero LLM tokens) instead of looping the QA cycle
// on an unfixable LLM-judge CONCERNS. The rules are the repo's formatter config — the gate carries none
// (ADR 0003/0004: zero drift, no product strings in `pipeline/`). Strip-types-safe by design (mirrors
// `gates/lint-gate.ts` + `workspace/format-artifacts.ts`): the only runtime import is `zod`; `QaGate` is
// a type-only import that erases under `node --experimental-strip-types --test`, and `detectFormatter`
// is itself `@mastra/core`-free. NEVER touches `node:child_process` — every command runs via the runner.

export const FormatGateVerdictSchema = z.object({
  status: z.enum(['PASS', 'HEALED', 'FAIL', 'SKIP']),
  actionableFeedback: z.string(),
  rawOutput: z.string().optional(),
});
export type FormatGateVerdict = z.infer<typeof FormatGateVerdictSchema>;

/**
 * Execution seam. Structurally compatible with `runRepoCommand`'s `CommandResult`, so the QA loop
 * injects `(cmd, args) => runRepoCommand(sandbox, cmd, args)` — the NFR9 sandbox seam. Unit tests inject
 * a fake. This file never touches `node:child_process` or `@mastra/core`. [mirrors `LintRunner`]
 * A required-`stdout`/`stderr` result is assignable to `format-artifacts.ts`'s `ArtifactFormatRunner`
 * (whose fields are optional), so the SAME injected runner drives both `detectFormatter` and the gate.
 */
export type FormatRunner = (
  cmd: string,
  args: string[],
) => Promise<{ exitCode: number; stdout: string; stderr: string }>;

const MAX_OUTPUT_CHARS = 4000;

/**
 * Self-healing format-execution gate run before the LLM QA judge — the sibling of `runLintGate`, with
 * one extra leg: the write+re-check self-heal. Sequence:
 *   1. No check command            → SKIP (repo has no resolvable `format:check`).
 *   2. `format:check` exits 0       → PASS (already formatted; the writer is never run).
 *   3. `format:check` exits non-0   → run `format`/`format:write` ONCE, then re-run `format:check`:
 *        re-check exits 0           → HEALED (the caller stages + commits the formatting diff this cycle).
 *        re-check still non-0       → FAIL with literal (truncated) output (or no writer was configured).
 * The single write + single re-check (NO loop) keeps the gate bounded and deterministic. The runner owns
 * timeout/isolation; this gate spawns no host process.
 */
export async function runFormatGate(
  runner: FormatRunner,
  checkCommand: string[] | undefined,
  writeCommand: string[] | undefined,
): Promise<FormatGateVerdict> {
  if (!checkCommand || checkCommand.length === 0) {
    return {
      status: 'SKIP',
      actionableFeedback: 'No format:check command configured — Format Gate skipped.',
    };
  }

  const check = await runner(checkCommand[0], checkCommand.slice(1));
  if (check.exitCode === 0) {
    return { status: 'PASS', actionableFeedback: '' };
  }

  // Self-heal: run the repo's writer, then re-check ONCE (bounded — no loop).
  if (writeCommand && writeCommand.length > 0) {
    await runner(writeCommand[0], writeCommand.slice(1));
    const recheck = await runner(checkCommand[0], checkCommand.slice(1));
    if (recheck.exitCode === 0) {
      return {
        status: 'HEALED',
        actionableFeedback:
          'Format violations auto-fixed via the repo formatter (deterministic gate).',
      };
    }
  }

  // Still failing (or no writer) — literal truncated output for the fix step / advisory record.
  const combined = `${check.stdout}\n${check.stderr}`.trim();
  const truncated =
    combined.length > MAX_OUTPUT_CHARS
      ? `${combined.slice(0, MAX_OUTPUT_CHARS)}\n... (output truncated)`
      : combined;
  return {
    status: 'FAIL',
    actionableFeedback:
      'format:check failed and could not be auto-fixed (deterministic gate — zero LLM tokens). ' +
      `Run the repo's format:write script. Literal output:\n\`\`\`\n${truncated}\n\`\`\``,
    rawOutput: truncated,
  };
}

/**
 * Resolve the repo's `format:check` / `format:write` commands. Precedence (mirrors how the Lint Gate
 * resolves `extractLintCommand`, and `detectFormatter`'s script-first stance):
 *   1. Script-first (the repo's own contract): a `format:check`/`check:format`/`prettier:check` script
 *      drives the check, paired with a `format`/`format:write`/`format:fix`/`prettier:write` writer.
 *   2. Detector fallback: `detectFormatter` resolved `prettier` → `prettier --check .`/`--write .`,
 *      or `biome` → `biome format .`/`biome format --write .`.
 *   3. `'none'` (nothing resolves) → `{}`, which `runFormatGate` treats as SKIP.
 * `pkgJsonRaw` is the raw `package.json` text (the caller reads it through the sandbox); a parse failure
 * degrades to the detector fallback rather than throwing.
 *
 * NOTE (review Optional #2): the biome bare-binary fallback uses `biome format .` as the check — Biome's
 * `format` subcommand without `--write` reports formatting diffs and exits non-zero, which is the signal
 * the gate needs. A biome repo that gates with `biome ci`/`biome format --check` should expose it as a
 * `format:check` npm script so the authoritative script-first path (1) is used instead of this fallback.
 */
export function extractFormatCommands(
  pkgJsonRaw: string,
  detected: FormatterKind, // 'prettier' | 'biome' | 'none'
): { check?: string[]; write?: string[] } {
  let scripts: Record<string, string> = {};
  try {
    scripts = (JSON.parse(pkgJsonRaw)?.scripts as Record<string, string>) ?? {};
  } catch {
    /* malformed package.json → no script signal; fall through to the detector */
  }

  // 1. script-first (the repo's own contract)
  const checkScript = ['format:check', 'check:format', 'prettier:check'].find((s) => scripts[s]);
  const writeScript = ['format', 'format:write', 'format:fix', 'prettier:write'].find(
    (s) => scripts[s],
  );
  if (checkScript) {
    return {
      check: ['npm', 'run', checkScript],
      write: writeScript ? ['npm', 'run', writeScript] : undefined,
    };
  }

  // 2. detector fallback (mirrors detectFormatter's prettier/biome resolution from task.54)
  if (detected === 'prettier') {
    return {
      check: ['npx', 'prettier', '--check', '.'],
      write: ['npx', 'prettier', '--write', '.'],
    };
  }
  if (detected === 'biome') {
    return {
      check: ['npx', 'biome', 'format', '.'],
      write: ['npx', 'biome', 'format', '--write', '.'],
    };
  }

  // 3. detected === 'none' (or nothing resolves) → SKIP
  return {};
}

/**
 * Convenience: resolve the repo's format commands, keeping the QA-loop call site to a single `await`.
 * `detectFormatter` is called LAZILY — only when the script-first pass (which reads the already-fetched
 * `pkgJsonRaw`, zero runner calls) finds no `format:check` script. On the common hot path (a repo with a
 * `format:check` script) this skips `detectFormatter`'s ~13 sandbox probes (config-file + `--version`
 * checks) and its redundant second `package.json` read — every QA cycle.
 */
export async function resolveFormatCommands(
  runner: FormatRunner,
  pkgJsonRaw: string,
): Promise<{ check?: string[]; write?: string[] }> {
  // Script-first WITHOUT probing the formatter (`'none'` short-circuits the detector branch below).
  const scriptCmds = extractFormatCommands(pkgJsonRaw, 'none');
  if (scriptCmds.check) return scriptCmds;
  // No script resolved → fall back to the formatter detector (the probing path) only now.
  const detected = await detectFormatter(runner);
  return extractFormatCommands(pkgJsonRaw, detected);
}

/**
 * Synthesize a full, valid `QaGate` from a Format Gate FAIL so a blocking formatting failure can skip the
 * LLM judge yet feed every downstream consumer (`writeGateFile` → `serializeGateYaml`, `prioritizeIssues`,
 * the per-cycle comment) a real gate — exactly as `buildGateFromLintVerdict` does. The literal (truncated)
 * `format:check` output rides in `top_issues[0].finding` straight to `qaFixAgent`. Formatting is a
 * maintainability signal, so the `maintainability` NFR carries the FAIL; the issue uses the `STY-` (style)
 * prefix to distinguish format findings from the Lint Gate's `MNT-` (the prefix is a free string — banded
 * first by `severity: 'high'` regardless of NFR-domain mapping). Only consulted when `failOnFormat` is set
 * (advisory FAILs are recorded, not synthesized). The type-only `QaGate` import erases under strip-types.
 */
export function buildGateFromFormatVerdict(
  v: FormatGateVerdict,
  cycleNum: number,
  epicId: string,
  storyId: string,
): QaGate {
  return {
    schema: 1,
    story: `${epicId}.${storyId}`,
    story_title: 'Format Gate failure',
    gate: 'FAIL',
    status_reason:
      "Deterministic Format Gate failed before the LLM judge (target repo's own formatter could not auto-fix).",
    reviewer: 'Format Gate',
    updated: new Date().toISOString(),
    top_issues: [
      {
        id: `STY-${cycleNum}`,
        severity: 'high',
        finding: v.actionableFeedback, // literal (truncated) format:check output → reaches qa-fix
        suggested_action:
          "Run the repo's format:write script (prettier --write . / biome format --write); see the literal output above.",
        suggested_owner: 'dev',
      },
    ],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 0,
    evidence: { tests_reviewed: 0, risks_identified: 1, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS', notes: '' },
      performance: { status: 'PASS', notes: '' },
      reliability: { status: 'PASS', notes: '' },
      maintainability: { status: 'FAIL', notes: 'Format violations present (format:check failed)' },
    },
  } satisfies QaGate;
}
