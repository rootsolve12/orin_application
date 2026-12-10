#!/usr/bin/env bash
set -euo pipefail

appium_pid=
cleanup() {
  if [[ -n "$appium_pid" ]]; then kill "$appium_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT

npx appium > appium.log 2>&1 &
appium_pid=$!
for ((i=0; i<45; i++)); do
  if curl -fsS http://127.0.0.1:4723/status >/dev/null; then break; fi
  sleep 1
done
curl -fsS http://127.0.0.1:4723/status >/dev/null
npm test
