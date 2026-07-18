import { z } from 'zod';
import { buildWorkItemStem, type WorkItemKind } from './work-item-stem.ts';

/**
 * Pure, `@mastra/core`-free QA gate output core for `qaStoryAgent`.
 *
 * Imports only `zod` so this module loads under the configured test runner
 * (`node --experimental-strip-types --test "src/**\/*.spec.ts"`). All unit-testable
 * decision logic lives here; the `Agent` wrapper and `createTool` wrappers that import
 * `@mastra/core` have no `.spec.ts` and are verified by `tsc --noEmit` + throwaway harness.
 * [Source: project memory — test-runner-strip-types-constraints]
 */

export const GATE_VERDICT = ['PASS', 'CONCERNS', 'FAIL', 'WAIVED'] as const;
export const SEVERITY = ['low', 'medium', 'high'] as const;
export const NFR_STATUS = ['PASS', 'CONCERNS', 'FAIL'] as const;
export const OWNER = ['dev', 'sm', 'po'] as const;

/**
 * Normalise a runtime `nfr_validation.<domain>.status` to its canonical enum token before serialization.
 *
 * The Zod schema types `status` as `z.enum(NFR_STATUS)`, but the agent-output path is not always locally
 * re-validated: `generateStructured` (`pipeline/agents/require-agent-object.ts`) trusts Mastra's native
 * `result.object` without a local `safeParse`, so a non-canonical token can leak into the gate object —
 * a lowercase `pass`, a decorated `PASS (see notes)`, or one with trailing whitespace.
 * `serializeGateYaml` writes `status` RAW and `NFR_DOMAIN_RE` (`pipeline/steps/finalise-deterministic.ts`)
 * matches only the strict `(PASS|CONCERNS|FAIL)` alternation on a single physical line, so ONE off-enum
 * token drops the ENTIRE `nfr_validation` block on parse — finalise then reports the branch-3
 * "NFR unassessed — gate loaded but nfr_validation absent (parse mismatch)" divergence (task.95).
 *
 * Recovering the leading enum token here keeps the persisted bytes in the serializer's own invariant
 * format so the serialize↔parse round-trip survives. The match is word-boundary-anchored, so a genuinely
 * unmappable token (e.g. `NEEDS_MANUAL_REVIEW`) is returned UNCHANGED and still degrades to the safe
 * NEEDS_MANUAL_REVIEW fallback on parse — no over-broadening, no story-path behaviour change. [task.95 SC2]
 */
export function normalizeNfrStatus(raw: unknown): string {
  const upper = String(raw ?? '')
    .trim()
    .toUpperCase();
  const m = /^(PASS|CONCERNS|FAIL)\b/.exec(upper);
  return m ? m[1] : String(raw ?? '');
}

const topIssueSchema = z.object({
  id: z.string().describe('Standard prefix: SEC-/PERF-/REL-/TEST-/MNT-/ARCH-/DOC-/REQ-'),
  severity: z.enum(SEVERITY),
  finding: z.string(),
  suggested_action: z.string(),
  suggested_owner: z.enum(OWNER),
});

const nfrItemSchema = z.object({ status: z.enum(NFR_STATUS), notes: z.string() });

export const qaGateSchema = z.object({
  // Gate-file schema version — always 1. Modelled as z.number() (not z.literal(1)) because Google
  // Gemini's structured-output / tool-parameter JSON-schema dialect rejects numeric enum/const values
  // ("enum[0] (TYPE_STRING), 1" → HTTP 400). The version marker is owned by serializeGateYaml, which
  // hardcodes `schema: 1` in the persisted YAML regardless of this field. [Source: harness IV1 finding]
  schema: z.number().describe('Gate-file schema version (always 1)'),
  story: z.string().describe('"{epic}.{story}"'),
  story_title: z.string(),
  gate: z.enum(GATE_VERDICT),
  status_reason: z.string().describe('1–2 sentences'),
  reviewer: z.string().describe('e.g. "QA Story Agent"'),
  updated: z.string().describe('ISO-8601 timestamp'),
  top_issues: z.array(topIssueSchema),
  waiver: z.object({
    active: z.boolean(),
    // nullish (null | undefined): an inactive waiver commonly omits these, and LLM structuring often
    // emits them as absent rather than explicit null. serializeGateYaml normalises to null on write.
    reason: z.string().nullish(),
    approved_by: z.string().nullish(), // canonical gate field (epic AC calls it "approver")
  }),
  quality_score: z.number().int().min(0).max(100),
  evidence: z.object({
    tests_reviewed: z.number().int().min(0),
    risks_identified: z.number().int().min(0),
    trace: z.object({ ac_covered: z.array(z.number().int()), ac_gaps: z.array(z.number().int()) }),
  }),
  nfr_validation: z.object({
    security: nfrItemSchema,
    performance: nfrItemSchema,
    reliability: nfrItemSchema,
    maintainability: nfrItemSchema,
  }),
});
export type QaGate = z.infer<typeof qaGateSchema>;

