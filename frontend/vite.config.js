import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In dev, /api calls are forwarded to the FastAPI server on port 8000.
// base './' makes the build work from any folder, e.g. bereketwoldemichael.github.io/verselab/
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
