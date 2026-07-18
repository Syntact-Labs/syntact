import { z } from 'zod';

/**
 * Pure, `@mastra/core`-free module for finaliseAgent DoD verification.
 *
 * Loads under `node --experimental-strip-types` (project test-runner constraint).
 * Imports only `zod` and `node:*`. The `finaliseAgent` itself (in `finalise-agent.ts`)
 * requires `@mastra/core` and therefore has no `.spec.ts`.
 * [Source: project memory — test-runner-strip-types-constraints; story.9.5.finalise-agent.md §Dev Notes]
 */

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

export const dodDimensionResultSchema = z.object({
  overall: z.enum(['PASS', 'FAIL', 'PARTIAL', 'NEEDS_MANUAL_REVIEW']),
  summary: z.string(),
  gaps: z.array(z.string()),
});

export type DodDimensionResult = z.infer<typeof dodDimensionResultSchema>;

export const finaliseOutputSchema = z.object({
  dimensions: z.object({
    ac: dodDimensionResultSchema,
    security: dodDimensionResultSchema,
    compliance: dodDimensionResultSchema,
    docs: dodDimensionResultSchema,
    nfr: dodDimensionResultSchema,
  }),
  accepted: z.boolean(),
  dodBody: z.string().nullable(),
  prNumber: z.number().nullable(),
  blocker: z.object({
    halted: z.boolean(),
    reason: z.string().nullable(),
  }),
});

export type FinaliseOutput = z.infer<typeof finaliseOutputSchema>;

// ---------------------------------------------------------------------------
// Gate type (consumed from qaStoryAgent output via qaCycleTool)
// ---------------------------------------------------------------------------

export interface NfrSubStatus {
  status: 'PASS' | 'CONCERNS' | 'FAIL';
  notes?: string;
}

export interface GateWaiver {
  active: boolean;
  reason?: string;
  approved_by?: string;
}

export interface QaGate {
  gate: 'PASS' | 'CONCERNS' | 'FAIL' | 'WAIVED';
  nfr_validation?: {
    security?: NfrSubStatus;
    performance?: NfrSubStatus;
    reliability?: NfrSubStatus;
    maintainability?: NfrSubStatus;
  };
  waiver?: GateWaiver;
  top_issues?: unknown[];
}

// ---------------------------------------------------------------------------
// Acceptance decision matrix (FR10)
// ---------------------------------------------------------------------------

/**
 * Returns `accepted: true` only when:
 *   - All five dimension `overall === 'PASS'`
 *   - Gate is `'PASS'` OR (`'WAIVED'` with `waiver.active === true`)
 * Any FAIL/PARTIAL/NEEDS_MANUAL_REVIEW dimension or FAIL/CONCERNS gate → `accepted: false`.
 * [Source: prd FR10; story.9.5.finalise-agent.md §Dev Notes "Acceptance decision matrix"]
 */
export function evaluateAcceptance(
  dimensions: FinaliseOutput['dimensions'],
  gate: QaGate | null | undefined,
): { accepted: boolean; gaps: string[] } {
  const gaps: string[] = [];

  // Check each dimension
  for (const [dim, result] of Object.entries(dimensions)) {
    if (result.overall !== 'PASS') {
      gaps.push(
        `Dimension '${dim}': ${result.overall} — ${result.gaps.join('; ') || result.summary}`,
      );
    }
  }

  // Check gate
  if (!gate) {
    gaps.push('QA gate: missing — cannot verify gate status');
  } else if (gate.gate === 'PASS') {
    // OK
  } else if (gate.gate === 'WAIVED') {
    if (!gate.waiver?.active) {
      gaps.push(`QA gate: WAIVED but waiver.active !== true — WAIVED path requires active waiver`);
    }
  } else {
    gaps.push(`QA gate: ${gate.gate} — gate must be PASS or WAIVED (with active waiver) to accept`);
  }

  return { accepted: gaps.length === 0, gaps };
}

