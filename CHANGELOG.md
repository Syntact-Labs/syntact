# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-07-13

Initial public, source-available release of syntact — an AI development framework that runs a
software-development lifecycle as an agentic pipeline on the [Mastra](https://mastra.ai) runtime.

### Added

- **Pipeline** — `develop-story` / `develop-task` workflows that clone a target repo and drive it
  through review → develop → QA → PR → finalise, with LLM agents fenced by deterministic gates and
  a bounded QA loop (see [`ARCHITECTURE.md`](ARCHITECTURE.md)).
- **Per-role model tiers** — `code` / `review` / `analysis`, each overridable via `MODEL_TIER_*`,
  with provider seams (DeepSeek, Google, OpenModel, OpenRouter, OpenAI-compatible).
- **Scorers & offline eval harness** — grade the pipeline's own agents against recorded decisions.
- **Open-source scaffolding** — `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, and GitHub issue/PR templates.
- **Developer documentation** — `ARCHITECTURE.md`, a curated [`docs/README.md`](docs/README.md)
  index, an [extending guide](docs/development/extending-the-pipeline.md), architecture concepts,
  ADRs, runbooks, and deployment contracts.

[Unreleased]: https://github.com/Syntact-Labs/syntact/commits/main
[1.0.0]: https://github.com/Syntact-Labs/syntact/releases/tag/v1.0.0
