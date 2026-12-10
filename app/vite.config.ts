import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Spotify sign-in only accepts loopback-IP redirect URIs, never "localhost".
  server: { host: '127.0.0.1' },
})
