/**
 * Advisory findings → draft task-doc stub generator (task.67) — closes the detect→fix loop.
 *
 * Reads the findings JSON the e2e runners persist to `./.e2e/findings/*.json` on regression and renders,
 * per findings file (one file = one scenario), a DRAFT task-doc stub (`<scenario>.stub.md`) with pre-filled
 * frontmatter + Overview / Motivation / Regressed-fields / Success-Criteria, plus a suggested `/create-task`
 * invocation printed to stdout.
 *
 * DELIBERATELY ADVISORY [project memory — feedback-encapsulate-plan-as-task, task-registry-drift-pr-scope]:
 * it writes ONLY under gitignored `./.e2e/findings/` and NEVER creates a `docs/tasks/` dir, assigns a task
 * number, or mutates `task-registry.md` — numbering + review stay human-owned via the printed `/create-task`.
 *
 * Re-run safety: stubs are emitted as `*.stub.md`; the reader globs only `*.json`, so a re-run never
 * re-ingests its own output.
 *
 * Usage: `npm run e2e:findings`  (runs via `node --import tsx`).
 *
 * Kept `@mastra/core`-free (fs + `finding.ts`'s zod schema only), so `renderTaskStub` is unit-tested under
 * `node --experimental-strip-types --test` alongside the rest of the eval framework.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type Finding,
  type FindingSeverity,
  parseFindings,
} from '../../src/mastra/evals/finding.ts';

/** Where the runners persist findings and where stubs are written (gitignored). */
const FINDINGS_DIR = path.join('.e2e', 'findings');

const SEVERITY_RANK: Record<FindingSeverity, number> = { high: 3, medium: 2, low: 1 };
/** Map the group's top severity to a task-doc `priority:` value. */
const PRIORITY_BY_SEVERITY: Record<FindingSeverity, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

/** Highest severity across a group (defaults to `low` for an empty group — never called that way). */
function topSeverity(findings: Finding[]): FindingSeverity {
  return findings.reduce<FindingSeverity>(
    (top, f) => (SEVERITY_RANK[f.severity] > SEVERITY_RANK[top] ? f.severity : top),
    'low',
  );
}

/** Render one regressed field as a human-readable bullet (stage shown only when present). */
function fieldBullet(f: Finding): string {
  const stage = f.stage ? ` (stage: ${f.stage})` : '';
  return `- \`${f.field}\`${stage} — expected ${JSON.stringify(f.expected)}, got ${JSON.stringify(
    f.actual,
  )} _[${f.severity}]_`;
}

/**
 * task.96 — true when the findings describe an INFRA-terminated run (`terminalReason='infra-error'`): a
 * transport/infra blackout, not a substantive QA outcome. `run-e2e-live.ts` now branches on infra-error
 * BEFORE emitting findings, so this is defence-in-depth for any findings file that nonetheless carries
 * the reason — it must NOT be described as a QA regression. Matched tolerantly on the field name so a
 * dotted path (`stable.terminalReason`) is caught too.
 */
function isInfraTerminated(findings: Finding[]): boolean {
  return findings.some(
    (f) => /(^|\.)terminalReason$/.test(f.field) && String(f.actual) === 'infra-error',
  );
}

/**
 * task.86 — render the run-level terminal gate reason (from `findings[0].gateReason`) as a Markdown
 * section so a non-accepted run's stub names WHY the gate did not accept, without a re-run. Returns an
 * empty string when no gate reason was captured (pre-v6 report / no gate parsed), so the section is omitted.
 *
 * task.96 — for an INFRA-terminated run, do NOT render the (stale, cycle-N) substantive `gateReason`,
 * which would mis-direct a fixer to a code bug when the terminal cause was a network blip. Emit an
 * infra-terminated (inconclusive) label instead. `topFindings` is de-duped (a repeated finding — e.g.
 * `handleSubmit` twice — is listed once).
 */
function gateReasonSection(findings: Finding[]): string {
  // task.96 — infra-terminated: relabel as inconclusive, never as a substantive QA verdict.
  if (isInfraTerminated(findings)) {
    return `

## Terminal reason — infra-error (INCONCLUSIVE)

This run ended INCONCLUSIVELY: a transport/infra error (e.g. an \`ETIMEDOUT\` burst) exhausted the
bounded transport-retry, so the run degraded gracefully (\`terminalReason='infra-error'\`) rather than
crashing. This is **not** a QA non-acceptance and **not** a code defect — any gate verdict shown by an
earlier cycle is stale. **Re-run when connectivity is restored** before treating anything here as a bug.
`;
  }
  const gr = findings[0]?.gateReason;
  if (!gr) return '';
  const kind = gr.cosmetic ? 'cosmetic / non-actionable' : 'substantive';
  const sevs = Object.entries(gr.severities)
    .map(([s, n]) => `${s}: ${n}`)
    .join(', ');
  // task.96 — de-dup topFindings (a finding repeated across cycles/sources is listed once, order-preserved).
  const uniqueTopFindings = [...new Set(gr.topFindings)];
  const findingsList = uniqueTopFindings.length
    ? uniqueTopFindings.map((t) => `- ${t}`).join('\n')
    : '- _(no top_issues recorded)_';
  return `

## Terminal gate reason

The QA gate returned **${gr.verdict}** (${kind}) with **${gr.issueCount} issue(s)**${
    sevs ? ` — severities: ${sevs}` : ''
  }. Top findings:

${findingsList}
`;
}

