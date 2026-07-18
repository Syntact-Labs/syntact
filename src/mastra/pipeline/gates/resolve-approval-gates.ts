import { APPROVAL_GATE_NAMES, approvalGateEnum, type ApprovalGate } from './approval-gates.ts';

/**
 * Task 82 — shared opt-in approval-gate resolver, consumed by both HITL drivers:
 * `scripts/pipeline.ts` (interactive) and `scripts/e2e/run-e2e-live.ts` (dogfood cycle).
 *
 * Resolve the opt-in approval gates from an explicit CLI value (e.g. `--gates a,b`), falling back to an
 * env default (`PIPELINE_APPROVAL_GATES`), else none. The list is comma-split, trimmed, de-duped, and
 * validated against the canonical `approvalGateEnum`; an unknown name THROWS (fail-loud on misconfig).
 * Empty/absent ⇒ `[]` — the autonomous baseline (FR19), byte-identical to omitting the flag entirely.
 *
 * Imports the pure, `@mastra/core`-free `approval-gates.ts` ONLY, so its co-located `.spec.ts` loads
 * under the `node --experimental-strip-types` test runner. [project memory — test-runner-strip-types-constraints]
 *
 * @param explicit  A CLI-supplied comma list (e.g. the `--gates` flag value). Takes precedence over `env`.
 * @param env       The env fallback (defaults to `process.env.PIPELINE_APPROVAL_GATES`).
 * @returns         Validated, de-duped gate names in first-seen order; `[]` when neither is set.
 */
export function resolveApprovalGates(
  explicit?: string,
  env: string | undefined = process.env.PIPELINE_APPROVAL_GATES,
): ApprovalGate[] {
  const raw = (explicit ?? env ?? '').trim();
  if (!raw) return [];
  const seen = new Set<ApprovalGate>();
  for (const tok of raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const parsed = approvalGateEnum.safeParse(tok);
    if (!parsed.success) {
      throw new Error(
        `Unknown approval gate "${tok}" (expected one of: ${APPROVAL_GATE_NAMES.join(', ')})`,
      );
    }
    seen.add(parsed.data);
  }
  return [...seen];
}
