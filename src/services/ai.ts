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
  if (expecting === 'service' && local.transactionType) return local
  const enough = !!(local.transactionType && local.amount != null && (local.bankId || local.allBanks))
  if (enough || !(await aiConfigured())) return local
  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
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
