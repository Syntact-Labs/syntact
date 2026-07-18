// Jira TrackerAdapter core (Epic 8, Story 8.3). Implements Story 8.1's `TrackerAdapter` against Jira:
// ADF-rendered comment bodies (AC1), marker-keyed comment upsert (ADR 0001 invariant 4), and the
// ordered-candidate / no-fallback transition protocol ported verbatim from
// `.agents/skills/develop-story/references/jira-transition-protocol.md` (AC2/AC3). Priority is a
// deliberate no-op (AC4 / R3-3). Every mutating method is idempotent on re-entry and non-blocking
// (FR16) — a failure logs-and-returns, never throws.
//
// Spec'd + Jira-runtime-free on purpose: the adapter depends on the injected structural `JiraClient`
// seam, NOT a concrete Jira SDK type. The only Jira-client import lives in the thin `jira-factory.ts`.
// Runtime imports are limited to `./with-retry.ts` (value, `.ts` extension for the node:test loader);
// the 8.1 interface is `import type` (no extension), so this module type-strips under
// `node --experimental-strip-types` without pulling a provider runtime.

import { nonBlocking, withRetry } from './with-retry.ts';
import type {
  MarkerComment,
  PullRequestRef,
  TrackerAdapter,
  TrackerLogger,
  TrackerProvider,
} from './tracker-adapter';

// ── ADF rendering (AC1 / IV4) ──────────────────────────────────────────────────────────────────

interface AdfText {
  type: 'text';
  text: string;
}
interface AdfParagraph {
  type: 'paragraph';
  content: AdfText[];
}
/** The Atlassian Document Format doc shape the Jira REST v3 comment endpoints accept as a body. */
export interface AdfDoc {
  version: 1;
  type: 'doc';
  content: AdfParagraph[];
}

/**
 * Minimal markdown-free ADF renderer: the comment text as one paragraph, plus a trailing marker
 * paragraph when a `marker` token is supplied. The marker is how the upsert (below) finds an existing
 * comment on re-entry — Jira ADF has no hidden-comment node, so the marker rides as a visible
 * trailing paragraph and is searched verbatim. Paragraphs/text only — no full markdown→ADF parser
 * (out of scope; AC1 only requires a well-formed ADF doc).
 */
export function toADF(text: string, marker?: string): AdfDoc {
  const content: AdfParagraph[] = [{ type: 'paragraph', content: [{ type: 'text', text }] }];
  if (marker) content.push({ type: 'paragraph', content: [{ type: 'text', text: marker }] });
  return { version: 1, type: 'doc', content };
}

/**
 * Inverse of `toADF` used by the upsert's marker search: recover the concatenated plaintext of every
 * `type:'text'` leaf in a read-back ADF body. Defensive — tolerates `unknown`/foreign nodes (Jira
 * returns the full ADF tree on read) and never throws.
 */
function adfText(body: unknown): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const n = node as { type?: unknown; text?: unknown; content?: unknown };
    if (n.type === 'text' && typeof n.text === 'string') out.push(n.text);
    if (Array.isArray(n.content)) for (const child of n.content) walk(child);
  };
  walk(body);
  return out.join('');
}

// ── Jira REST response shapes (local interfaces, cast the parsed result — coding-standards#tools) ──

interface JiraTransition {
  id: string;
  name: string;
  to: { name: string };
}
interface JiraStatus {
  fields: { status: { name: string } };
}
interface JiraComment {
  id: string;
  /** ADF document on read — walked by `adfText` for the marker search. */
  body: unknown;
}

/**
 * Minimal structural Jira client the adapter depends on (injected, NOT a concrete SDK type). Only the
 * surface the adapter actually calls is declared; the real `jira.js` client (or a `fetch` wrapper) is
 * a structural superset adapted to this shape in `jira-factory.ts`, and the spec passes a hand-written
 * fake. Keeping the seam minimal keeps the spec free of the Jira runtime and keeps `tsc` honest.
 */
