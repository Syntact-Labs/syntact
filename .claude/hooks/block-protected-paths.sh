#!/usr/bin/env bash
#
# PreToolUse guard — deny edits to generated artifacts and secrets.
#
# Reads the hook payload JSON on stdin and inspects the target path. Exit code 2 with a
# message on stderr is the Claude Code convention for a *blocked* PreToolUse call.
#
# This is the Claude Code ADAPTER for the repo's "do not edit" rules stated in AGENTS.md:
#   - never edit `.mastra/` or `src/mastra/public/` (git-ignored runtime output)
#   - never commit `.env`/secrets (only `.env.example` is tracked)
# Other harnesses are not bound by this file — they must provide their own equivalent guard.
# See docs/development/agent-tooling.md.
set -euo pipefail

payload="$(cat)"

# Extract the target path from the tool input. Node is guaranteed (package.json engines: >=22.13).
file_path="$(printf '%s' "$payload" | node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d));
  process.stdin.on("end", () => {
    try {
      const j = JSON.parse(s);
      const ti = j.tool_input || {};
      // Edit/Write/MultiEdit use file_path; NotebookEdit uses notebook_path.
      process.stdout.write(String(ti.file_path || ti.notebook_path || ti.path || ""));
    } catch {
      process.stdout.write("");
    }
  });
')"

# Non-file tool or unparsable payload → nothing to guard.
[ -z "$file_path" ] && exit 0

# Match on a path with any leading "./" stripped.
rel="${file_path#./}"

deny() {
  echo "Refusing to edit '$file_path' — $1." >&2
  echo "(blocked by .claude/hooks/block-protected-paths.sh; see docs/development/agent-tooling.md)" >&2
  exit 2
}

# Explicitly allow the tracked placeholder before the secret rule.
case "$rel" in
  .env.example | */.env.example) exit 0 ;;
esac

case "$rel" in
  .env | */.env | .env.* | */.env.*)
    deny "secrets are never committed; only .env.example is tracked" ;;
  .mastra/* | */.mastra/*)
    deny ".mastra/ is git-ignored runtime output (do not edit generated artifacts)" ;;
  src/mastra/public/* | */src/mastra/public/*)
    deny "src/mastra/public/ is git-ignored runtime output (do not edit generated artifacts)" ;;
esac

exit 0
