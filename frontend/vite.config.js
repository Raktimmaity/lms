import { readFileSync } from "node:fs"
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const cert = process.env.LMS_HTTPS_CERT
const key = process.env.LMS_HTTPS_KEY
if (Boolean(cert) !== Boolean(key)) throw new Error('Set both LMS_HTTPS_CERT and LMS_HTTPS_KEY.')

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    https: cert ? { cert: readFileSync(cert), key: readFileSync(key) } : undefined,
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:5000',
        changeOrigin: true,
        ws: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing, incoming) => {
            outgoing.setHeader('X-Forwarded-For', incoming.socket.remoteAddress)
          })
        },
      },
    },
  },
})
