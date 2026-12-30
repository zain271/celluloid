import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxy = {
  ...(process.env.CELLULOID_PREVIEW_DEMO === '1' ? {
    '/demo/api/v1/': {
      target: 'http://127.0.0.1:8081',
      rewrite: (path:string) => path.slice('/demo'.length),
      configure(server) {
        server.on('proxyReq', (outgoing, incoming) => {
          const demo = incoming.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith('CELLULOID_DEMO='))
          outgoing.removeHeader('cookie')
          if (demo) outgoing.setHeader('cookie',demo)
        })
      },
    } satisfies import('vite').ProxyOptions,
  } : {}),
  '/api/': 'http://127.0.0.1:8080', '/actuator/health/': 'http://127.0.0.1:8080' }

const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env
const allowedHosts = CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
  ? [CODESPACE_NAME + '-5173.' + GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN]
  : []

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, allowedHosts, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
})
