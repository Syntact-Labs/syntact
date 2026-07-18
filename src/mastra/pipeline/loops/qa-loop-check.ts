// Pure, `@mastra/core`-free QA-loop exit-condition helpers (Story 10.4).
//
// Imports nothing — safe to load directly in `qa-loop-check.spec.ts` under
// `node --experimental-strip-types --test`. Mirrors the `develop-loop-check.ts` pure-helper pattern
// (Story 10.3): the cycle cap and all state mutations live in `qa-loop-body-step`; these predicates
// only read. [Source: story.10.4 Tasks 2 & 6; ADR 0001]

/** QA-loop cycle cap (NFR1). Enforced inside qa-loop-body-step, NOT by `.dountil`. */
export const MAX_QA_CYCLES = 5;

/**
 * Pure exit predicate for the `.dountil` QA loop.
 *
 * Returns `true` (exit) when the loop body set `state.qaHalted` — which it does for ALL terminal
 * conditions, both successful exits (PASS+empty / WAIVED+documented) and HALTs (cap, truncated,
 * unfixable diff, PR-diverged, qa-fix blocker). Returns `false` otherwise, including the initial
 * state where `qaHalted` is unset.
 *
 * Called as:  .dountil(qaLoopBodyStep, (state) => shouldExitQaLoop(state))
 *
 * MUST remain side-effect-free — no state writes, no I/O. [Source: story.10.4 §QA Loop Exit Predicate]
 */
export function shouldExitQaLoop(state: { qaHalted?: boolean }): boolean {
  return state.qaHalted === true;
}

/**
 * Pure gate-exit decision (R3-19). Returns `true` when the gate is a SUCCESSFUL terminal:
 *   - `PASS` with zero `top_issues`, OR
 *   - `WAIVED` with `waiver.active === true` AND a documented reason AND approver.
 *
 * A `WAIVED` gate alone (even `active: true`) is NOT an exit if `reason` or `approved_by` is
 * empty/null — it routes to the qa-fix path. Likewise `PASS`-with-issues, `CONCERNS`, and `FAIL`
 * return `false`. Typed structurally (no `@mastra/core` / zod import) so the qa-loop-body-step gate
 * decision is unit-testable under the strip-types runner. [Source: story.10.4 AC; R3-19; Task 6 fixtures]
 */
export function isQaGateExit(gate: {
  gate: string;
  top_issues: readonly unknown[];
  waiver: { active: boolean; reason?: string | null; approved_by?: string | null };
}): boolean {
  if (gate.gate === 'PASS' && gate.top_issues.length === 0) return true;
  if (
    gate.gate === 'WAIVED' &&
    gate.waiver.active === true &&
    gate.waiver.reason &&
    gate.waiver.approved_by
  ) {
    return true;
  }
  return false;
}

/**
 * Pure early-accept predicate (task.98): `true` when the gate is `PASS` and EVERY `top_issue` is
 * `severity: 'low'` — i.e. the judge accepted the tree and left only advisory low-severity polish.
 *
 * Distinct from {@link isQaGateExit} (PASS + ZERO issues): this fires on PASS + NON-EMPTY + all-low.
 * Routing such a gate to qa-fix is what produced the trigger-run churn (dogfood 2026-07-10 run3,
 * syntact-dogfood PR #67: a cycle-1 PASS/score-100 with two LOW "acceptable as-is" findings drove 4
 * more QA cycles / ~1.54M tokens, one of which introduced a regression a later cycle had to remove).
 * The loop body treats a match as a SUCCESSFUL terminal exit (accepted) with the residual lows recorded
 * as advisory.
 *
 * Blocking signals CANNOT reach here: high-confidence code-review findings drive `gate.gate = 'FAIL'`
 * at the call site BEFORE this check (task.40/50), and deterministic Static/Test/Lint/Format gate
 * failures never yield `PASS`. An empty `top_issues` returns `false` (that is `isQaGateExit`'s exit, not
 * this one). Any `medium`/`high` — or a missing/unknown severity string — returns `false`
 * (conservative: a non-`'low'` severity is NEVER treated as low). The scope is deliberately broad —
 * PASS ∧ non-empty ∧ every issue `severity:'low'`, with NO non-dev-owned / non-code-edit carve-out
 * (unlike {@link isNonActionableConcerns}); an explicit decision (review.1 Q1) to maximise the token
 * saving. MUST remain side-effect-free. [Source: task.98 Phase 1; review.1 Q1; review.2]
 */
