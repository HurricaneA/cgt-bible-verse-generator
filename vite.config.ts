import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  // mupdf (the chordsheet reader, in a worker) uses top-level await and loads
  // its WASM through import.meta.url, so it is left to the browser as is.
  build: { target: 'es2022' },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['mupdf'] },
})
