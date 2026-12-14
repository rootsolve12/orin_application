#!/usr/bin/env bash
# PostToolUse: after an edit to web code, typecheck and lint; errors go back to the agent.
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in *.ts|*.tsx|*.css) ;; *) exit 0 ;; esac
cd "$(git rev-parse --show-toplevel)" || exit 0
out=$(npx tsc -b 2>&1; npx oxlint --deny-warnings 2>&1 | grep -E "x |warning|error" )
if [ -n "$out" ]; then echo "Fix these before continuing:" >&2; echo "$out" | head -20 >&2; exit 2; fi
