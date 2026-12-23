import { defineConfig } from 'vite'
// @ts-expect-error plain JS plugin shared by the three games
import people from '../kit/people/vite.js'
export default defineConfig({
  plugins: [people()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rollupOptions: { input: { tactical: "index.html", roam: "roam.html", hands: "hands.html" } } },
  server: { host:'localhost',port:4783,strictPort:true },
})
