#!/bin/sh
# Freeze the current commit as a playtest build with its own URL: http://localhost:5392/vN/
# The snapshot is exported from git (not the working tree) and is never changed afterwards.
set -e
cd "$(dirname "$0")/.."
REL="${CATAPULT_RELEASES:-$HOME/orca/workspaces/catapult-game/pteropod-releases}"
mkdir -p "$REL"
N=$(( $(ls "$REL" | grep -c '^v[0-9]*$' || true) + 1 ))
SHA=$(git rev-parse --short HEAD)
mkdir "$REL/v$N"
git archive HEAD | tar -x -C "$REL/v$N"
cp -R node_modules "$REL/v$N/node_modules"
echo "v$N $SHA $(date '+%H:%M')" >> "$REL/index.txt"
chmod -R a-w "$REL/v$N"
if ! lsof -nP -iTCP:5392 -sTCP:LISTEN >/dev/null 2>&1; then
  ROOT="$REL" PORT=5392 nohup node serve.js >/tmp/catapult-releases.log 2>&1 &
  echo $! > /tmp/catapult-releases.pid
fi
echo "http://localhost:5392/v$N/  (commit $SHA)"
