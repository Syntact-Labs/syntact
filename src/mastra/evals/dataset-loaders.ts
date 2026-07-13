/**
 * Pure dataset loaders for the offline eval harness — parse the project's own historical QA/review
 * artifacts into labelled `{ context, expected }` records used as ground truth.
 *
 * `@mastra/core`-free (only `node:fs` / `node:path`) so this module and its `.spec.ts` load under
 * `node --experimental-strip-types --test`. Parsing is line-/regex-based on purpose: the repo
 * deliberately ships no YAML library (gate files are hand-rolled by `serializeGateYaml`), so we extract
 * only the few fields the eval needs rather than pull in a new dependency.
 * [Source: agents/develop-story/qa-gate-output.ts §serializeGateYaml; project memory]
 */
import fs from 'node:fs';
import path from 'node:path';

export type GateDecision = 'PASS' | 'CONCERNS' | 'FAIL' | 'WAIVED';
export type Severity = 'low' | 'medium' | 'high';
export type ReviewVerdict = 'GO' | 'NO-GO (Revision)' | 'NO-GO (Rework)';

export interface GateRecord {
  id: string;
  sourceFile: string;
  /** Reconstructed prompt context (status_reason + findings) for replaying the gate decision. */
  context: string;
  expected: { decision: GateDecision; maxSeverity: Severity | null };
}

export interface ReviewRecord {
  id: string;
  sourceFile: string;
  context: string;
  expected: { verdict: ReviewVerdict; criticalCount: number | null; importantCount: number | null };
}

const GATE_DECISIONS: GateDecision[] = ['PASS', 'CONCERNS', 'FAIL', 'WAIVED'];
const SEVERITY_RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3 };

/** Recursively collect files under `roots` whose basename matches `pattern`. Missing roots are skipped. */
export function walkFiles(roots: string[], pattern: RegExp): string[] {
  const out: string[] = [];
  const visit = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable / missing dir — skip
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        visit(full);
      } else if (pattern.test(e.name)) {
        out.push(full);
      }
    }
  };
  for (const r of roots) visit(r);
  return out.sort();
}

// --- gate files (*.gate.*.yml) ---

/** Parse a single gate YAML's needed fields. Returns null when no recognised `gate:` decision found. */
export function parseGateFile(content: string, sourceFile = ''): GateRecord | null {
  const decisionMatch = content.match(/^gate:\s*([A-Z]+)\s*$/m);
  const decision = decisionMatch?.[1] as GateDecision | undefined;
  if (!decision || !GATE_DECISIONS.includes(decision)) return null;

  // top_issues severities: every `severity: <low|medium|high>` line (inside the top_issues block;
  // nfr_validation uses `status:`, not `severity:`, so a global severity scan is safe).
  const severities = [...content.matchAll(/^\s*severity:\s*(low|medium|high)\s*$/gm)].map(
    (m) => m[1] as Severity,
  );
  let maxSeverity: Severity | null = null;
  for (const s of severities) {
    if (maxSeverity === null || SEVERITY_RANK[s] > SEVERITY_RANK[maxSeverity]) maxSeverity = s;
  }

  const id =
    content.match(/^story:\s*"?([^"\n]+)"?\s*$/m)?.[1]?.trim() ?? path.basename(sourceFile, '.yml');
  const statusReason = content.match(/^status_reason:\s*"?(.+?)"?\s*$/m)?.[1] ?? '';
  const findings = [...content.matchAll(/^\s*finding:\s*"?(.+?)"?\s*$/gm)].map((m) => m[1]);

  const context = [
    `Story/task: ${id}`,
    statusReason && `Recorded status reason: ${statusReason}`,
    findings.length ? `Recorded findings:\n- ${findings.join('\n- ')}` : 'No findings recorded.',
  ]
    .filter(Boolean)
    .join('\n');

  return { id, sourceFile, context, expected: { decision, maxSeverity } };
}

export function loadGateDataset(roots: string[]): GateRecord[] {
  return walkFiles(roots, /\.gate\..*\.yml$/)
    .map((f) => {
      try {
        return parseGateFile(fs.readFileSync(f, 'utf8'), f);
      } catch {
        return null;
      }
    })
    .filter((r): r is GateRecord => r !== null);
}

// --- review files (*.review.*.md) ---

/** Normalise a recommendation/verdict string to the canonical reviewAgent verdict, or null. */
export function normaliseVerdict(raw: string): ReviewVerdict | null {
  const s = raw.toUpperCase();
  if (s.includes('REWORK')) return 'NO-GO (Rework)';
  if (s.includes('REVISION')) return 'NO-GO (Revision)';
  if (s.includes('READY TO IMPLEMENT') || /\bGO\b/.test(s)) return 'GO';
  return null;
}

/** Parse a review markdown's verdict + issue counts. Returns null when no confident verdict found. */
export function parseReviewFile(content: string, sourceFile = ''): ReviewRecord | null {
  // Prefer the explicit Recommendation line; fall back to a Verdict line.
  const recLine =
    content.match(/^\*\*Recommendation:\*\*\s*(.+)$/m)?.[1] ??
    content.match(/\bVerdict:\s*\**\s*([^\n*]+)/)?.[1] ??
    '';
  const verdict = normaliseVerdict(recLine);
  if (!verdict) return null;

  const toNum = (m: RegExpMatchArray | null): number | null =>
    m && m[1] !== undefined ? Number.parseInt(m[1], 10) : null;
  const criticalCount = toNum(content.match(/\*\*Critical Issues:\*\*\s*(\d+)/));
  const importantCount = toNum(content.match(/\*\*Important Issues:\*\*\s*(\d+)/));

  const id =
    content.match(/^task-ref:\s*(.+)$/m)?.[1]?.trim() ??
    content.match(/^story-ref:\s*(.+)$/m)?.[1]?.trim() ??
    path.basename(sourceFile, '.md');
  const summary =
    content.match(/##\s*Executive Summary\s*\n+([\s\S]{0,600}?)(\n##|\n\*\*|$)/)?.[1]?.trim() ?? '';

  return {
    id,
    sourceFile,
    context: [`Document: ${id}`, summary && `Recorded summary: ${summary}`]
      .filter(Boolean)
      .join('\n'),
    expected: { verdict, criticalCount, importantCount },
  };
}

export function loadReviewDataset(roots: string[]): ReviewRecord[] {
  return walkFiles(roots, /\.review\..*\.md$/)
    .map((f) => {
      try {
        return parseReviewFile(fs.readFileSync(f, 'utf8'), f);
      } catch {
        return null;
      }
    })
    .filter((r): r is ReviewRecord => r !== null);
}
