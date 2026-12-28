#!/bin/bash
# Shows the demo password and copies it, ready to paste into the sign-in page.
cd "$(dirname "$0")" || exit 1
p="$(sed -n 's/^DEMO_PASSWORD=//p' .env.local 2>/dev/null)"
[ -n "$p" ] || { echo "No demo password found."; exit 1; }
printf '%s' "$p" | pbcopy
clear
echo
echo "   Demo password:   $p"
echo
echo "   It is copied. Click the password box and press Cmd+V."
echo
