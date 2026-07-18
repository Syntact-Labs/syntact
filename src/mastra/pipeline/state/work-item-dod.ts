import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Schema-driven Definition of Done (task.27). Separates machine-checkable
 * `deterministicConstraints` (file/section existence, test command) from
 * `semanticProperties` (LLM-judged qualities such as voice or technical backing).
 *
 * Parsed from a `dod-json` fenced block in the work-item document's `## Success Criteria`
 * section by `parseWorkItemDoD`. Shared by both the develop-task and develop-story pipelines
 * via `workItemStateExtensionSchema.workItemDod`. Zod-only (no `@mastra/core`) so this module
 * loads under `node --import tsx --test`.
 */
export const WorkItemDoDSchema = z.object({
  deterministicConstraints: z
    .object({
      requiredDocSections: z.array(z.string()).default([]),
      requiredFiles: z.array(z.string()).default([]),
      testCommandOverride: z.array(z.string()).optional(),
      // task.34 — Lint Gate policy. `lintCommandOverride` is a full command (e.g. `["npm","run","lint:ci"]`)
      // for repos whose lint script is not named `lint`; `failOnLint` flips the gate from advisory
      // (record-only, the shipped default) to blocking (synthesize a QaGate → qaFixAgent). Both optional —
      // an absent `dod-json` leaves the advisory default untouched. Siblings of `testCommandOverride`.
      //
      // task.36 — CHANGED-FILE SCOPING. A `lintCommandOverride` MAY include the generic `{{changed}}` token,
      // which the Lint Gate (qa-loop Step 2e) substitutes with the list of files this change touched
      // (`git diff --name-only <baseBranch>...HEAD`) before running. This is the supported path for a repo
      // with pre-existing lint debt to turn ON blocking safely: pair a scoped override with `failOnLint:true`,
      // e.g.
      //     { "deterministicConstraints": { "lintCommandOverride": ["npm","run","lint","{{changed}}"], "failOnLint": true } }
      // The gate then lints only the change's files, so a real violation routes to qaFixAgent while debt in
      // untouched files never blocks. Safe-degrade is automatic: an empty changeset SKIPs; a diff failure /
      // unresolvable base ref / over-cap changeset falls back to a whole-repo, advisory run (task.34 behaviour).
      // No `{{changed}}` token ⇒ byte-identical to task.34 (whole-repo). The token is generic — the repo's
      // command owns all tool/file-type knowledge; `pipeline/` only computes a diff and substitutes a token.
      lintCommandOverride: z.array(z.string()).optional(),
      failOnLint: z.boolean().optional(),
      // task.56 — Format Gate policy. The self-healing Format Gate (qa-loop Step 2f) is ADVISORY by
      // default: a `format:check` failure that the repo's `format:write` cannot auto-fix is recorded but
      // does NOT gate. Setting `failOnFormat: true` opts a doc into blocking (synthesize a QaGate →
      // qaFixAgent), mirroring `failOnLint`. Optional + absent ⇒ byte-equivalent to advisory. The HEALED
      // path (auto-fix succeeded) commits the formatting diff regardless of this flag.
      failOnFormat: z.boolean().optional(),
      // task.40 — Code-Review Gate opt-in. The diff-level `qaCodeReviewAgent` is ADVISORY by default:
      // its findings are surfaced (QA report + PR/issue comment) but never gate. Setting
      // `codeReviewBlocking: true` opts a doc into deterministic blocking — high-confidence correctness
      // bugs (`category:'bug'` + `confidence:'high'` only) are appended to the gate's `top_issues`, which
      // the unchanged `isQaGateExit` router then routes to qaFix. Optional + absent ⇒ byte-equivalent to
      // today (advisory). Sibling of `failOnLint` (same advisory-first → opt-in-blocking precedent).
      codeReviewBlocking: z.boolean().optional(),
      // task.98 — QA-loop early-accept opt-OUT. Early-accept (a `PASS` gate whose residual `top_issues`
      // are ALL `severity:'low'` exits the loop as accepted, residuals recorded as advisory) is ENABLED
      // by default. Setting `qaEarlyAccept: false` restores strict `PASS`+zero-issue exit semantics for
      // this doc (an all-low PASS then routes to qa-fix as before). Optional + absent ⇒ early-accept on.
      // Mirror of `codeReviewBlocking` (same dod-json → frontmatter → run-level precedence), except the
      // polarity is inverted: `false` is the escape hatch here (disable), whereas `code_review_blocking:
      // false` is the escape hatch there (also disable-a-gate). Sibling escape-hatch flag.
      qaEarlyAccept: z.boolean().optional(),
    })
    // zod v4 returns a `.default()` value as-is WITHOUT re-parsing, so the nested field
    // defaults below are NOT applied when the key is absent. Spell out the full default
    // object so an empty `dod-json` block (`{}`) yields populated `requiredDocSections` /
    // `requiredFiles` arrays — consumers (e.g. qa-loop Step 2c) call `.map` on them.
    .default({ requiredDocSections: [], requiredFiles: [] }),
  semanticProperties: z
    .array(z.object({ property: z.string(), condition: z.string() }))
    .default([]),
});
export type WorkItemDoD = z.infer<typeof WorkItemDoDSchema>;
/** Input shape (sub-fields optional pre-default) — matches how Mastra types `state.workItemDod`. */
export type WorkItemDoDInput = z.input<typeof WorkItemDoDSchema>;

