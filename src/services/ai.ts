import { extractLocal, type Parsed } from '../features/ai/extract'
import type { Bank } from '../features/banking/banks'

let configured: boolean | null = null

export async function aiConfigured() {
  if (configured != null) return configured
  try {
    const res = await fetch('/api/health')
    const body = (await res.json()) as { aiConfigured?: boolean }
    configured = !!body.aiConfigured
  } catch {
    configured = false
  }
  return configured
}

export async function naturalize(text: string, language: string) {
  if (!(await aiConfigured())) return text
  try {
    const res = await fetch('/api/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
      signal: AbortSignal.timeout(1200),
    })
    if (!res.ok) return text
    const body = (await res.json()) as { text?: string }
    const line = body.text?.trim()
    return line || text
  } catch {
    return text
  }
}

export async function understand(text: string, banks: Bank[], expecting?: string): Promise<Parsed> {
  const local = extractLocal(text, banks, expecting)
  // Fast-path: if local extraction already extracted what we need, return immediately with zero network latency!
  if (
    (expecting === 'service' && local.transactionType) ||
    (expecting === 'amount' && local.amount != null) ||
    (expecting === 'confirmAmount' && (local.yes || local.no || local.amount != null)) ||
    (expecting === 'account' && local.accountNumber) ||
    (expecting === 'confirmAccount' && (local.yes || local.no || local.accountNumber)) ||
    (expecting === 'mobile' && local.mobile) ||
    (expecting === 'confirmMobile' && (local.yes || local.no || local.mobile)) ||
    (expecting === 'name' && local.accountHolderName) ||
    (expecting === 'branch' && local.branch) ||
    (expecting === 'pan' && local.pan) ||
    local.skip ||
    local.change
  ) {
    return local
  }
  const enough = !!(local.transactionType && local.amount != null && (local.bankId || local.allBanks))
  if (enough || !(await aiConfigured())) return local
  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(1500),
    })
    if (!res.ok) return local
    const remote = (await res.json()) as Partial<Parsed>
    const remoteAmount = typeof remote.amount === 'number' ? remote.amount : undefined
    const amount = local.amount ?? remoteAmount
    const spokenDigits = remoteAmount != null && new RegExp(`(?<![\\d])${remoteAmount}(?![\\d])`).test(text.replace(/,/g, ''))
    return {
      ...local,
      bankId: local.bankId ?? remote.bankId,
      transactionType: local.transactionType ?? remote.transactionType,
      amount,
      amountConfident: local.amount != null ? local.amountConfident : spokenDigits,
      accountHolderName: local.accountHolderName ?? remote.accountHolderName,
      accountNumber: local.accountNumber ?? remote.accountNumber,
      branch: local.branch ?? remote.branch,
      mobile: local.mobile ?? remote.mobile,
      pan: local.pan ?? remote.pan,
    }
  } catch {
    return local
  }
}
