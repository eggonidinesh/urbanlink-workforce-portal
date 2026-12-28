#!/bin/bash
# Double-click to choose your own password for a demo login.
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")" || exit 1
clear
node --env-file=.env.local scripts/set-password.mjs
