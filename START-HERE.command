#!/bin/bash
# Double-click to start the Workforce Portal on this Mac.
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")" || exit 1
command -v npm >/dev/null || { echo "Install Node.js from https://nodejs.org first, then open this file again."; exit 1; }
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then npm install || exit 1; fi
node scripts/connect.mjs || { echo; echo "Setup did not finish. Fix the problem above, then open this file again."; exit 1; }
echo
echo "Starting. The app opens in your browser at http://localhost:3000"
echo "Keep this window open. Press Ctrl+C to stop the app."
( sleep 5; open "http://localhost:3000" ) &
npm run dev
