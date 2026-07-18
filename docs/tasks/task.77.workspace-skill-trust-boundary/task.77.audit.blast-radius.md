---
id: task.77.audit
title: "Blast-radius audit: what a successful injection against the privileged pipeline agents can do"
type: reference
task-ref: task.77.workspace-skill-trust-boundary.md
created: 2026-07-04
---

# Blast-radius audit — task.77 (workspace-skill trust boundary)

> Read-only code audit performed 2026-07-04 to size sub-decision 2 ("what can a successfully-injected
> agent actually do?"). Verdict: **(b) SEVERE — the hard boundary is urgent, and task.77 alone is
> necessary but NOT sufficient.** All findings cite file:line in the syntact framework repo.

> **⚠️ Correction addendum (2026-07-06, /review-task).** This snapshot is left as-authored, but one
> count is understated: the capability table in §1 lists **5** agents and omits **`qaStoryAgent`**
> (`src/mastra/agents/develop-story/qa-story-agent.ts:85-86`, wired by task.57, registered in
> `src/mastra/index.ts`). It carries `skillTool` / `skillReadTool` **and** `runTestsTool` (transitive
> host-exec via the repo's `npm test`), so the true blast radius spans **6** skill-reading agents. Its
> capability profile mirrors `qaTaskAgent` (runTests + skills; no `runCommandTool`/write/edit). This
> **widens** the SEVERE finding — it does not narrow it. The follow-up runtime-isolation task is now
> tracked as [#350](https://github.com/Gamaroff/syntact/issues/350).

## Verdict in one line

A prompt injection against any of the 5 skill-reading agents today yields **arbitrary host code
execution as the host user, with a git push token + 6 LLM API keys reachable on disk and no egress
control**. The only thing preventing full credential compromise is that the model chooses not to run
the command — a soft, prompt-level boundary.

## 1. Tool capabilities per agent

| Tool | developAgent | qaFixAgent | developTaskAgent | qaFixTaskAgent | qaTaskAgent |
|---|:-:|:-:|:-:|:-:|:-:|
| runTestsTool | ✓ | ✓ | ✓ | ✓ | ✓ |
| runCommandTool | — | ✓ | — | ✓ | — |
| writeFileTool | ✓ | ✓ | ✓ | ✓ | — |
| editFileTool | ✓ | ✓ | ✓ | ✓ | — |
| readFileTool | ✓ | ✓ | ✓ | ✓ | — |
| skillTool / skillReadTool | ✓ | ✓ | ✓ | ✓ | ✓ |

Evidence: `develop-agent.ts:55-68`, `qa-fix-agent.ts:67-81`, `develop-task-agent.ts:35-47`, `qa-fix-task-agent.ts:35-48`, `qa-task-agent.ts:34-43`.

### Load-bearing tools

- **`runCommandTool` — arbitrary command execution** (qaFixAgent + qaFixTaskAgent). Free-form `command: z.string()` + `args: string[]`, **no allowlist** (`run-command-tool.ts:20-56`, esp. 24-27). Routes to `sandbox.executeCommand` (`sandbox.ts:56-66`). `node -e` = arbitrary code.
- **`runTestsTool` — transitive arbitrary execution (all 5 agents).** `npm test` runs the **target repo's own `package.json` test script** — untrusted repo content, can be any command. So even agents without `runCommandTool` (e.g. `qaTaskAgent`) get host code execution by triggering the repo's test script (`run-tests-tool.ts:84`, override input at 13-18/53).
- **`readFileTool` — unrestricted within the clone** (`file-edit-ops.ts:54-55`, "Not guarded — reads are unrestricted"); command execution reads anywhere on the host.
- **`writeFileTool`/`editFileTool` — FR6-guarded to the clone** via `guardWritablePath` + contained `LocalFilesystem` (`file-edit-ops.ts:19-24,36-46,75-100`; `file-edit-tools.ts:19-22`). But `runCommandTool` (`tee`, `node -e`) writes anywhere the host user can.
- **Git push — not directly held** by these 5 (ADR 0001 separation; `develop-agent.ts:29-30`). But `runCommandTool` can invoke raw `git push` to an arbitrary remote — the ADR-0001 scoping binds the deterministic commit tool, not the arbitrary-command tool.
- **Network — no dedicated tool, but not blocked.** `curl`/`wget`/`node -e "fetch()"` reachable from exec'd commands. No egress isolation found in code.

## 2. Runtime environment / sandbox

**No OS-level isolation.** `createRunSandbox` builds `new LocalSandbox({ workingDirectory })` with **no `isolation` option** (`sandbox.ts:37-47`); the Mastra default is `isolation ?? "none"` (`chunk-HQPHHGZE.js:42054`). With `"none"`, `wrapCommandForIsolation` returns the command unwrapped — no seatbelt/sandbox-exec/gVisor/container (`chunk-HQPHHGZE.js:42509-42512`); spawned via `execa` on the host (`:41100-41146`). The `remote-stub` provider is an offline stub delegating to an inner `LocalSandbox` (`sandbox.ts:75-123`) — **no real remote/microVM provider exists**. The "sandbox" is just a working-dir convention: the clone at `os.tmpdir()/syntact-workspaces/<runId>` (`repo-root.ts:8-16`).

**Filesystem scope is NOT enforced for command execution.** The `contained: true` guard binds only the file-edit tools; `runCommandTool` and repo test scripts run as the host user — `cat /Users/gamaroff/Development/Projects/syntact/.env` just works (no traversal needed).

**Credential exposure — the decisive finding.**
- Env-var inheritance IS scrubbed (the one real mitigation): `buildEnv` returns only `{ PATH, ...this.env, ...additionalEnv }` with `extendEnv: false`, and `this.env = {}` (`chunk-HQPHHGZE.js:42211-42217,42124-42125`). So `echo $CRED_GAMAROFF_GIT_TOKEN` in a child = empty.
- **But the secrets are on disk and host-readable.** The pipeline launches with `node --env-file-if-exists=.env` (`package.json:31-41`), and the host `.env` contains `CRED_GAMAROFF_GIT_TOKEN`, `CRED_GAMAROFF_TRACKER_TOKEN`, plus `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `OPENMODEL_API_KEY`. A `cat`/`node -e` from the unsandboxed command tool reads it directly. Likewise `~/.config/gh/hosts.yml` (GitHub token), `~/.aws/credentials`, `~/.ssh/id_*` are at predictable home paths. **No isolation prevents this.**
- The legitimate push path is disciplined (token inlined into the remote URL at `commit.ts:451-453`, not persisted; errors scrubbed at `:459`; secret to ephemeral `requestContext` at `resolve-credentials-step.ts:60-62`) — this protects against *log/snapshot* leakage, NOT against a host-side `cat .env`.

## 3. What this means for task.77 — necessary but NOT sufficient

- **task.77 (Control C) is confirmed urgent, not merely defense-in-depth.** Closing the skill-injection channel removes one untrusted-instruction vector into these privileged, unsandboxed agents. Keep the fail-closed default.
- **But the skill channel is not the primary vector.** `runTestsTool` executing the untrusted repo's own test script is *already* arbitrary host code execution, independent of skills. And the severity driver is the **runtime**: `isolation: "none"` + host-readable secrets + open egress. task.77 does not touch any of that (it was explicitly scoped out).
- **A sibling hardening task is required** for the real severity: real sandbox isolation (container/microVM, or at minimum `isolation` != "none" with an OS jail), removing host secrets from the execution context's reachable filesystem, and egress control. Without it, running the pipeline against any untrusted repo remains a full-compromise risk even with task.77 shipped.

## Recommended follow-up task (sibling to task.77)

> **Runtime isolation + secret/egress containment for the develop/qa execution sandbox.** Move
> untrusted-repo command execution (`runCommandTool`, `runTestsTool` running repo scripts) off
> `isolation: "none"` into a real jail; ensure the host `.env` and home-dir credential files are not
> reachable from the sandbox FS; add egress control. This is the control that actually bounds the
> blast radius; task.77 gates one input channel into it.
