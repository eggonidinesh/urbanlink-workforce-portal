#!/bin/bash
# Double-click to publish the app on Vercel, or to publish a newer version.
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")" || exit 1
clear
[ -f .env.local ] || { echo "Open START-HERE.command first."; exit 1; }
node --env-file=.env.local scripts/go-live.mjs