export function isQaGateEarlyAccept(gate: {
  gate: string;
  top_issues: readonly {
    // Optional fields (as in isNonActionableConcerns) so a full gate `top_issue` literal — and the
    // archived trigger-run gate replays in the spec — assign without an excess-property error. The
    // predicate only reads `severity`.
    id?: string;
    severity: string;
    finding?: string;
    suggested_owner?: string | null;
    suggested_action?: string | null;
  }[];
}): boolean {
  if (gate.gate !== 'PASS') return false;
  if (gate.top_issues.length === 0) return false; // that is isQaGateExit's exit, not early-accept
  return gate.top_issues.every((i) => i.severity === 'low');
}

/**
 * `true` when an issue is owned by the dev agent — the only owner `qaFixAgent` can act on.
 *
 * Mirrors `prioritizeIssues` (`agents/shared/qa-fix-output.ts`), which filters `top_issues` to
 * `suggested_owner === 'dev'` because "sm/po items are not code-fixable by the dev agent". This is the
 * single source of truth for "code-fixable by the dev agent"; a non-dev issue produces a no-op qa-fix
 * diff. [Source: task.58 §Phase 2; qa-fix-output.ts prioritizeIssues]
 */
export function isDevOwned(owner: string | null | undefined): boolean {
  return owner === 'dev';
}

/**
 * Conservative heuristic: `true` when a free-text `suggested_action` reads as an explicit code-edit
 * directive (add/remove/rename/refactor/…).
 *
 * The gate schema gives `suggested_action` NO machine-readable taxonomy (it is `z.string()`), so this
 * is a deliberate safety net that errs toward "actionable": it returns `true` whenever a direct code
 * verb is present, so a low/non-dev issue that nonetheless describes a concrete code change is NOT
 * silently short-circuited past qa-fix. Advisory verbs (consider/document/review/clarify/monitor/track)
 * do not match. [Source: task.58 — surface map: suggested_action is free-text, no enum]
 */
const CODE_EDIT_DIRECTIVE =
  /\b(add|remove|delete|drop|rename|refactor|extract|inline|implement|replace|rewrite|throw|return|wrap|cast|annotate|migrate|guard|null-check|sanitiz|sanitis|escape|encode|import|export|edit|patch)\b/i;

export function mapsToCodeEdit(action: string | null | undefined): boolean {
  if (!action) return false;
  return CODE_EDIT_DIRECTIVE.test(action);
}

/**
 * Pure classifier (task.58): `true` when a judge `CONCERNS` carries NOTHING `qaFixAgent` can act on, so
 * routing it to qa-fix would produce a no-op diff and dead-end at the generic `qa-empty-diff`
 * "unfixable" HALT. Non-actionable ⇔ the gate is `CONCERNS` AND EVERY `top_issue` is simultaneously:
 *   - `low` severity (any `medium`/`high` ⇒ a real concern ⇒ still routes to qa-fix), AND
 *   - NOT dev-owned (`suggested_owner !== 'dev'` ⇒ qa-fix cannot act — see `isDevOwned`), AND
 *   - NOT an explicit code-edit directive (`mapsToCodeEdit` safety net over the free-text action).
 *
 * Empty `top_issues` ⇒ `[].every(...) === true` ⇒ non-actionable. This is an EXPLICIT, pinned decision
 * (an advisory CONCERNS listing nothing has nothing to act on), asserted in the spec — not an
 * incidental side-effect of `every()` on an empty array.
 *
 * The third definitional condition — "all deterministic gates PASS/SKIP this cycle" — is NOT encoded
 * here (that state is not part of the gate object); it is enforced at the call site in
 * `qa-loop-body-step.ts` via `!hadDeterministicGateSignalThisCycle` (plus a first-pass `resumeData`
 * guard so the in-memory flag is never read on a resume where the gates did not re-run). MUST remain
 * side-effect-free. [Source: task.58 §Phase 2; review.1 I1/I2; review.2 §6; review.3 CR-1/CR-2]
 */
