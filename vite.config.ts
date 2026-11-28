import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig } from 'vitest/config'
import { handleApi } from './server/api.mjs'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'voice-vedha-api',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const url = req.url || ''
          if (!url.startsWith('/api')) return next()
          await handleApi(req as IncomingMessage, res as ServerResponse)
        })
      },
    },
  ],
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
  server: { port: 5173 },
  test: { environment: 'node' },
})
