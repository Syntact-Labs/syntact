# Contributing to syntact

Thanks for your interest. This repository is the **public home** of syntact. Active
development is led by the maintainers; this guide covers how to run it locally and how to
propose changes. It's intentionally thin — it points at the docs that already exist rather
than duplicating them.

## Getting set up

```sh
npm run setup        # idempotent: checks Node ≥22.13, copies .env.example → .env, npm ci, typecheck smoke
cp .env.example .env # if not already done — fill in at least one provider key
```

Then follow the **"Verify the runtime"** procedure in the [README](README.md) to confirm you
have a working checkout (install → typecheck → lint → test → build → boot → invoke).

For the deeper architecture / pipeline orientation, read [`AGENTS.md`](AGENTS.md) and
[`docs/architecture/concepts/`](docs/architecture/concepts/).

## Proposing changes

- **Found a bug or have an idea?** Open an issue using the templates under
  [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE) — that's the best first step, and it
  lets us discuss direction before you invest in code.
- **Code contributions:** fork the repository, create a branch, and open a pull request
  against `main`. Keep PRs focused and link the issue they address. Maintainers review and
  may integrate accepted changes as part of their release workflow, so your change might land
  as part of a larger sync rather than a direct merge.

Before opening a PR, run the same checks CI runs:

```sh
npm run typecheck && npm run lint && npm run sync-registry -- --check && npm run test:coverage
```

Use `npm run format` (Biome) to apply formatting and `npm run lint:fix` for safe lint
auto-fixes. If you add or change behaviour, add or update the co-located `*.spec.ts` tests.

## A note on the live / e2e / dogfood suites

The `e2e:live`, `dogfood:*`, and related suites make **real LLM calls** and drive a private
maintainer-owned target repo using namespaced `CRED_*` credentials. They are **not** part of
this repo's CI and **will not run on forks** — public contributions are validated only by the
credential-free [`ci.yml`](.github/workflows/ci.yml) gate (`typecheck`, `lint`,
`sync-registry --check`, `test`). Don't worry if anything credential-dependent skips or fails
on your fork; that's expected.

## Reporting security issues

For anything security-sensitive, follow [`SECURITY.md`](SECURITY.md) — please **do not** open
a public issue.

By contributing, you agree that your contributions are licensed under the project's
[MIT License](LICENSE).