// --- task.86 — distilled terminal gate reason (bounded, additive observability) ---

/**
 * Bounded, distilled reason for the terminal QA gate, derived purely from the gate's `top_issues`
 * roll-up. Persisted to `state.terminalGateReason` and surfaced additively in the RunReport
 * (`volatile.gateReason`), the live-trend row, and the non-accepted findings stub — so a committed
 * non-acceptance is diagnosable from committed artifacts alone, without a re-run.
 *
 * Observability only: NEVER read by gates/routing/finalise. Bounded to keep state/report small (mirrors
 * the `stageEvents` / `qaCycleCount` conventions): ≤3 findings, each ≤160 chars. [Source: task.86 Phase 1]
 */
export interface GateReason {
  verdict: (typeof GATE_VERDICT)[number]; // PASS | CONCERNS | FAIL | WAIVED
  issueCount: number;
  topFindings: string[]; // ≤ MAX_GATE_REASON_FINDINGS, each truncated to MAX_GATE_REASON_FINDING_LEN
  severities: Record<string, number>; // roll-up over top_issues, e.g. { low: 2, medium: 1 }
  cosmetic: boolean; // true ⇔ isNonActionableConcerns(gate) — passed in by the caller (single source)
}

const MAX_GATE_REASON_FINDINGS = 3;
const MAX_GATE_REASON_FINDING_LEN = 160;

/**
 * Distil a terminal `QaGate` into a bounded `GateReason`. Pure — the `cosmetic` flag is passed IN from
 * the call site (`isNonActionableConcerns(gate)` in qa-loop-body-step) so the cosmetic taxonomy stays
 * single-sourced in `qa-loop-check.ts` and is not duplicated here (mirrors the task.34 "one source of
 * truth" principle). Empty `top_issues` ⇒ `issueCount: 0` + an empty roll-up; the caller's `cosmetic`
 * argument still governs the flag (an empty CONCERNS is non-actionable ⇒ `cosmetic: true`, per
 * `isNonActionableConcerns`'s `[].every()` semantics). [Source: task.86 Phase 1]
 */
export function distilGateReason(gate: QaGate, cosmetic: boolean): GateReason {
  const issues = gate.top_issues ?? [];
  const severities: Record<string, number> = {};
  for (const issue of issues) {
    severities[issue.severity] = (severities[issue.severity] ?? 0) + 1;
  }
  return {
    verdict: gate.gate,
    issueCount: issues.length,
    topFindings: issues
      .slice(0, MAX_GATE_REASON_FINDINGS)
      .map((issue) => (issue.finding ?? '').slice(0, MAX_GATE_REASON_FINDING_LEN)),
    severities,
    cosmetic,
  };
}

// Clarification contract is shared across the develop-story agents — defined once in
// ./clarification.ts and re-exported here so this module's public surface is unchanged.
// [Source: prd FR28; consolidated from 9.1/9.3/9.4 duplicates]
import {
  type Clarification,
  clarificationSchema,
  isValidClarificationBatching,
} from './clarification.ts';

export { type Clarification, clarificationSchema, isValidClarificationBatching };

export const qaAgentOutputSchema = z.object({
  gate: qaGateSchema,
  clarity: z.object({
    deterministic: z
      .boolean()
      .describe('true when the gate rule resolved with no open human-decision point'),
    reason: z.string(),
  }),
  clarifications: z.array(clarificationSchema).max(12), // ≤3 batches × ≤4 questions
});
// Note: there is no `gateFile` field on the agent output. Persisting the gate to the canonical
// story.{epic}.{story}.gate.{num}.{name}.yml path is a DETERMINISTIC caller-side side-effect (ADR 0001) —
// the caller (Epic 10 step / harness) calls writeGateFile(out.gate) and owns the resulting path. The
// agent is a pure reasoning node that produces the gate object; it does not write files.
export type QaAgentOutput = z.infer<typeof qaAgentOutputSchema>;

