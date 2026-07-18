// Shared credential-scrubbing helper (NFR8) for the pipeline. Plain string→string with NO imports,
// so it type-strips cleanly under `node --experimental-strip-types` and is safe to import from
// modules that must stay runtime-light (e.g. tracker/with-retry.ts, tools/commit.ts).
//
// Used by the git-push error path (tools/commit.ts) and the non-blocking tracker log seam
// (tracker/with-retry.ts) so the redaction guarantee is enforced uniformly across the credential
// surface — not left to chance on whether an SDK/transport error happens to embed a token.

/**
 * Mask embedded credentials in an error/log message. Targets credential SHAPES only (credentialed
 * URLs, bearer tokens, `Authorization` headers, and known GitHub/Slack token prefixes) so legitimate
 * diagnostics survive. Defense-in-depth: the token-prefix rules are a backstop that masks a known
 * secret even when it appears outside a recognised header.
 *
 * Rule order matters: `Bearer` runs before `Authorization` so an `Authorization: Bearer <jwt>`
 * value is masked in both words rather than leaving the token after the header keyword.
 */
export function scrub(message: string): string {
  return message
    .replace(/https?:\/\/[^@\s]+@/g, 'https://***@') // credentialed URL (parity with commit.ts)
    .replace(/\bBearer\s+[\w.\-=]+/gi, 'Bearer ***') // bearer tokens (incl. dotted JWTs)
    .replace(/\bAuthorization:\s*\S+/gi, 'Authorization: ***') // auth header value
    .replace(/\bgh[pousr]_[A-Za-z0-9]+/g, 'gh***') // GitHub token prefixes (ghp_/gho_/ghu_/ghs_/ghr_)
    .replace(/\bxox[baprs]-[A-Za-z0-9-]+/g, 'xox***'); // Slack token prefixes
}
