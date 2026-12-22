import { defineConfig } from 'vite'
export default defineConfig({
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rollupOptions: { input: { tactical: "index.html", roam: "roam.html", hands: "hands.html" } } },
  server: { host:'localhost',port:4783,strictPort:true },
})
