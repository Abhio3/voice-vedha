import { existsSync, readFileSync } from 'node:fs'

const BANKS = new Set(['sbi', 'hdfc', 'icici', 'indian', 'canara', 'axis', 'bob', 'pnb', 'union'])
const LANGUAGE_NAMES = { en: 'English', ta: 'Tamil', hi: 'Hindi', mr: 'Marathi', te: 'Telugu' }
const TTS_CODES = { en: 'en', hi: 'hi', ta: 'ta', mr: 'mr', te: 'te' }
const KEYTERMS = ['HDFC Bank', 'HDFC', 'SBI', 'ICICI', 'Canara Bank', 'Axis Bank', 'withdraw', 'deposit', 'rupees']

function loadEnv() {
  if (!existsSync('.env')) return
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const name = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    if (!process.env[name]) process.env[name] = value
  }
}

loadEnv()

function xaiKey() {
  return process.env.XAI_API_KEY || process.env.XAPI_KEY || ''
}

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    return {}
  }
}

function clean(value) {
  if (!value || typeof value !== 'object') return {}
  const amount = typeof value.amount === 'number' && value.amount > 0 && value.amount < 1_000_000_000 ? value.amount : undefined
  const pan = typeof value.pan === 'string' && /^[A-Z]{5}\d{4}[A-Z]$/i.test(value.pan) ? value.pan.toUpperCase() : undefined
  const account = typeof value.accountNumber === 'string' && /^\d{6,18}$/.test(value.accountNumber) ? value.accountNumber : undefined
  return {
    bankId: BANKS.has(value.bankId) ? value.bankId : undefined,
    transactionType: value.transactionType === 'cash_withdrawal' || value.transactionType === 'cash_deposit' ? value.transactionType : undefined,
    amount,
    spokenLanguage: typeof value.spokenLanguage === 'string' ? value.spokenLanguage.slice(0, 32) : undefined,
    accountHolderName: typeof value.accountHolderName === 'string' ? value.accountHolderName.slice(0, 80) : undefined,
    accountNumber: account,
    branch: typeof value.branch === 'string' ? value.branch.slice(0, 80) : undefined,
    passbookNumber: typeof value.passbookNumber === 'string' && /^\d{4,18}$/.test(value.passbookNumber) ? value.passbookNumber : undefined,
    pan,
  }
}

function grokText(data) {
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text.trim()
  const parts = []
  for (const item of data.output || []) {
    for (const part of item.content || []) if (typeof part.text === 'string') parts.push(part.text)
  }
  return parts.join('').trim()
}

async function grok(system, user) {
  const headers = { Authorization: `Bearer ${xaiKey()}`, 'Content-Type': 'application/json' }
  const model = process.env.XAI_MODEL || 'grok-4.7'
  const chat = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  })
  if (chat.ok) {
    const data = await chat.json()
    const text = (data.choices?.[0]?.message?.content || '').trim()
    if (text) return text
  }
  const responses = await fetch('https://api.x.ai/v1/responses', {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  })
  if (!responses.ok) throw new Error('upstream')
  const text = grokText(await responses.json())
  if (!text) throw new Error('upstream')
  return text
}

function parseModelJson(raw) {
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim()
  return JSON.parse(trimmed)
}

async function transcribe(body) {
  const audio = typeof body.audio === 'string' ? body.audio : ''
  if (audio.length < 80 || audio.length > 8_000_000) return { status: 400, body: { error: 'empty' } }
  const bytes = Buffer.from(audio, 'base64')
  const mime = typeof body.mime === 'string' && body.mime.startsWith('audio/') ? body.mime.split(';')[0] : 'audio/webm'
  const ext = mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : mime.includes('wav') ? 'wav' : 'webm'
  const form = new FormData()
  form.append('model', process.env.XAI_STT_MODEL || 'grok-voice-transcribe-2.0')
  for (const term of KEYTERMS) form.append('keyterm', term)
  form.append('file', new Blob([bytes], { type: mime }), `speech.${ext}`)
  const response = await fetch('https://api.x.ai/v1/stt', {
    method: 'POST',
    headers: { Authorization: `Bearer ${xaiKey()}` },
    body: form,
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok) return { status: 502, body: { error: 'upstream' } }
  const data = await response.json()
  return { status: 200, body: { text: typeof data.text === 'string' ? data.text.slice(0, 2000) : '' } }
}

async function tts(text, language) {
  const response = await fetch('https://api.x.ai/v1/tts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${xaiKey()}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      text,
      voice_id: 'naksh',
      language,
      text_normalization: true,
    }),
  })
  if (!response.ok) return null
  const type = response.headers.get('content-type') || ''
  if (!type.includes('audio') && !type.includes('octet-stream')) return null
  return { type: type || 'audio/mpeg', bytes: Buffer.from(await response.arrayBuffer()) }
}

