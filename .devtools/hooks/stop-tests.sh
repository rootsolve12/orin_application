#!/usr/bin/env bash
# Stop: run the unit tests; failures keep the session going.
cd "$(git rev-parse --show-toplevel)" || exit 0
out=$(npx vitest run 2>&1) || { echo "Unit tests fail; fix them before finishing:" >&2; echo "$out" | tail -25 >&2; exit 2; }