export interface RenderStubOptions {
  /** The findings filename this stub was derived from (for the provenance note). */
  generatedFrom?: string;
  /** ISO date (YYYY-MM-DD) stamped into the frontmatter; injected so the render stays pure/testable. */
  date?: string;
  /**
   * task.72 — optional one-line live-run trend context (accept-rate / trend) embedded into the
   * Motivation section, sourced from `npm run live-report --json` via the `--context` flag. Injected so
   * the render stays pure/testable.
   */
  contextLine?: string;
}

/**
 * Render a DRAFT task-doc stub markdown string for one scenario's findings. Pure — no I/O, no clock — so it
 * is unit-testable. The `id`/`github_issue` are deliberately left as advisory placeholders for `/create-task`.
 */
export function renderTaskStub(
  scenario: string,
  findings: Finding[],
  options: RenderStubOptions = {},
): string {
  const { generatedFrom, date = 'UNSET', contextLine } = options;
  const variant = findings[0]?.variant ?? 'unknown';
  const frameworkSha = findings[0]?.frameworkSha ?? 'unknown';
  const priority = PRIORITY_BY_SEVERITY[topSeverity(findings)];
  const title = `Fix e2e regression in scenario "${scenario}" (${variant})`;
  const n = findings.length;
  const provenance = generatedFrom ? ` from \`${FINDINGS_DIR}/${generatedFrom}\`` : '';
  const motivationContext = contextLine ? `\n\n> **Live-run trend context:** ${contextLine}` : '';

  return `---
id: task.N # ADVISORY placeholder — assign a real number via /create-task
title: ${JSON.stringify(title)}
type: task
description: ${JSON.stringify(
    `Restore scenario "${scenario}" (${variant}) to its committed e2e baseline: ${n} structural field(s) regressed at framework ${frameworkSha}.`,
  )}
tags: [eval, e2e, regression, loop-to-fix]
category: infrastructure
status: planned
priority: ${priority}
created: ${date}
updated: ${date}
risk_level: low
epic: null
assignee: unassigned
github_issue: null
pr_number: null
---

# Task N — fix e2e regression: ${scenario}

> ⚠️ **Advisory draft** auto-generated by \`npm run e2e:findings\`${provenance}. It is NOT registered — no
> task number, no \`docs/tasks/\` dir, and no \`task-registry.md\` row were created. Assign a number and run
> the \`/create-task\` invocation below to formalise it.

## 1. Overview

The closed-loop e2e framework detected **${n} structural regression(s)** in scenario **${scenario}**
(variant **${variant}**) at framework commit \`${frameworkSha}\`: one or more \`stable\`/invariant fields of the
fresh \`RunReport\` no longer match the committed baseline.

## 2. Motivation

A committed baseline \`RunReport\` encodes the expected end-to-end behaviour of this scenario. A field
diverging means the framework's behaviour changed — either a genuine regression to fix, or an intentional
change whose baseline must be re-blessed under review. Either way it is actionable work, surfaced here so
the framework's own quality feeds the same create-task → develop-task cycle as everything else.${motivationContext}

## 3. Regressed fields

${findings.map(fieldBullet).join('\n')}${gateReasonSection(findings)}

## 9. Success Criteria

- [ ] Scenario **${scenario}** matches its committed baseline again — \`npm run e2e:file -- --check\` is green
      (or, for a \`live\` finding, the structural gate passes).
- [ ] Each regressed field above is either restored to its expected value OR the baseline is intentionally
      re-blessed (\`npm run e2e:file -- --update-baselines\`) with the change reviewed in the PR.
- [ ] Root cause identified and noted; \`npm test\` / \`typecheck\` / \`lint\` remain green.
`;
}

/** Escape a double-quoted shell/`/create-task` argument. */
function shellQuote(s: string): string {
  return `"${s.replace(/"/g, '\\"')}"`;
}

