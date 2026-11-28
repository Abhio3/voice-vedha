const BANKS = new Set(['sbi', 'hdfc', 'icici', 'indian', 'canara', 'axis', 'bob', 'pnb', 'union'])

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

export async function handleApi(req, res) {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname === '/api/health') {
    send(res, 200, { aiConfigured: Boolean(process.env.OPENAI_API_KEY), speechExternal: false })
    return
  }
  if (url.pathname === '/api/transcribe') {
    send(res, 501, { configured: false, message: 'External speech provider is not configured.' })
    return
  }
  if (url.pathname !== '/api/extract') {
    send(res, 404, { error: 'not-found' })
    return
  }
  if (!process.env.OPENAI_API_KEY) {
    send(res, 503, { configured: false })
    return
  }
  const body = await readJson(req)
  const text = typeof body.text === 'string' ? body.text.slice(0, 2000) : ''
  if (!text) {
    send(res, 400, { error: 'empty' })
    return
  }
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Extract a banking-form request. Return JSON only with keys bankId (sbi|hdfc|icici|indian|canara|axis|bob|pnb|union|null), transactionType (cash_withdrawal|cash_deposit|null), amount (number|null), spokenLanguage (string|null), accountHolderName, accountNumber, branch, passbookNumber, pan. Never invent missing values. Ignore PIN, OTP, password, and CVV.',
          },
          { role: 'user', content: text },
        ],
      }),
    })
    if (!response.ok) {
      send(res, 502, { configured: true, error: 'upstream' })
      return
    }
    const payload = await response.json()
    const raw = payload.choices?.[0]?.message?.content || '{}'
    send(res, 200, clean(JSON.parse(raw)))
  } catch {
    send(res, 502, { configured: true, error: 'upstream' })
  }
}
