// ponytail: in-memory only; per-IP counters reset on server restart (fine for demo on Render free)

const buckets = new Map()

const LIMITS = {
  transcribe: { windowMs: 10 * 60 * 1000, max: 10 },
  speak: { windowMs: 10 * 60 * 1000, max: 30 },
  extract: { windowMs: 10 * 60 * 1000, max: 20 },
  hour: { windowMs: 60 * 60 * 1000, max: 40 },
}

export function clientIp(req) {
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim()
  return req.socket?.remoteAddress || 'unknown'
}

function take(ip, label, windowMs, max) {
  const now = Date.now()
  const key = `${ip}:${label}`
  let row = buckets.get(key)
  if (!row || now - row.start >= windowMs) row = { start: now, count: 0 }
  row.count += 1
  buckets.set(key, row)
  if (row.count > max) {
    const retryAfter = Math.ceil((row.start + windowMs - now) / 1000)
    return { ok: false, retryAfter: Math.max(1, retryAfter) }
  }
  return { ok: true, retryAfter: 0 }
}

/** Returns { ok, retryAfter } before any Gemini upstream call. */
export function allowGemini(req, kind) {
  const ip = clientIp(req)
  const route = LIMITS[kind]
  if (!route) return { ok: false, retryAfter: 60 }
  const perRoute = take(ip, kind, route.windowMs, route.max)
  if (!perRoute.ok) return perRoute
  const hourly = LIMITS.hour
  return take(ip, 'gemini-hour', hourly.windowMs, hourly.max)
}

export function limitsForDocs() {
  return LIMITS
}

export function _resetForTests() {
  buckets.clear()
}