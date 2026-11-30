import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { handleApi } from './server/api.mjs'

const root = join(process.cwd(), 'dist')
const port = Number(process.env.PORT || 8080)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname.startsWith('/api/')) {
    await handleApi(req, res)
    return
  }
  const requested = normalize(decodeURIComponent(url.pathname))
  const safe = requested.includes('..') ? '/index.html' : requested
  let file = join(root, safe)
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
  createReadStream(file).pipe(res)
})

server.listen(port, '0.0.0.0', () => {
  console.log(`Voice Vedha listening on ${port}`)
})