export interface JiraClient {
  getIssue(key: string): Promise<JiraStatus>;
  getComments(key: string): Promise<{ comments: JiraComment[] }>;
  addComment(key: string, body: AdfDoc): Promise<{ id: string }>;
  updateComment(key: string, commentId: string, body: AdfDoc): Promise<unknown>;
  getTransitions(key: string): Promise<{ transitions: JiraTransition[] }>;
  doTransition(key: string, transition: { id: string }): Promise<unknown>;
}

/** What `makeJiraAdapter` needs. `token`/`jiraBaseUrl` are resolved upstream (creds + run input). */
export interface JiraAdapterCtx {
  token: string;
  jiraBaseUrl: string;
  logger?: TrackerLogger;
}

const FINALISE = ['Done', 'Closed', 'Resolved'] as const;
const IN_PROGRESS = ['In Progress'] as const;
const WORK_STARTED_MARKER = 'tracker:work-started';

/** Accept a well-formed Jira issue key (`RB-15`, `PROJ-123`); anything else → `null` (warn + no-op). */
const JIRA_KEY_RE = /^[A-Za-z][A-Za-z0-9]*-\d+$/;
function issueKey(ref: string | undefined): string | null {
  if (!ref) return null;
  const trimmed = String(ref).trim();
  return JIRA_KEY_RE.test(trimmed) ? trimmed : null;
}

/**
 * Build the Jira `TrackerAdapter`. `client` is the injected structural seam; `ctx` carries the token,
 * base URL, and logger. Holds the ADF marker-keyed comment upsert and the adapter-owned transition
 * protocol port (read-before-write no-op + post-condition verify, R3-4) — callers invoke each method
 * exactly once (ADR 0001 invariant 4).
 */
