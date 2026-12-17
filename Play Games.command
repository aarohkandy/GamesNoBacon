#!/bin/zsh
set -eu
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "${0:A:h}"
if [[ -f launcher/server.mjs ]]; then cd launcher; fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null || ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 22 || (major === 22 && minor >= 13) ? 0 : 1)'; then
  print -u2 "This launcher needs Node.js 22.13 or newer and npm. Install them, then reopen Play Games."
  exit 1
fi
exec node ./server.mjs --open