/**
 * task.52 (Finding E) — GATE-AUTHORITATIVE acceptance. Acceptance is decided SOLELY by the deterministic
 * QA gate (the product of the Static / TestRunner / Lint gates + the QA judge): `accepted` iff the gate
 * is `PASS`, or `WAIVED` with an active waiver. The finalise AGENT's five DoD dimensions are NOT consulted
 * here — they proved unreliable (the agent's workspace read tool-calls don't fire, so it reports "no
 * gate/QA artifacts exist" and fails `ac` on the not-yet-promoted "In Progress" status, which finalise
 * itself flips — a circular veto of a genuinely-passing run; 2026-06-28 dogfood evidence). `evaluateAcceptance`
 * is retained for ADVISORY detail (logging + the DoD artifact body), not for the gating decision.
 * Mirrors the gate sub-check of `evaluateAcceptance` exactly, minus the dimension loop.
 */
export function acceptByGate(gate: QaGate | null | undefined): {
  accepted: boolean;
  gaps: string[];
} {
  const gaps: string[] = [];
  if (!gate) {
    gaps.push('QA gate: missing — cannot verify gate status');
  } else if (gate.gate === 'PASS') {
    // OK
  } else if (gate.gate === 'WAIVED') {
    if (!gate.waiver?.active) {
      gaps.push('QA gate: WAIVED but waiver.active !== true — WAIVED path requires active waiver');
    }
  } else {
    gaps.push(`QA gate: ${gate.gate} — gate must be PASS or WAIVED (with active waiver) to accept`);
  }
  return { accepted: gaps.length === 0, gaps };
}

// ---------------------------------------------------------------------------
// DoD body builder (FR10)
// ---------------------------------------------------------------------------

/**
 * Formats the full DoD body as a markdown string for the deterministic stage's
 * marker-keyed PR comment (edit-in-place on re-finalise, never duplicate).
 * Returns the body on the acceptance path; on the HALT path the caller passes null to dodBody.
 * [Source: .agents/skills/finalise/SKILL.md §Step 6–7; prd FR10]
 */
export function buildDodBody(
  dimensions: FinaliseOutput['dimensions'],
  gate: QaGate | null | undefined,
  storyTitle: string,
  prNumber: number | null,
): string {
  const rows = Object.entries(dimensions)
    .map(([dim, r]) => {
      const icon = r.overall === 'PASS' ? '✅' : r.overall === 'PARTIAL' ? '⚠️' : '❌';
      return `| ${dim.toUpperCase()} | ${icon} ${r.overall} | ${r.summary} |`;
    })
    .join('\n');

  const gateStatus = gate?.gate ?? 'UNKNOWN';
  const gateRow = `| QA Gate | ${gateStatus === 'PASS' || gateStatus === 'WAIVED' ? '✅' : '❌'} ${gateStatus} | ${
    gateStatus === 'WAIVED' && gate?.waiver
      ? `Waiver active — ${gate.waiver.reason ?? 'no reason provided'} (approved by ${gate.waiver.approved_by ?? 'unknown'})`
      : gateStatus === 'PASS'
        ? 'All NFR checks passed'
        : 'Gate did not pass'
  } |`;

  const prLine = prNumber ? `**PR**: #${prNumber}` : '**PR**: (not resolved)';

  return `## Definition of Done — ${storyTitle}

${prLine}

| Dimension | Status | Summary |
|-----------|--------|---------|
${rows}
${gateRow}

**Overall Verdict**: ✅ ACCEPTED — QA gate is ${gateStatus} (authoritative, task.52); the dimension rows above are advisory

<!-- finalise-canonical-summary -->`;
}

// ---------------------------------------------------------------------------
// DoD dimension helpers (4 ported + 1 new NFR)
// ---------------------------------------------------------------------------

/**
 * Checks AC traceability from the story document only (no PR diff — finaliseAgent has no git tool).
 * PASS requires: all Task checkboxes `[x]`, every AC maps to at least one completed task,
 * and Dev Notes confirms implementation coverage.
 * [Source: .agents/skills/finalise/references/finalise-dod-ac-prompt.md; story.9.5 Q3 decision]
 */