// --- deterministic gate rule (the testable heart of AC1/AC3) ---

export interface DecideGateInput {
  riskScores?: number[];
  p0SecurityTestMissing?: boolean;
  p0TestMissing?: boolean;
  topIssues: { severity: (typeof SEVERITY)[number] }[];
  nfr: { status: (typeof NFR_STATUS)[number] }[];
  waiverActive?: boolean;
  /** true when severity/waiver/priority judgement is still open — makes gate non-deterministic */
  unresolvedDecision?: boolean;
}

/**
 * Deterministic gate rule applied depth-first, FAIL-first.
 * [Source: .claude/skills/qa-gate/SKILL.md §Gate Decision Criteria]
 *
 * Rule order (first match wins):
 *   WAIVED   — waiverActive
 *   FAIL     — risk ≥ 9  |  P0 security-test missing  |  high severity  |  NFR FAIL
 *   CONCERNS — risk ≥ 6  |  P0 test missing           |  medium severity|  NFR CONCERNS
 *   PASS     — everything within thresholds
 *
 * Note: risk ≥ 6 → CONCERNS is checked AFTER all FAIL rules — a maxRisk=7 combined with a
 * high-severity issue resolves to FAIL, not CONCERNS. [Source: story.9.3 §Task 1]
 */
export function decideGate(input: DecideGateInput): {
  gate: (typeof GATE_VERDICT)[number];
  deterministic: boolean;
  reason: string;
} {
  if (input.waiverActive) {
    return {
      gate: 'WAIVED',
      deterministic: !input.unresolvedDecision,
      reason: 'Issues explicitly waived',
    };
  }
  const maxRisk = Math.max(0, ...(input.riskScores ?? []));
  let gate: (typeof GATE_VERDICT)[number] = 'PASS';
  let reason = 'All checks within thresholds';

  if (maxRisk >= 9) {
    gate = 'FAIL';
    reason = `Risk score ${maxRisk} ≥ 9`;
  } else if (input.p0SecurityTestMissing) {
    gate = 'FAIL';
    reason = 'Security/data-loss P0 test missing';
  } else if (input.topIssues.some((i) => i.severity === 'high')) {
    gate = 'FAIL';
    reason = 'High-severity issue present';
  } else if (input.nfr.some((n) => n.status === 'FAIL')) {
    gate = 'FAIL';
    reason = 'NFR FAIL';
  } else if (maxRisk >= 6) {
    gate = 'CONCERNS';
    reason = `Risk score ${maxRisk} ≥ 6`;
  } else if (input.p0TestMissing) {
    gate = 'CONCERNS';
    reason = 'P0 test missing';
  } else if (input.topIssues.some((i) => i.severity === 'medium')) {
    gate = 'CONCERNS';
    reason = 'Medium-severity issue present';
  } else if (input.nfr.some((n) => n.status === 'CONCERNS')) {
    gate = 'CONCERNS';
    reason = 'NFR CONCERNS';
  }

  return { gate, deterministic: !input.unresolvedDecision, reason };
}

/**
 * Quality score formula: 100 − 20×FAILs − 10×CONCERNS, bounded 0–100.
 * FAILs = NFR FAILs + high-severity issues; CONCERNs = NFR CONCERNS + medium-severity issues.
 * [Source: .claude/skills/qa-gate/SKILL.md §Quality Score Calculation]
 */
export function calcQualityScore(
  nfr: { status: (typeof NFR_STATUS)[number] }[],
  topIssues: { severity: (typeof SEVERITY)[number] }[],
): number {
  const fails =
    nfr.filter((n) => n.status === 'FAIL').length +
    topIssues.filter((i) => i.severity === 'high').length;
  const concerns =
    nfr.filter((n) => n.status === 'CONCERNS').length +
    topIssues.filter((i) => i.severity === 'medium').length;
  return Math.max(0, Math.min(100, 100 - 20 * fails - 10 * concerns));
}

