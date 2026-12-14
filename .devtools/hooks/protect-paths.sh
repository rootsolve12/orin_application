#!/usr/bin/env bash
# PreToolUse: block edits to env files and to migrations that already exist.
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in
  *.env|*.env.local|*/.env) echo "Blocked: $f holds environment values. Ask the person first." >&2; exit 2 ;;
esac
case "$f" in
  */supabase/migrations/*)
    if git ls-files --error-unmatch "$f" >/dev/null 2>&1; then
      echo "Blocked: $f is an applied migration. Add a new numbered migration instead." >&2; exit 2
    fi ;;
esac