/**
 * Parse a {@link WorkItemDoD} from the content of a task or story document.
 *
 * Scans for a ```dod-json``` fenced block anywhere after the `## Success Criteria` heading
 * (case-insensitive). Prose bullets in the section are NOT parsed — the fenced block is the
 * only machine-readable source.
 *
 * @returns the parsed DoD, or `null` when no `## Success Criteria` heading exists, no
 *          `dod-json` block follows it, the block is empty, or the JSON is invalid / fails
 *          schema validation. Never throws.
 */
export function parseWorkItemDoD(docContent: string): WorkItemDoD | null {
  const criteriaMatch = docContent.match(/^##\s+Success Criteria/im);
  if (!criteriaMatch || criteriaMatch.index == null) return null;

  const afterCriteria = docContent.slice(criteriaMatch.index + criteriaMatch[0].length);
  const blockMatch = afterCriteria.match(/```dod-json\s*\n([\s\S]*?)```/m);
  if (!blockMatch) return null;

  const jsonText = blockMatch[1].trim();
  if (!jsonText) return null;

  try {
    const raw: unknown = JSON.parse(jsonText);
    return WorkItemDoDSchema.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Filesystem-safe wrapper around {@link parseWorkItemDoD}: reads the file at `absFilePath`
 * and parses its DoD block. Returns `null` on any read error, a missing file, or parse
 * failure — never throws — so `resolveTaskStep` / `resolveStoryStep` can call it
 * unconditionally without a missing/unreadable doc failing the resolve step.
 *
 * @param absFilePath an absolute host path (the resolve steps pass `resolvedAbs` directly).
 */
export function safeParseWorkItemDoD(absFilePath: string): WorkItemDoD | null {
  if (!existsSync(absFilePath)) return null;
  try {
    const content = readFileSync(absFilePath, 'utf8');
    return parseWorkItemDoD(content);
  } catch {
    return null;
  }
}

/** Static Gate constraint shape — mirrors `StaticGateConstraints` in `gates/static-gate.ts`. */
export interface StaticGateConstraintsInput {
  requiredDocSections: string[];
  requiredFiles?: string[];
}

/**
 * Resolve the Static Gate constraints for a QA-loop cycle (task.27).
 *
 * When `workItemDod` carries deterministic constraints they take priority over `fallback`
 * (the docHeadings-derived defaults): `requiredFiles` are resolved **clone-rooted** against
 * `workingDir` — a relative entry would otherwise be `existsSync`-checked against the server
 * cwd by `static-gate.ts` and falsely FAIL, and a Static Gate FAIL is a direct terminal HALT.
 * Absolute entries pass through unchanged. When `workItemDod` is absent, `fallback` is returned
 * verbatim (byte-identical to the pre-task.27 behaviour).
 */
export function resolveStaticGateConstraints(
  // Accepts the input shape (optional sub-fields) so it composes with the state-typed
  // `state.workItemDod`; the `?? []` guards below normalise the missing-array cases.
  workItemDod: WorkItemDoDInput | undefined,
  fallback: StaticGateConstraintsInput,
  workingDir: string,
): StaticGateConstraintsInput {
  const dod = workItemDod?.deterministicConstraints;
  if (!dod) return fallback;
  return {
    requiredDocSections: dod.requiredDocSections ?? [],
    requiredFiles: (dod.requiredFiles ?? []).map((f) =>
      path.isAbsolute(f) ? f : path.join(workingDir, f),
    ),
  };
}

/** Resolved Lint Gate policy (task.34). `lintCommandOverride` is undefined unless the doc supplies one. */
export interface LintPolicy {
  lintCommandOverride?: string[];
  failOnLint: boolean;
}

/**
 * Resolve the Lint Gate policy for a QA-loop cycle (task.34) — the sibling of
 * {@link resolveStaticGateConstraints} for the lint command + block/advisory toggle.
 *
 * The per-document `dod-json` block (carried on `workItemDod.deterministicConstraints`) overrides the
 * caller's `fallback` (which is `{ failOnLint: false }` — advisory-first, the shipped default): a doc
 * that sets `failOnLint: true` opts into blocking, and `lintCommandOverride` names a non-`lint` script.
 * When `workItemDod` is absent the fallback is returned (byte-identical advisory behaviour). Unlike
 * `requiredFiles`, the command override needs no clone-rooting — it is a command, not a path.
 *
 * The returned `lintCommandOverride` is surfaced verbatim — it MAY carry a `{{changed}}` token (task.36).
 * This resolver does not interpret the token; the Lint Gate (qa-loop Step 2e) substitutes the change's
 * file set into it. See {@link WorkItemDoDSchema}'s `lintCommandOverride` doc for the scoped-blocking path.
 */
export function resolveLintPolicy(
  workItemDod: WorkItemDoDInput | undefined,
  fallback: { failOnLint: boolean },
): LintPolicy {
  const dod = workItemDod?.deterministicConstraints;
  return {
    lintCommandOverride: dod?.lintCommandOverride,
    failOnLint: dod?.failOnLint ?? fallback.failOnLint,
  };
}

/** Resolved Format Gate policy (task.56). `failOnFormat` flips a non-auto-fixable format failure from
 *  advisory (record-only, the shipped default) to blocking. Sibling of {@link LintPolicy}. */
export interface FormatPolicy {
  failOnFormat: boolean;
}

/**
 * Resolve the Format Gate policy for a QA-loop cycle (task.56) — the sibling of {@link resolveLintPolicy}.
 * The per-document `dod-json` block overrides the caller's `fallback` (`{ failOnFormat: false }` —
 * advisory-first, the shipped default): a doc that sets `failOnFormat: true` opts into blocking. When
 * `workItemDod` is absent the fallback is returned (byte-identical advisory behaviour). The HEALED path
 * (auto-fix succeeded) is independent of this flag — it always commits the formatting diff.
 */
export function resolveFormatPolicy(
  workItemDod: WorkItemDoDInput | undefined,
  fallback: { failOnFormat: boolean },
): FormatPolicy {
  const dod = workItemDod?.deterministicConstraints;
  return {
    failOnFormat: dod?.failOnFormat ?? fallback.failOnFormat,
  };
}

/** Resolved Code-Review Gate policy (task.40/task.50). `codeReviewBlocking` blocks high-confidence correctness bugs when true. */
export interface CodeReviewPolicy {
  codeReviewBlocking: boolean;
}

/**
 * Resolve the Code-Review Gate policy for a QA-loop cycle (task.50 — agent-skills v0.17.1 parity).
 *
 * Canonical resolution with run-level override + escape-hatch precedence:
 * - The per-document flag is `dod-json codeReviewBlocking ?? frontmatter` (dod-json beats frontmatter
 *   when both are present, preserving task.40's precedence).
 * - A per-document **`false`** is the escape hatch and **always wins** — it forces advisory even when the
 *   run-level default is blocking.
 * - Otherwise blocking applies when EITHER the run-level default is `true` (the pipeline default) OR the
 *   per-document flag is explicitly `true`.
 *
 * | run-level default | per-doc (dod-json ?? frontmatter) | result |
 * | --- | --- | --- |
 * | `true` | absent | blocking |
 * | `true` | `true` | blocking |
 * | `true` | `false` | advisory (escape hatch) |
 * | `false` | absent | advisory |
 * | `false` | `true` | blocking |
 * | `false` | `false` | advisory |
 */
export function resolveCodeReviewPolicy(
  workItemDod: WorkItemDoDInput | undefined,
  opts: { runLevelDefault: boolean; frontmatter: boolean | undefined },
): CodeReviewPolicy {
  const dodFlag = workItemDod?.deterministicConstraints?.codeReviewBlocking; // boolean | undefined
  const docFlag = dodFlag !== undefined ? dodFlag : opts.frontmatter; // boolean | undefined
  let codeReviewBlocking: boolean;
  if (docFlag === false) {
    codeReviewBlocking = false; // escape hatch — always wins
  } else if (opts.runLevelDefault || docFlag === true) {
    codeReviewBlocking = true;
  } else {
    codeReviewBlocking = false;
  }
  return { codeReviewBlocking };
}

/**
 * Tri-state read of the skill-compatible frontmatter switch `code_review_blocking` (task.50 parity).
 * Returns `true` / `false` / `undefined` (absent), so the resolver can distinguish an explicit
 * opt-out (the escape hatch) from an absent flag. Mirrors the skill grep exactly (line-anchored,
 * tab/space tolerant). Pure + zod-free — strip-types-safe and unit-testable.
 */
export function readCodeReviewBlockingFrontmatter(docContent: string): boolean | undefined {
  if (/^code_review_blocking:[ \t]*true[ \t]*$/m.test(docContent)) return true;
  if (/^code_review_blocking:[ \t]*false[ \t]*$/m.test(docContent)) return false;
  return undefined;
}

/**
 * Boolean detect of the skill-compatible frontmatter opt-in `code_review_blocking: true`.
 *
 * The `/qa-task` + `/qa-story` skills opt into code-review blocking via this **document frontmatter**
 * key (`code-review-prompt.md`: `grep -Eq '^code_review_blocking:[[:space:]]*true'`). Retained for
 * back-compat with existing imports/tests; delegates to the tri-state
 * {@link readCodeReviewBlockingFrontmatter}. Pure + zod-free — strip-types-safe and unit-testable.
 */
export function parseCodeReviewBlockingFrontmatter(docContent: string): boolean {
  return readCodeReviewBlockingFrontmatter(docContent) === true;
}

/** Resolved QA-loop early-accept policy (task.98). `enabled` gates whether a PASS+all-low gate exits the loop early. */
export interface QaEarlyAcceptPolicy {
  enabled: boolean;
}

/**
 * Resolve the QA-loop early-accept policy for a cycle (task.98).
 *
 * Full `code_review_blocking` mirror (review.1 Q2) — same run-level override + escape-hatch precedence
 * as {@link resolveCodeReviewPolicy}:
 * - The per-document flag is `dod-json qaEarlyAccept ?? frontmatter` (dod-json beats frontmatter).
 * - A per-document **`false`** is the escape hatch and **always wins** — it forces strict PASS+zero-issue
 *   exit semantics (early-accept OFF) even when the run-level default enables it.
 * - Otherwise early-accept is enabled when EITHER the run-level default is `true` (the pipeline default)
 *   OR the per-document flag is explicitly `true`.
 *
 * | run-level default | per-doc (dod-json ?? frontmatter) | result |
 * | --- | --- | --- |
 * | `true` | absent | enabled |
 * | `true` | `true` | enabled |
 * | `true` | `false` | disabled (escape hatch) |
 * | `false` | absent | disabled |
 * | `false` | `true` | enabled |
 * | `false` | `false` | disabled |
 *
 * Pure + zod-free branching — strip-types-safe and unit-testable.
 */
export function resolveQaEarlyAcceptPolicy(
  workItemDod: WorkItemDoDInput | undefined,
  opts: { runLevelDefault: boolean; frontmatter: boolean | undefined },
): QaEarlyAcceptPolicy {
  const dodFlag = workItemDod?.deterministicConstraints?.qaEarlyAccept; // boolean | undefined
  const docFlag = dodFlag !== undefined ? dodFlag : opts.frontmatter; // boolean | undefined
  let enabled: boolean;
  if (docFlag === false) {
    enabled = false; // escape hatch — always wins (restore strict zero-issue exit)
  } else if (opts.runLevelDefault || docFlag === true) {
    enabled = true;
  } else {
    enabled = false;
  }
  return { enabled };
}

/**
 * Tri-state read of the skill-compatible frontmatter switch `qa_early_accept` (task.98).
 * Returns `true` / `false` / `undefined` (absent), so the resolver can distinguish an explicit
 * opt-out (the escape hatch) from an absent flag. Mirrors {@link readCodeReviewBlockingFrontmatter}
 * exactly (line-anchored, tab/space tolerant). Pure + zod-free — strip-types-safe and unit-testable.
 */
export function readQaEarlyAcceptFrontmatter(docContent: string): boolean | undefined {
  if (/^qa_early_accept:[ \t]*true[ \t]*$/m.test(docContent)) return true;
  if (/^qa_early_accept:[ \t]*false[ \t]*$/m.test(docContent)) return false;
  return undefined;
}
