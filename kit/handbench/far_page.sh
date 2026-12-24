#!/bin/sh
# far_page.sh OUTDIR  (on a server, from the parallax folder): the hand practice page alone, built without public/
# (copy that beside it afterwards), for a frozen copy under try/.
set -e
cat > ${TMPDIR:-/tmp}/page.vite.config.mjs <<C
import { defineConfig } from '$(pwd)/node_modules/vite/dist/node/index.js'
import people from '$(pwd)/../kit/people/vite.js'
export default defineConfig({ root: '$(pwd)', publicDir: false, plugins: [people()], worker: { format: 'es' },
  build: { outDir: '$1', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { hands: '$(pwd)/hands.html' } } } })
C
cp ${TMPDIR:-/tmp}/page.vite.config.mjs ./page.vite.config.mjs
npx vite build -c page.vite.config.mjs
rm page.vite.config.mjs