export function isNonActionableConcerns(gate: {
  gate: string;
  top_issues: readonly {
    // `id` / `finding` are part of the real `GateIssue` shape (qa-gate-output.ts) but unused here; they
    // are declared so a full gate top_issue — and test literals carrying them — assign without an
    // excess-property error. The predicate only reads severity / suggested_owner / suggested_action.
    id?: string;
    severity: string;
    finding?: string;
    suggested_owner?: string | null;
    suggested_action?: string | null;
  }[];
}): boolean {
  if (gate.gate !== 'CONCERNS') return false;
  return gate.top_issues.every(
    (i) =>
      i.severity === 'low' && !isDevOwned(i.suggested_owner) && !mapsToCodeEdit(i.suggested_action),
  );
}

/**
 * A `format:check`/formatting verb appearing anywhere in the judge's free-text finding. The judge
 * has no machine-readable taxonomy for its findings (see `mapsToCodeEdit`), so — as there — this is a
 * conservative text signal, deliberately narrow to formatting so a non-format concern never matches.
 * (`\bformat\b` already matches "format" inside "format:check" — `:` is a word boundary — so no
 * separate `format:check` alternative is needed.)
 */
const FORMAT_SIGNAL = /\b(format|formatting|prettier|biome)\b/i;

/**
 * Filename-like tokens (`name.ext`, incl. paths) mentioned inline in a finding, used to test artifact
 * ownership. Captures ANY extension — NOT just `.md`/`.ya?ml` — so a co-named consumer-source file
 * (e.g. `src/index.ts`, `package.json`) is SEEN and can then DISQUALIFY the gate via
 * `files.every(isGeneratedArtifact)`; narrowing to artifact extensions would let a source file hide
 * next to an artifact in one finding and mask a real format failure (the R2 risk). The `{2,8}` extension
 * length excludes prose abbreviations like `e.g.` / `i.e.` (single-letter "extensions"). [task.83 CR-1-1]
 */
const FILENAME_TOKEN = /[\w./-]+\.[a-z0-9]{2,8}\b/gi;

/**
 * Pure classifier (task.83): `true` when a judge `CONCERNS` is EXCLUSIVELY about the *formatting* of the
 * pipeline's OWN generated artifacts (impl report / gate / qa / review / bug / dod), and therefore was
 * formed against a tree the pre-judge `formatGeneratedArtifacts` pass has since cleaned — so terminating
 * it as `concerns-unfixable` at cycle 1 (task.83 root cause) is a self-inflicted non-acceptance rather
 * than a real dev-actionable signal. Deliberately narrow so consumer-source format failures stay terminal
 * exactly as before:
 *   - the gate is `CONCERNS`, AND
 *   - `top_issues` is NON-empty (an empty CONCERNS is the `isNonActionableConcerns` case, not this one), AND
 *   - EVERY issue simultaneously (a) reads as a formatting concern (`FORMAT_SIGNAL` over finding +
 *     suggested_action) AND (b) names at least one filename token, ALL of whose named files are generated
 *     artifacts (`isGeneratedArtifact`). An issue that names a consumer-source file (e.g. `src/foo.ts`) —
 *     or that names no file at all — makes the whole gate NOT a generated-artifact-only format concern.
 *
 * `isGeneratedArtifact` is injected (not imported) so this module keeps its zero-import, strip-safe
 * property. MUST remain side-effect-free. [Source: task.83 Phase 3; risk R2 — scope leniency strictly.]
 */
export function isGeneratedArtifactFormatConcern(
  gate: {
    gate: string;
    top_issues: readonly {
      severity: string;
      finding?: string;
      suggested_action?: string | null;
    }[];
  },
  isGeneratedArtifact: (name: string) => boolean,
): boolean {
  if (gate.gate !== 'CONCERNS') return false;
  if (gate.top_issues.length === 0) return false;
  return gate.top_issues.every((i) => {
    const text = `${i.finding ?? ''} ${i.suggested_action ?? ''}`;
    if (!FORMAT_SIGNAL.test(text)) return false;
    const files = text.match(FILENAME_TOKEN) ?? [];
    // Must name ≥1 file, and every named file must be a generated artifact — a single consumer-source
    // filename (or no filename) disqualifies the whole gate, keeping real source format failures terminal.
    return files.length > 0 && files.every((f) => isGeneratedArtifact(f));
  });
}