export function makeJiraAdapter(client: JiraClient, ctx: JiraAdapterCtx): TrackerAdapter {
  const log: TrackerLogger = ctx.logger ?? {};

  /**
   * Resolve the issue key for a tracker op, classifying a non-resolution so logs stay calm. An ABSENT
   * ref (empty / whitespace) is the EXPECTED "this work item has no linked tracker issue" case — a
   * routine skip, logged at `debug`. A NON-EMPTY ref that yields no key is a genuine anomaly
   * (malformed input) and keeps the `warn`. Returns null in both cases so callers no-op. [tracker UX]
   */
  function resolveIssueKey(issueRef: string | undefined, op: string): string | null {
    const key = issueKey(issueRef);
    if (key !== null) return key;
    if (String(issueRef ?? '').trim() === '') {
      log.debug?.(`[tracker:jira] ${op}: no linked tracker issue — skipping`);
    } else {
      log.warn?.(`[tracker:jira] ${op}: unparseable issueRef '${issueRef}' — no-op`);
    }
    return null;
  }

  /** Marker-keyed ADF comment upsert: edit-in-place when a comment carrying `marker` exists, else add. */
  async function upsertComment(key: string, { marker, body }: MarkerComment): Promise<void> {
    const doc = toADF(body, marker);
    const { comments } = await client.getComments(key);
    const existing = comments.find((c) => adfText(c.body).includes(marker));
    if (existing) await client.updateComment(key, existing.id, doc);
    else await client.addComment(key, doc);
  }

  /**
   * Ordered-candidate, no-fallback transition protocol (ported verbatim from
   * `jira-transition-protocol.md`). The `for`/`break` + `if (!matched) return` IS the entire guard —
   * there is deliberately NO `else` that picks `transitions[0]`. The no-match branch is the single
   * most important behaviour (FR14): a logged skip, never a fallback, so an in-progress issue is never
   * silently reverted to a wrong state.
   */
  async function transition(key: string, candidates: readonly string[]): Promise<void> {
    // 1. read-before-write no-op (ADR 0001): already in a target status?
    const issue = await client.getIssue(key);
    const current = issue.fields.status.name;
    if (candidates.some((c) => c.toLowerCase() === current.toLowerCase())) return;

    // 2. fetch available transitions
    const { transitions } = await client.getTransitions(key);

    // 3. first candidate (in order) matching to.name then name (case-insensitive) wins
    let matched: JiraTransition | undefined;
    for (const c of candidates) {
      matched =
        transitions.find((t) => t.to.name.toLowerCase() === c.toLowerCase()) ??
        transitions.find((t) => t.name.toLowerCase() === c.toLowerCase());
      if (matched) break;
    }

    // 4. NO MATCH → log + skip, NO fallback (FR14 — the bug this protocol exists to prevent)
    if (!matched) {
      log.warn?.(
        `⚠️ No transition matching [${candidates.join(', ')}] for ${key}. ` +
          `Available: [${transitions.map((t) => t.to.name).join(', ')}]. Skipping.`,
      );
      return;
    }

    // 5. transition + post-condition verify (warn-and-continue on mismatch — adapter-owned, R3-4)
    await client.doTransition(key, { id: matched.id });
    const after = await client.getIssue(key);
    if (after.fields.status.name.toLowerCase() !== matched.to.name.toLowerCase()) {
      log.warn?.(
        `Jira ${key} transition to ${matched.to.name} did not stick (now ${after.fields.status.name}).`,
      );
    }
  }

  return {
    provider: 'jira' as TrackerProvider,

    async signalStart({ issueRef }) {
      const key = resolveIssueKey(issueRef, 'signalStart');
      if (key === null) return;
      await nonBlocking(
        async () => {
          await withRetry(() => transition(key, IN_PROGRESS));
          await withRetry(() =>
            upsertComment(key, { marker: WORK_STARTED_MARKER, body: '🚀 Work started.' }),
          );
        },
        log,
        'jira:signalStart',
        undefined,
      );
    },

    async transitionStatus({ issueRef, candidates }) {
      const key = resolveIssueKey(issueRef, 'transitionStatus');
      if (key === null) return;
      await nonBlocking(
        () => withRetry(() => transition(key, candidates)),
        log,
        'jira:transitionStatus',
        undefined,
      );
    },

    async setPriority({ issueRef, priority }) {
      // AC4 / R3-3 — deliberate no-op. Jira priority schemes are project-specific; auto-setting risks
      // overwriting team conventions. No Jira write at all.
      log.debug?.(
        `Jira priority not auto-set for ${issueRef} (${priority}) — project-specific scheme (R3-3).`,
      );
    },

    async openPR() {
      // AC8 — Jira tracks issues, not git PRs. PR creation against the git host is an 8.5 wiring
      // concern; here it is a logged no-op returning an empty PullRequestRef.
      log.debug?.(
        'Jira tracks issues, not PRs — openPR is a no-op for the Jira adapter (handled by the git host / 8.5).',
      );
      return { url: '' } as PullRequestRef;
    },

    async postPRComment({ pr, marker, body }) {
      // Jira has no separate PR-comment surface — a PR comment maps to an issue comment. The issue key
      // comes from pr.issueRef (the additive Option B widen); absent → warn + no-op (NO URL-parsing
      // heuristic). The 8.5 wiring populates pr.issueRef from the run's issue context before calling.
      const key = issueKey(pr.issueRef);
      if (key === null) {
        log.warn?.(
          '[tracker:jira] postPRComment: pr.issueRef absent or unparseable — no-op ' +
            '(Jira has no PR surface; the 8.5 wiring populates issueRef)',
        );
        return;
      }
      await nonBlocking(
        () => withRetry(() => upsertComment(key, { marker, body })),
        log,
        'jira:postComment',
        undefined,
      );
    },

    async postIssueComment({ issueRef, marker, body }) {
      const key = resolveIssueKey(issueRef, 'postIssueComment');
      if (key === null) return;
      await nonBlocking(
        () => withRetry(() => upsertComment(key, { marker, body })),
        log,
        'jira:postComment',
        undefined,
      );
    },

    async closeIssue({ issueRef }) {
      // AC8 — map to the finalise transition candidates through the one protocol port.
      const key = resolveIssueKey(issueRef, 'closeIssue');
      if (key === null) return;
      await nonBlocking(
        () => withRetry(() => transition(key, FINALISE)),
        log,
        'jira:closeIssue',
        undefined,
      );
    },

    async moveBoard({ issueRef, column }) {
      // AC8 — a Jira board column IS the issue status, so map to a single-candidate transition.
      const key = resolveIssueKey(issueRef, 'moveBoard');
      if (key === null) return;
      await nonBlocking(
        () => withRetry(() => transition(key, [column])),
        log,
        'jira:moveBoard',
        undefined,
      );
    },
  };
}
