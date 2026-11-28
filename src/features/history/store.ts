import type { TxType } from '../ai/extract'
import type { Draft } from '../conversation/engine'

export type HistoryItem = {
  id: string
  createdAt: string
  updatedAt: string
  bankIds: string[]
  bankNames: string[]
  transactionType?: TxType
  amount?: number
  spokenLanguage?: string
  status: 'in_progress' | 'pdf_ready'
  pdfGenerated: boolean
  transcript: { role: 'user' | 'assistant'; text: string }[]
  holderName?: string
  branch?: string
  skipped: string[]
  accountMask?: string
  panMask?: string
  passbookMask?: string
  useAllBanks: boolean
  date: string
}

const KEY = 'vv-history'

export function maskId(value?: string) {
  if (!value) return
  const digits = value.replace(/\s/g, '')
  if (digits.length <= 4) return '••••'
  return `••••${digits.slice(-4)}`
}

export function scrubText(text: string) {
  return text
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '••••')
    .replace(/\b\d{6,18}\b/g, (match) => `••••${match.slice(-4)}`)
}

export function toHistory(input: {
  id?: string
  createdAt?: string
  draft: Draft
  bankIds: string[]
  bankNames: string[]
  transcript: { role: 'user' | 'assistant'; text: string }[]
  pdfGenerated: boolean
}): HistoryItem {
  const now = new Date().toISOString()
  return {
    id: input.id ?? crypto.randomUUID(),
    createdAt: input.createdAt ?? now,
    updatedAt: now,
    bankIds: input.bankIds,
    bankNames: input.bankNames,
    transactionType: input.draft.transactionType,
    amount: input.draft.amount,
    spokenLanguage: input.draft.spokenLanguage,
    status: input.pdfGenerated ? 'pdf_ready' : 'in_progress',
    pdfGenerated: input.pdfGenerated,
    transcript: input.transcript.map((message) => ({ ...message, text: scrubText(message.text) })),
    holderName: input.draft.accountHolderName,
    branch: input.draft.branch,
    skipped: [...input.draft.skipped],
    accountMask: input.draft.accountConfirmed ? maskId(input.draft.accountNumber) : undefined,
    panMask: maskId(input.draft.pan),
    passbookMask: maskId(input.draft.passbookNumber),
    useAllBanks: input.draft.useAllBanks,
    date: input.draft.date,
  }
}

function sanitize(item: HistoryItem): HistoryItem {
  const clean = { ...item }
  delete (clean as HistoryItem & { accountNumber?: string }).accountNumber
  delete (clean as HistoryItem & { pan?: string }).pan
  delete (clean as HistoryItem & { passbookNumber?: string }).passbookNumber
  clean.transcript = (clean.transcript ?? []).map((message) => ({ ...message, text: scrubText(message.text) }))
  return clean
}

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as HistoryItem[]
    return Array.isArray(parsed) ? parsed.map(sanitize) : []
  } catch {
    return []
  }
}

export function saveHistory(items: HistoryItem[]) {
  // ponytail: last 30 sessions, enough for a personal phone
  const safe = items.slice(0, 30).map(sanitize)
  localStorage.setItem(KEY, JSON.stringify(safe))
  return safe
}

export function upsertHistory(item: HistoryItem) {
  const items = loadHistory().filter((entry) => entry.id !== item.id)
  return saveHistory([sanitize(item), ...items])
}

export function deleteHistory(id: string) {
  return saveHistory(loadHistory().filter((entry) => entry.id !== id))
}

export function clearHistory() {
  localStorage.removeItem(KEY)
}