/** Minimal shape of `npm run live-report --json` output that this tool reads for trend context (task.72). */
interface LiveReportContext {
  scenarios?: {
    scenario: string;
    runCount: number;
    acceptRate: number;
    duration?: { trend?: string };
    tokens?: { trend?: string };
  }[];
}

/** Parse the CLI (`--context <live-report-json>` only). Throws on unknown flags / missing value. */
export function parseStubArgs(argv: string[]): { contextPath: string | null } {
  const rest = argv.slice(2);
  let contextPath: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const eq = a.indexOf('=');
    const flag = eq !== -1 ? a.slice(0, eq) : a;
    const inline = eq !== -1 ? a.slice(eq + 1) : undefined;
    if (flag === '--context') {
      const v = inline ?? rest[++i];
      if (v === undefined || v.length === 0) {
        throw new Error('--context requires a path to a `live-report --json` file');
      }
      contextPath = v;
    } else {
      throw new Error(`Unknown flag "${a}" (expected --context <live-report-json>)`);
    }
  }
  return { contextPath };
}

/** Build the one-line Motivation trend context for `scenario` from parsed live-report JSON (or undefined). */
export function contextLineFor(scenario: string, report: LiveReportContext): string | undefined {
  const agg = report.scenarios?.find((s) => s.scenario === scenario);
  if (!agg) return undefined;
  const pct = `${(agg.acceptRate * 100).toFixed(0)}%`;
  const dur = agg.duration?.trend ? `, duration trend ${agg.duration.trend}` : '';
  const tok = agg.tokens?.trend ? `, tokens trend ${agg.tokens.trend}` : '';
  return `scenario "${scenario}": ${agg.runCount} live run(s), accept-rate ${pct}${dur}${tok} (via \`npm run live-report --json\`)`;
}

function main(): void {
  let contextPath: string | null;
  try {
    ({ contextPath } = parseStubArgs(process.argv));
  } catch (err) {
    console.error('✖', err instanceof Error ? err.message : String(err));
    process.exitCode = 2;
    return;
  }

  let context: LiveReportContext | null = null;
  if (contextPath) {
    try {
      context = JSON.parse(readFileSync(contextPath, 'utf8')) as LiveReportContext;
    } catch (err) {
      console.warn(
        `⚠ --context ignored — could not read/parse ${contextPath}: ${(err as Error).message}`,
      );
    }
  }

  let entries: string[];
  try {
    entries = readdirSync(FINDINGS_DIR);
  } catch {
    console.log(
      `No findings directory (${FINDINGS_DIR}) — nothing to do. Run \`npm run e2e:file -- --check\` (or the live runner) to produce findings first.`,
    );
    return;
  }

  // Glob *.json ONLY — the *.stub.md we emit is deliberately excluded so a re-run never re-ingests its output.
  const jsonFiles = entries.filter((f) => f.endsWith('.json')).sort();
  if (jsonFiles.length === 0) {
    console.log(`No findings JSON in ${FINDINGS_DIR} — nothing to draft.`);
    return;
  }

  const date = new Date().toISOString().slice(0, 10);
  let drafted = 0;

  for (const file of jsonFiles) {
    // Isolate per-file parse failures — one malformed / schema-invalid findings JSON must not abort
    // drafting for the remaining valid scenarios. (FINDINGS_DIR is guaranteed to exist post-readdirSync,
    // so no mkdir is needed inside the loop.)
    let findings: Finding[];
    try {
      findings = parseFindings(readFileSync(path.join(FINDINGS_DIR, file), 'utf8'));
    } catch (err) {
      console.warn(`⚠ skipping ${file} — not a valid findings JSON: ${(err as Error).message}`);
      continue;
    }
    if (findings.length === 0) continue;
    const scenario = findings[0].scenario;

    const contextLine = context ? contextLineFor(scenario, context) : undefined;
    const stub = renderTaskStub(scenario, findings, { generatedFrom: file, date, contextLine });
    const stubPath = path.join(FINDINGS_DIR, `${path.basename(file, '.json')}.stub.md`);
    writeFileSync(stubPath, stub);
    drafted++;

    console.log(`✎ draft stub: ${stubPath} (${findings.length} finding(s))`);
    console.log(
      `  ↳ formalise: /create-task ${shellQuote(
        `Fix e2e regression in scenario "${scenario}"`,
      )}  # then paste the Overview/Success Criteria from ${stubPath}`,
    );
  }

  if (drafted === 0) {
    console.log('Findings files present but all empty — nothing to draft.');
    return;
  }
  console.log(
    `\nAdvisory only — ${drafted} draft stub(s) under ${FINDINGS_DIR}/. No docs/tasks/ dir or task-registry.md row was created.`,
  );
}

// Run only when executed directly (`npm run e2e:findings`), not when imported by the spec.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
