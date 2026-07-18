import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { QaGate } from '../../agents/shared/finalise-output';

/**
 * Pure, `@mastra/core`-free deterministic helpers for the Stage-7 finalise STEP (task.43).
 *
 * The finalise step (`finalise-step.ts`) imports `@mastra/core` and so cannot be unit-tested under the
 * `node --experimental-strip-types` runner. These helpers carry the deterministic side-effect inputs the
 * step owns per ADR 0001 — loading the QA gate from disk, naming the DoD artifact idempotently, and
 * extracting the title / PR number — behind injectable IO so they ARE unit-tested (`finalise-deterministic.spec.ts`).
 *
 * Why deterministic-in-step (not agent-owned): in the task.39 dogfood run `finaliseTaskAgent` was *instructed*
 * to promote status + emit the DoD via tool-calls, but the non-deterministic LLM calls did not fire/persist,
 * so the item was left un-accepted with no DoD trail. The step now computes the gate + body itself and calls
 * the unit-tested `evaluateAcceptance` / `buildDodBody` helpers directly. [Source: task.43 §3, review #1/#2]
 */

/** Injectable directory reader — default over node:fs; specs override with a fixed list. */
export type DirReader = (dir: string) => string[];
/** Injectable file reader — default over node:fs; specs override with a fixed string. */
export type FileReader = (file: string) => string;

/** Default reader: a missing/unreadable dir ⇒ [] (pre-work state, not an error — mirrors qa-cycle.ts). */
export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');

// ---------------------------------------------------------------------------
// QA gate loading (work-item-agnostic — matches story.* AND task.* gate files)
// ---------------------------------------------------------------------------

// Matches the cycle number in `{base}.gate.{num}.{name}.yml` for either naming scheme
// (`task.43.gate.1.qa-story.yml` or `story.7.4.gate.2.qa-story.yml`).
const GATE_FILE_RE = /\.gate\.(\d+)\..+\.ya?ml$/;

// Reverse of `serializeGateYaml`'s `esc`, decoded in a SINGLE left-to-right pass so a literal
// backslash-then-n (`\\n`, emitted as `\\\\n`) never double-decodes into a real newline. task.94 taught
// `esc` to escape control chars (`\n` `\r` `\t`) into valid single-line YAML alongside the original `\"`
// and `\\`; this map is its exact inverse, keeping the serialize→parse round-trip byte-exact. [task.94]
const YAML_UNESCAPES: Record<string, string> = {
  '"': '"',
  '\\': '\\',
  n: '\n',
  r: '\r',
  t: '\t',
};