export function checkAcTraceability(story: string): DodDimensionResult {
  const gaps: string[] = [];

  // 1. Check for unchecked task checkboxes
  const unchecked = (story.match(/^- \[ \]/gm) ?? []).length;
  if (unchecked > 0) {
    gaps.push(
      `${unchecked} unchecked task checkbox(es) found — all tasks must be [x] before acceptance`,
    );
  }

  // 2. Check AC-to-task mapping: each numbered AC should have at least one task referencing it
  const acMatches = story.match(/^\d+\.\s+\*\*Given\*\*|\d+\.\s+[A-Z]/gm) ?? [];
  // Find ACs in the Acceptance Criteria section
  const acSection = /## Acceptance Criteria([\s\S]*?)(?=\n## )/m.exec(story);
  if (acSection) {
    const acNumbers = [...acSection[1].matchAll(/^(\d+)\./gm)].map((m) => m[1]);
    for (const acNum of acNumbers) {
      // Check if any task references this AC
      const taskRefRe = new RegExp(`\\(AC:.*?\\b${acNum}\\b`, 'i');
      if (!taskRefRe.test(story)) {
        gaps.push(
          `AC ${acNum} has no corresponding task reference — every AC must map to at least one task`,
        );
      }
    }
  } else {
    gaps.push('Acceptance Criteria section not found in story document');
  }
  void acMatches; // suppress unused variable

  // 3. Check Dev Notes confirms implementation coverage (Dev Agent Record present)
  if (!/## Dev Agent Record/m.test(story)) {
    gaps.push('Dev Agent Record section absent — implementation coverage not confirmed');
  }

  if (gaps.length === 0) {
    return {
      overall: 'PASS',
      summary:
        'All task checkboxes checked; every AC maps to a completed task; Dev Agent Record present.',
      gaps: [],
    };
  }
  return { overall: 'FAIL', summary: 'AC traceability gaps found.', gaps };
}

/**
 * Checks for OWASP-relevant security risks based on story type and content.
 * [Source: .agents/skills/finalise/references/finalise-dod-security-prompt.md]
 */
export function checkSecurity(story: string): DodDimensionResult {
  const storyType = /^story_type:\s*"?([^"\n]+)"?/m.exec(story)?.[1]?.toLowerCase() ?? '';
  const gaps: string[] = [];

  // Check if this is an auth/api story that needs security scrutiny
  const isAuthStory = /auth|security|password|token|jwt|oauth/i.test(
    storyType + story.slice(0, 500),
  );
  const isApiStory = /api|endpoint|http|rest|graphql/i.test(storyType);

  if (isAuthStory) {
    // Auth stories: verify hashing mentioned, no plain passwords
    if (!/bcrypt|argon2|scrypt|pbkdf2/i.test(story)) {
      gaps.push('Auth story: no password hashing library referenced (bcrypt/argon2/scrypt)');
    }
  }

  if (isApiStory) {
    // API stories: check for input validation mention
    if (!/validation|zod|class-validator|joi/i.test(story)) {
      gaps.push('API story: no input validation library referenced in Dev Notes or Tasks');
    }
  }

  // Check for obvious security anti-patterns in the story text
  if (/console\.log.*(?:password|token|secret)/i.test(story)) {
    gaps.push(
      'Story references logging sensitive data (password/token/secret) — review before acceptance',
    );
  }

  // Agents / backend-only story with no sensitive surface → PASS
  if (!isAuthStory && !isApiStory && gaps.length === 0) {
    return {
      overall: 'PASS',
      summary:
        'Backend/agent story with no auth or API surface; no OWASP-relevant risks identified.',
      gaps: [],
    };
  }

  if (gaps.length === 0) {
    return { overall: 'PASS', summary: 'Security checks passed for story type.', gaps: [] };
  }

  // Partial: concerns but not outright failures (no hard-stop patterns)
  return {
    overall: 'PARTIAL',
    summary: 'Security concerns found — review before acceptance.',
    gaps,
  };
}

/**
 * Checks for docs/changelog/OpenAPI updates.
 * [Source: .agents/skills/finalise/references/finalise-dod-compliance-prompt.md]
 */
