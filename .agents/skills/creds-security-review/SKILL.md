---
name: creds-security-review
description: Read-only security review of changes to the credential / tracker-auth surface (auth/, tracker/creds.ts, *-factory.ts, *-adapter.ts) for token and secret leakage. Use when reviewing a diff/PR that touches credential handling, or when asked to "check this for leaked secrets/tokens". Proposes findings only — never edits.
---

Thin **Claude Code adapter** for the credential-security reviewer. The actual reviewer logic is
tool-neutral data in [`references/creds-security-review.prompt.md`](references/creds-security-review.prompt.md)
so any harness/model can use it; this SKILL.md just makes it reachable and isolated in Claude Code.
This skill is discoverable here via the `.claude/skills` → `.agents/skills` symlink — no
`.claude/agents/` directory and no Claude-specific reviewer logic. See
`docs/development/agent-tooling.md` for the convention.

## When to use

- A diff/PR touches `src/mastra/tools/develop-story/auth/` or `.../tracker/{creds,*-factory,*-adapter}.ts`,
  or anything that reads/stores/forwards/logs a token or secret.
- Trigger phrases: "review for leaked secrets", "creds security review", `/creds-security-review`.

## Workflow

1. Resolve the review target: a diff or commit range from the user (e.g. `git diff develop...HEAD`),
   or default to the working-tree diff against the default branch.
2. Read the neutral prompt at `references/creds-security-review.prompt.md` — it is the **single
   source of truth** for the persona, scope, checks, and output contract. Do not paraphrase it.
3. **Dispatch it to a read-only sub-agent** (the Explore/Task subagent) for an isolated,
   clean-context review: pass the prompt verbatim plus the resolved diff/range. This gives the
   subagent-like isolation without hardcoding a vendor subagent. (Other harnesses point their own
   equivalent mechanism at the same prompt file.)
4. Return the subagent's findings table/JSON to the user **unchanged**. Make no edits — this review
   is advisory; fixes are a separate, user-approved step.

## Notes

- Keep this adapter thin: all reviewer behavior lives in the neutral `*.prompt.md`. If the review
  criteria change, edit the prompt file, not this skill.
- The reviewer is strictly read-only by contract; do not let it (or yourself) modify files here.