/** Reverse `serializeGateYaml`'s `esc` — strip the surrounding quotes + unescape; `null`/absent ⇒ undefined. */
function unquoteYaml(raw: string | undefined): string | undefined {
  if (!raw || raw === 'null') return undefined;
  return raw.slice(1, -1).replace(/\\(["\\nrt])/g, (_, c: string) => YAML_UNESCAPES[c]);
}

/**
 * Parse the `nfr_validation:` block that `serializeGateYaml` emits — one line per domain:
 * `  security: { status: PASS, notes: "…" }`. Returns `undefined` when no domain line is present
 * (an older / hand-rolled gate without the block), so the caller's NFR dimension degrades to
 * NEEDS_MANUAL_REVIEW exactly as before.
 *
 * task.92 — this is the plumbing that was missing: `parseGateYaml` previously parsed only the verdict +
 * waiver, so `loadFinaliseGate` always returned `nfr_validation: undefined` and finalise's Dimension-5
 * (`checkNfrValidation`) could only report the data absent. Parsing it here lets the gate's REAL NFR
 * content drive the assessment (story/task parity). [Source: task.92 §3 B′]
 */
const NFR_DOMAINS = ['security', 'performance', 'reliability', 'maintainability'] as const;
type NfrDomain = (typeof NFR_DOMAINS)[number];
type NfrEntry = { status: 'PASS' | 'CONCERNS' | 'FAIL'; notes: string | undefined };

// Combined-alternation marker for all four domain keys — a 2+-space-indented `<domain>:` key line.
// Precomputed once and scanned in a single `matchAll` pass by the tolerant fallback below (replaces
// per-domain + per-pair `new RegExp(...)` construction). The trailing `:` prevents a domain name from
// matching mid-scalar (`securityfoo:` etc. can't false-match `security`).
const NFR_MARKER_RE = /(?:^|\n)[ \t]{2,}(security|performance|reliability|maintainability):/g;

// Single-pass matcher for the `nfr_validation:` block's per-domain lines. The domain is captured via an
// alternation so one global `matchAll` scan replaces four per-iteration `new RegExp(...).exec` passes.
// `notes` is optional in the match (tolerant of a hand-rolled gate omitting it), though serializeGateYaml
// always writes it. Each line is indented two spaces under the `nfr_validation:` key — this is the strict,
// fast path for a serializer-written gate that is still in single-line flow-mapping form.
const NFR_DOMAIN_RE =
  /^\s{2}(security|performance|reliability|maintainability):\s*\{\s*status:\s*(PASS|CONCERNS|FAIL)\b(?:\s*,\s*notes:\s*(null|"(?:[^"\\]|\\.)*"))?\s*\}/gm;

/**
 * Best-effort `notes:` value extraction for the tolerant fallback below. Handles the double-quoted form
 * `serializeGateYaml` writes, a single-quoted form (a YAML re-quoting formatter), an explicit `null`, and
 * a bare scalar. Notes never drive the gate decision — only display — so this favours robustness over the
 * byte-exact round-trip the strict path guarantees. [task.95]
 */
function parseNotesValue(seg: string): string | undefined {
  const m = /notes:\s*(null|"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\n,}]*)/.exec(seg);
  if (!m) return undefined;
  const raw = m[1].trim().replace(/,\s*$/, '');
  if (raw === '' || raw === 'null') return undefined;
  if (raw.startsWith('"')) return unquoteYaml(raw);
  if (raw.startsWith("'")) return raw.slice(1, -1).replace(/''/g, "'"); // YAML single-quote unescape
  return raw;
}

/**
 * Tolerant fallback parse of the `nfr_validation:` block. A YAML pretty-printer (Prettier, a `yaml`
 * stringify pass, an editor auto-format) can rewrite the single physical line `serializeGateYaml` emits
 * (`  security: { status: PASS, notes: "…" }`) into a multi-line block form —
 *
 *     security:
 *       { status: PASS,
 *         notes: '…' }
 *
 * — and/or re-quote the notes. `NFR_DOMAIN_RE`, anchored to ONE physical line, then matches zero domains
 * and the WHOLE block is dropped ⇒ finalise reports branch-3 "NFR unassessed … (parse mismatch)". This was
 * observed live: the task.1 dogfood gate (an eslint/prettier task) was committed reformatted, all four
 * statuses clean `PASS`, yet parsed to `undefined`. Scanning the block per domain — tolerating newlines and
 * either quote style — recovers it. `status` is the only field the NFR dimension needs and is still matched
 * strictly to the enum (an off-enum status degrades to NEEDS_MANUAL_REVIEW exactly as before). [task.95 SC2]
 */
function parseNfrValidationTolerant(
  text: string,
): Partial<Record<NfrDomain, NfrEntry>> | undefined {
  const header = /^nfr_validation:[ \t]*$/m.exec(text);
  if (!header) return undefined;
  const after = text.slice(header.index + header[0].length);
  // The block ends at the next column-0 (non-indented) line, else EOF — nfr_validation is emitted last.
  const endM = /\n(?=\S)/.exec(after);
  const block = endM ? after.slice(0, endM.index) : after;

  // Single pass: collect every domain marker with the offset where its VALUE begins. Each domain's segment
  // runs from its value start to the NEXT marker's start (any domain), so status/notes can't bleed across.
  const markers = [...block.matchAll(NFR_MARKER_RE)].map((m) => ({
    domain: m[1] as NfrDomain,
    start: m.index,
    valueStart: m.index + m[0].length,
  }));
  const out: Partial<Record<NfrDomain, NfrEntry>> = {};
  let found = false;
  for (let i = 0; i < markers.length; i++) {
    const { domain, valueStart } = markers[i];
    if (out[domain]) continue; // first occurrence wins
    const segEnd = i + 1 < markers.length ? markers[i + 1].start : block.length;
    const seg = block.slice(valueStart, segEnd);
    const sm = /status:\s*(PASS|CONCERNS|FAIL)\b/.exec(seg);
    if (!sm) continue;
    found = true;
    out[domain] = { status: sm[1] as 'PASS' | 'CONCERNS' | 'FAIL', notes: parseNotesValue(seg) };
  }
  return found ? out : undefined;
}

export function parseNfrValidation(
  text: string,
): NonNullable<QaGate['nfr_validation']> | undefined {
  const out: NonNullable<QaGate['nfr_validation']> = {};
  let found = false;
  for (const m of text.matchAll(NFR_DOMAIN_RE)) {
    found = true;
    const domain = m[1] as NfrDomain;
    out[domain] = { status: m[2] as 'PASS' | 'CONCERNS' | 'FAIL', notes: unquoteYaml(m[3]) };
  }
  // Fill any domains the strict single-line matcher missed from the tolerant (reformatted) parse. A YAML
  // pretty-printer that multi-lines the block would otherwise drop it entirely ⇒ finalise branch-3. The
  // strict path takes precedence per domain, so a serializer-written single-line gate is byte-unchanged.
  // Short-circuit: skip the fallback entirely when the strict pass already captured all four domains (the
  // common story / single-line path) — no reformatted block can be present.
  if (Object.keys(out).length < NFR_DOMAINS.length) {
    const tolerant = parseNfrValidationTolerant(text);
    if (tolerant) {
      for (const domain of NFR_DOMAINS) {
        if (!out[domain] && tolerant[domain]) {
          out[domain] = tolerant[domain];
          found = true;
        }
      }
    }
  }
  return found ? out : undefined;
}

/**
 * Parse the verdict + waiver + nfr_validation out of a gate YAML emitted by `serializeGateYaml`
 * (hand-rolled, line-based — no YAML lib in the dep set, so we parse the fields
 * `acceptByGate` / `checkNfrValidation` / `buildDodBody` actually read).
 * Returns `null` when no `gate:` line is present (corrupt/empty file ⇒ caller treats as a missing gate).
 */
export function parseGateYaml(text: string): QaGate | null {
  const gm = /^gate:\s*(PASS|CONCERNS|FAIL|WAIVED)\b/m.exec(text);
  if (!gm) return null;
  const gate = gm[1] as QaGate['gate'];

  const result: QaGate = { gate };

  // `waiver: { active: true, reason: "…", approved_by: "…" }` OR `waiver: { active: false, reason: null, approved_by: null }`
  const wm =
    /^waiver:\s*\{\s*active:\s*(true|false)(?:\s*,\s*reason:\s*(null|"(?:[^"\\]|\\.)*")\s*,\s*approved_by:\s*(null|"(?:[^"\\]|\\.)*"))?\s*\}/m.exec(
      text,
    );
  if (wm) {
    result.waiver = {
      active: wm[1] === 'true',
      reason: unquoteYaml(wm[2]),
      approved_by: unquoteYaml(wm[3]),
    };
  }

  // task.92 — surface the gate's NFR content so finalise's Dimension-5 assesses it (was always undefined).
  const nfr = parseNfrValidation(text);
  if (nfr) result.nfr_validation = nfr;

  return result;
}

/**
 * Load the latest QA gate (highest cycle number) co-located in the work-item directory. Returns `null`
 * when no gate file exists — the caller then falls back to the persisted `state.lastQaGate` verdict.
 */
export function loadFinaliseGate(
  dirAbs: string,
  opts?: { readDir?: DirReader; readFile?: FileReader },
): QaGate | null {
  const readDir = opts?.readDir ?? defaultDirReader;
  const readFile = opts?.readFile ?? defaultFileReader;
  const entries = readDir(dirAbs); // read once — reused by the branch-1 warn below
  let best: string | null = null;
  let bestNum = -1;
  for (const name of entries) {
    const m = GATE_FILE_RE.exec(name);
    if (m && Number(m[1]) > bestNum) {
      bestNum = Number(m[1]);
      best = name;
    }
  }
  if (!best) {
    // task.94 SC1 (branch 1) — the work-item dir holds no `*.gate.*.yml`; finalise will fall back to the
    // verdict-only `state.lastQaGate` and its NFR dimension degrades to NEEDS_MANUAL_REVIEW. Warn so the
    // next occurrence of the 2026-07-09 task-path divergence is diagnosable from logs alone (no re-run).
    console.warn(
      `[finalise:loadFinaliseGate] no \`.gate.*.yml\` found in ${dirAbs} — ` +
        `NFR will be unassessed (verdict-only fallback). Files seen: ${entries.join(', ') || '(none)'}`,
    );
    return null;
  }
  try {
    return parseGateYaml(readFile(path.join(dirAbs, best)));
  } catch (err) {
    // task.94 SC1 (branch 2) — `parseGateYaml` cannot throw (pure regex; a `gate:`-less file returns null,
    // not an exception), so this only fires on a `readFileSync` race/permissions fault against a file that
    // `readDir` just enumerated. Retained + logged rather than swallowed so that race is not invisible.
    console.warn(
      `[finalise:loadFinaliseGate] failed to read gate file ${path.join(dirAbs, best)} — ` +
        `NFR will be unassessed. ${(err as Error).message}`,
    );
    return null;
  }
}

// ---------------------------------------------------------------------------
// DoD artifact naming (idempotent on re-entry)
// ---------------------------------------------------------------------------

const DOD_FILE_RE = /\.dod\.(\d+)\..+\.md$/;

// `buildWorkItemStem` (+ the `WorkItemKind` type) moved to the dependency-free shared module in task.44 so
// the gate/bug namers can share the SAME stem logic. Re-exported here so finalise-step.ts + this module's
// spec keep importing it from finalise-deterministic unchanged.
export { buildWorkItemStem, type WorkItemKind } from '../../agents/shared/work-item-stem.ts';

/**
 * Descriptive slug for the DoD filename, derived from the work-item directory basename by stripping the
 * `{stem}.` prefix (e.g. `task.43.finalise-accept-and-dod-fix` → `finalise-accept-and-dod-fix`).
 * Falls back to `finalise` when the basename does not carry a descriptive tail.
 */
export function deriveDodSlug(dirBasename: string, stem: string): string {
  const prefix = `${stem}.`;
  const tail = dirBasename.startsWith(prefix) ? dirBasename.slice(prefix.length) : '';
  return tail.length > 0 ? tail : 'finalise';
}

/**
 * Resolve the DoD artifact filename for the work-item directory. Idempotent: when a `*.dod.{N}.*.md`
 * already exists (re-entry / resume) the highest-numbered one is REUSED (overwritten in place — no
 * duplicate artifact); otherwise a fresh `{stem}.dod.1.{slug}.md` is returned.
 */
export function resolveDodArtifact(opts: {
  dirAbs: string;
  stem: string;
  slug: string;
  readDir?: DirReader;
}): { fileName: string; isReuse: boolean } {
  const readDir = opts.readDir ?? defaultDirReader;
  let best: string | null = null;
  let bestNum = -1;
  for (const name of readDir(opts.dirAbs)) {
    const m = DOD_FILE_RE.exec(name);
    if (m && Number(m[1]) > bestNum) {
      bestNum = Number(m[1]);
      best = name;
    }
  }
  if (best) return { fileName: best, isReuse: true };
  return { fileName: `${opts.stem}.dod.1.${opts.slug || 'finalise'}.md`, isReuse: false };
}

// ---------------------------------------------------------------------------
// Document field extraction
// ---------------------------------------------------------------------------

/** Read the `title:` field from a work-item doc's YAML frontmatter; `fallback` when absent. */
export function extractTitle(doc: string, fallback: string): string {
  const m = /^title:\s*"?(.+?)"?\s*$/m.exec(doc);
  return m ? m[1].trim() : fallback;
}

/** Extract the numeric PR id from a PR URL (`…/pull/123` or `…/pulls/123`); `null` when unparseable/empty. */
export function extractPrNumber(prUrl: string | null | undefined): number | null {
  if (!prUrl) return null;
  const m = /\/pulls?\/(\d+)/.exec(prUrl);
  return m ? Number(m[1]) : null;
}

/** True when the doc's frontmatter `status:` is exactly `accepted` — the re-read acceptance verification. */
export function isStatusAccepted(doc: string): boolean {
  return /^status:\s*accepted\s*$/m.test(doc);
}
