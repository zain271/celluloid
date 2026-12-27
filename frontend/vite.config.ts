import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxy = { '/api/': 'http://127.0.0.1:8080', '/actuator/health/': 'http://127.0.0.1:8080' }

const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env
const allowedHosts = CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
  ? [CODESPACE_NAME + '-5173.' + GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN]
  : []

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, allowedHosts, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
})