/**
 * Canonical gate-file name. Work-item-kind-aware (task.44): a task yields `task.{id}.gate.{num}.{name}.yml`
 * and a story yields `story.{epic}.{story}.gate.{num}.{name}.yml` — both off the shared `buildWorkItemStem`.
 * `kind` is optional: when omitted it falls back to `epic ? 'story' : 'task'`, so existing story callers
 * (which pass no `kind`) stay byte-identical. [Source: .claude/skills/qa-gate/SKILL.md §Naming Convention]
 */
export function gateFileName(o: {
  kind?: WorkItemKind;
  epic: string;
  story: string;
  num: number;
  name: string;
}): string {
  const stem = buildWorkItemStem({
    kind: o.kind,
    epicId: o.epic,
    storyId: o.story,
    workItemId: o.story,
  });
  return `${stem}.gate.${o.num}.${o.name}.yml`;
}

/**
 * Hand-rolled YAML emission — no YAML library in the dep set.
 * Precedent: line-based config parsing in `always-load-context.ts`.
 * [Source: package.json (no yaml/js-yaml); src/mastra/tools/develop-story/always-load-context.ts]
 */
// task.94 — escape table for a double-quoted YAML flow scalar, applied in a SINGLE pass over the source
// so an input backslash never double-escapes. Control chars (`\n` `\r` `\t`) are escaped so every emitted
// scalar stays on ONE physical line and is valid YAML (a raw newline inside a `{ … }` flow mapping is
// not); `unquoteYaml` (finalise-deterministic.ts) is the exact inverse. [task.94 SC3]
const YAML_ESCAPES: Record<string, string> = {
  '\\': '\\\\',
  '"': '\\"',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
};

export function serializeGateYaml(gate: QaGate): string {
  // Nullish-tolerant: a schema-valid gate always supplies these strings (`notes`/`status_reason`/… are
  // `z.string()`), but a loosened schema or unvalidated call site must NOT crash serialization on an
  // absent value — that would abort the gate write and leave finalise with no gate to load. [task.94 SC3]
  const esc = (s: string | null | undefined) =>
    `"${(s ?? '').replace(/[\\"\n\r\t]/g, (c) => YAML_ESCAPES[c])}"`;
  const lines: string[] = [];
  lines.push('schema: 1');
  lines.push(`story: ${esc(gate.story)}`);
  lines.push(`story_title: ${esc(gate.story_title)}`);
  lines.push(`gate: ${gate.gate}`);
  lines.push(`status_reason: ${esc(gate.status_reason)}`);
  lines.push(`reviewer: ${esc(gate.reviewer)}`);
  lines.push(`updated: ${esc(gate.updated)}`);
  lines.push(`quality_score: ${gate.quality_score}`);
  if (gate.top_issues.length === 0) {
    lines.push('top_issues: []');
  } else {
    lines.push('top_issues:');
    for (const i of gate.top_issues) {
      lines.push(`  - id: ${esc(i.id)}`);
      lines.push(`    severity: ${i.severity}`);
      lines.push(`    finding: ${esc(i.finding)}`);
      lines.push(`    suggested_action: ${esc(i.suggested_action)}`);
      lines.push(`    suggested_owner: ${i.suggested_owner}`);
    }
  }
  lines.push(
    gate.waiver.active
      ? `waiver: { active: true, reason: ${esc(gate.waiver.reason ?? '')}, approved_by: ${esc(gate.waiver.approved_by ?? '')} }`
      : 'waiver: { active: false, reason: null, approved_by: null }',
  );
  lines.push('evidence:');
  lines.push(`  tests_reviewed: ${gate.evidence.tests_reviewed}`);
  lines.push(`  risks_identified: ${gate.evidence.risks_identified}`);
  lines.push('  trace:');
  lines.push(`    ac_covered: [${gate.evidence.trace.ac_covered.join(', ')}]`);
  lines.push(`    ac_gaps: [${gate.evidence.trace.ac_gaps.join(', ')}]`);
  lines.push('nfr_validation:');
  for (const k of ['security', 'performance', 'reliability', 'maintainability'] as const) {
    const n = gate.nfr_validation[k];
    // Normalise status to its canonical enum token: an unvalidated agent-output path can leak a
    // non-canonical token that NFR_DOMAIN_RE would reject, dropping the whole block on parse (task.95).
    lines.push(`  ${k}: { status: ${normalizeNfrStatus(n.status)}, notes: ${esc(n.notes)} }`);
  }
  return lines.join('\n') + '\n';
}
