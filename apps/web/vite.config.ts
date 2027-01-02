import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Mirror the production same-origin proxy for local dev when using /api/v1.
      '/api': 'http://localhost:3000',
      // uploaded files (covers, avatars, attempts) live on the API, not on Vite
      '/uploads': 'http://localhost:3000',
    },
  },
})