export async function handleApi(req, res) {
  const url = new URL(req.url || '/', 'http://localhost')
  const key = xaiKey()
  if (url.pathname === '/api/health') {
    send(res, 200, { aiConfigured: Boolean(key || process.env.OPENAI_API_KEY), speechExternal: Boolean(key) })
    return
  }
  if (req.method !== 'POST') {
    send(res, 404, { error: 'not-found' })
    return
  }
  if (url.pathname === '/api/transcribe') {
    if (!key) {
      send(res, 503, { configured: false })
      return
    }
    try {
      const result = await transcribe(await readJson(req))
      send(res, result.status, result.body)
    } catch {
      send(res, 502, { error: 'upstream' })
    }
    return
  }
  if (url.pathname === '/api/reply') {
    if (!key) {
      send(res, 503, { configured: false })
      return
    }
    const body = await readJson(req)
    const text = typeof body.text === 'string' ? body.text.slice(0, 800) : ''
    const language = LANGUAGE_NAMES[body.language] ? body.language : 'en'
    if (!text) {
      send(res, 400, { error: 'empty' })
      return
    }
    try {
      const line = await grok(
        `You localize short product copy. Rewrite the sentence so a person would say it out loud in ${LANGUAGE_NAMES[language]}. Keep the same meaning. One or two sentences. Do not add a fact or a new question. Do not ask for a PIN, OTP, password, or CVV. Output only the spoken line.`,
        text,
      )
      const spoken = line.replace(/^["“]|["”]$/g, '').trim()
      send(res, 200, { text: spoken || text })
    } catch {
      send(res, 502, { error: 'upstream' })
    }
    return
  }
  if (url.pathname === '/api/speak') {
    if (!key) {
      send(res, 503, { configured: false })
      return
    }
    const body = await readJson(req)
    const text = typeof body.text === 'string' ? body.text.slice(0, 800) : ''
    if (!text) {
      send(res, 400, { error: 'empty' })
      return
    }
    try {
      const preferred = TTS_CODES[body.language] || 'auto'
      let audio = await tts(text, preferred)
      if (!audio && preferred !== 'auto') audio = await tts(text, 'auto')
      if (!audio) {
        send(res, 502, { error: 'upstream' })
        return
      }
      res.statusCode = 200
      res.setHeader('Content-Type', audio.type)
      res.end(audio.bytes)
    } catch {
      send(res, 502, { error: 'upstream' })
    }
    return
  }
  if (url.pathname !== '/api/extract') {
    send(res, 404, { error: 'not-found' })
    return
  }
  const body = await readJson(req)
  const text = typeof body.text === 'string' ? body.text.slice(0, 2000) : ''
  if (!text) {
    send(res, 400, { error: 'empty' })
    return
  }
  const instruction =
    'Extract a banking-form request. Return JSON only with keys bankId (sbi|hdfc|icici|indian|canara|axis|bob|pnb|union|null), transactionType (cash_withdrawal|cash_deposit|null), amount (number|null), spokenLanguage (string|null), accountHolderName, accountNumber, branch, passbookNumber, pan. Never invent missing values. Ignore PIN, OTP, password, and CVV. The speaker may mix Tamil, Hindi, Marathi, Telugu, and English.'
  try {
    if (key) {
      const raw = await grok(instruction, text)
      send(res, 200, clean(parseModelJson(raw)))
      return
    }
    if (!process.env.OPENAI_API_KEY) {
      send(res, 503, { configured: false })
      return
    }
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: instruction },
          { role: 'user', content: text },
        ],
      }),
    })
    if (!response.ok) {
      send(res, 502, { error: 'upstream' })
      return
    }
    const payload = await response.json()
    send(res, 200, clean(parseModelJson(payload.choices?.[0]?.message?.content || '{}')))
  } catch {
    send(res, 502, { error: 'upstream' })
  }
}