export function checkCompliance(story: string): DodDimensionResult {
  const storyType = /^story_type:\s*"?([^"\n]+)"?/m.exec(story)?.[1]?.toLowerCase() ?? '';
  const gaps: string[] = [];

  // Pure agent/backend stories without user-visible changes typically need no changelog
  const needsChangelog = /ui|api|feature|endpoint|auth|schema|migration/i.test(storyType);

  if (needsChangelog) {
    // Check if changelog is mentioned in tasks or file list
    if (!/CHANGELOG|changelog/i.test(story)) {
      gaps.push('Story type may require a CHANGELOG entry — no changelog reference found in story');
    }
  }

  // Check if story is an API story that needs OpenAPI docs
  if (/api|endpoint/i.test(storyType) && !/openapi|swagger|spec\.ya?ml/i.test(story)) {
    gaps.push('API story: no OpenAPI/Swagger spec reference found in tasks or Dev Notes');
  }

  if (gaps.length === 0) {
    return {
      overall: 'PASS',
      summary: 'Compliance checks passed — no changelog or OpenAPI gaps for this story type.',
      gaps: [],
    };
  }
  return { overall: 'PARTIAL', summary: 'Compliance items require attention.', gaps };
}

/**
 * Checks documentation updates per story type.
 * [Source: .agents/skills/finalise/references/finalise-dod-docs-prompt.md]
 */
export function checkDocs(story: string): DodDimensionResult {
  const storyType = /^story_type:\s*"?([^"\n]+)"?/m.exec(story)?.[1]?.toLowerCase() ?? '';

  // Backend/agent stories — documentation update not required unless explicitly stated
  if (
    /agent|backend|mastra|workflow/i.test(storyType) ||
    /backend.*mastra/i.test(story.slice(0, 200))
  ) {
    // Check Dev Notes or File List for any doc update
    const hasDocRef = /README|docs\//i.test(story);
    return {
      overall: 'PASS',
      summary: hasDocRef
        ? 'Documentation references found in story.'
        : 'Backend/agent story — documentation updates not required beyond story artifacts.',
      gaps: [],
    };
  }

  // UI/API stories: check for user-facing docs
  const gaps: string[] = [];
  if (/ui|frontend|screen|component/i.test(storyType)) {
    if (!/screenshot|user guide|storybook|\bdoc(s)?\//i.test(story)) {
      gaps.push('UI story: no screenshots or user guide documentation referenced');
    }
  }

  if (gaps.length === 0) {
    return { overall: 'PASS', summary: 'Documentation checks passed.', gaps: [] };
  }
  return { overall: 'PARTIAL', summary: 'Documentation gaps found.', gaps };
}

/**
 * Fifth (new) DoD dimension: re-asserts NFR validation from the gate as an independent check.
 * All four NFR sub-statuses PASS → PASS.
 * Any FAIL → FAIL.
 * Only CONCERNS (no FAIL) → PARTIAL.
 * Missing/null gate → NEEDS_MANUAL_REVIEW.
 * [Source: prd FR10 ("4 ported + 1 added = 5"); story.9.5.finalise-agent.md §Dev Notes]
 */
export function checkNfrValidation(gate: QaGate | null | undefined): DodDimensionResult {
  if (!gate?.nfr_validation) {
    return {
      overall: 'NEEDS_MANUAL_REVIEW',
      summary: 'No QA gate or nfr_validation data available — NFR status cannot be verified.',
      gaps: ['NFR validation data absent from gate — manual review required'],
    };
  }

  const nfr = gate.nfr_validation;
  const domains = ['security', 'performance', 'reliability', 'maintainability'] as const;
  const gaps: string[] = [];
  let hasFail = false;
  let hasConcerns = false;

  for (const domain of domains) {
    const sub = nfr[domain];
    if (!sub) {
      gaps.push(`${domain}: not assessed in gate`);
      hasConcerns = true;
    } else if (sub.status === 'FAIL') {
      hasFail = true;
      gaps.push(`${domain}: FAIL${sub.notes ? ` — ${sub.notes}` : ''}`);
    } else if (sub.status === 'CONCERNS') {
      hasConcerns = true;
      gaps.push(`${domain}: CONCERNS${sub.notes ? ` — ${sub.notes}` : ''}`);
    }
  }

  if (hasFail) {
    return { overall: 'FAIL', summary: 'One or more NFR domains FAIL in the QA gate.', gaps };
  }
  if (hasConcerns) {
    return {
      overall: 'PARTIAL',
      summary: 'One or more NFR domains have CONCERNS in the QA gate.',
      gaps,
    };
  }
  return {
    overall: 'PASS',
    summary:
      'All four NFR domains (security, performance, reliability, maintainability) PASS in the QA gate.',
    gaps: [],
  };
}
