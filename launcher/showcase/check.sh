#!/bin/sh
set -eu
cd "$(dirname "$0")"
for file in ./*.mjs; do node --check "$file"; done
../../crosswind/node_modules/.bin/eslint ./*.mjs
../../crosswind/node_modules/.bin/tsc --allowJs --checkJs --noEmit --strict false --target ES2023 \
  --module ESNext --moduleResolution Bundler --skipLibCheck --typeRoots ../../crosswind/node_modules/@types \
  ./browser.d.ts ./*.mjs
node --test ./*.test.mjs
