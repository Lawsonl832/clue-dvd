#!/bin/zsh
# Build and deploy the test worker, keeping earlier builds' /assets files so a start page the edge still serves from
# the previous deploy (a few seconds of propagation) never points at deleted files (blank screen). Owner item 117.
set -e
cd "${0:h}/.."
KEEP="/Volumes/MAC MINI/Claude Workspace/clue-app/build/asset-archive"
mkdir -p "$KEEP"
pnpm -s run build >/dev/null
rm -rf dist/client/images/board
cp -n dist/client/assets/* "$KEEP"/ 2>/dev/null || true
cp -n "$KEEP"/* dist/client/assets/ 2>/dev/null || true
# Trim the archive to files from the last 7 days.
find "$KEEP" -type f -mtime +7 -delete
pnpm exec wrangler deploy -c deploy/wrangler.test.jsonc 2>&1 | grep -iE "version id|error" || true
