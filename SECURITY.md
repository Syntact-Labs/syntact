# Security Policy

## Supported versions

This project is developed on the `develop` branch and released from `main`. Security fixes
are applied to the latest released state only; there are no long-term support branches.

| Version | Supported |
| --- | --- |
| Latest `main` | ✅ |
| Older commits / forks | ❌ |

## Reporting a vulnerability

**Please do not open a public issue for security vulnerabilities.**

Report privately through one of:

- **GitHub Security Advisories** — use the repository's *Security → Report a vulnerability*
  ("Private vulnerability reporting") flow. This is preferred.
- **Email** — <gamaroff@gmail.com> with a description, reproduction steps, and impact.

Please include enough detail to reproduce the issue. We aim to acknowledge reports within a
few days and will keep you informed as we work on a fix. We ask that you give us a reasonable
window to remediate before any public disclosure.

## Credentials & secrets

`syntact` never stores secrets in the repository:

- No credentials have ever been committed, and `.env` is git-ignored (only `.env.example`, a
  placeholder template, is tracked).
- Runtime credentials are supplied at deploy time via a namespaced environment-variable
  contract — model-provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`,
  `DEEPSEEK_API_KEY`, …) and per-target git/tracker tokens
  (`CRED_<REF>_GIT_TOKEN`, `CRED_<REF>_GIT_USERNAME`, `CRED_<REF>_TRACKER_TOKEN`). See
  [`.env.example`](.env.example) for the full annotated list.
- The pipeline masks token-shaped strings in logs/artifacts (see `src/mastra/pipeline/scrub.ts`).

If you ever find a committed secret or a leak of a token through logs or generated artifacts,
please report it privately using the channels above.

## Server API surface

The Mastra server exposes a pipeline **trigger surface** (`/api/*`, incl. the workflow/agent API and
Studio) on port `4111`. Because a trigger call starts a run that spends model tokens and uses the
server's `CRED_*` git/tracker credentials, `syntact` ships a config-driven, **fail-closed** auth seam:

- Set `SYNTACT_API_AUTH_MODE=static-token` + `SYNTACT_API_AUTH_TOKEN=<secret>` to require a
  `Authorization: Bearer <token>` on `/api/*` (unauthenticated requests → `401`).
- The default (`SYNTACT_API_AUTH_MODE=none`) leaves the surface open for keyless local development but
  emits a loud boot-time WARNING so the exposure is never silent. **Enable auth (or network-isolate the
  port) before exposing `:4111` on any shared or staging network.**
- `GET /metrics` is intentionally open (`requiresAuth: false`); its control is network isolation.

Full contract: [`docs/deployment/deployment-contract.md`](docs/deployment/deployment-contract.md) §3a.
