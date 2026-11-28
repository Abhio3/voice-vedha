import type { Parsed, TxType } from '../ai/extract'

export type Question =
  | 'repeat'
  | 'secret'
  | 'service'
  | 'amount'
  | 'confirmAmount'
  | 'whichBank'
  | 'addBank'
  | 'name'
  | 'account'
  | 'confirmAccount'
  | 'branch'
  | 'passbook'
  | 'pan'
  | 'ready'

export type Field = 'name' | 'account' | 'branch' | 'passbook' | 'pan'

export type Draft = {
  bankId?: string
  useAllBanks: boolean
  transactionType?: TxType
  amount?: number
  amountConfirmed: boolean
  accountHolderName?: string
  accountNumber?: string
  accountConfirmed: boolean
  passbookNumber?: string
  pan?: string
  branch?: string
  skipped: Field[]
  spokenLanguage?: string
  date: string
}

export type EngineState = {
  draft: Draft
  question: Question
  bankCandidate?: string
  pendingAccount?: string
  acked: boolean
  wantsPreview: boolean
}

const OPTIONAL: Field[] = ['account', 'passbook', 'name', 'branch', 'pan']

export function freshState(date = new Date().toISOString().slice(0, 10)): EngineState {
  return {
    draft: {
      useAllBanks: false,
      amountConfirmed: false,
      accountConfirmed: false,
      skipped: [],
      date,
    },
    question: 'service',
    acked: false,
    wantsPreview: false,
  }
}

function clone(state: EngineState): EngineState {
  return { ...state, draft: { ...state.draft, skipped: [...state.draft.skipped] }, wantsPreview: false }
}

function applicable(draft: Draft, field: Field) {
  if (field === 'passbook' && draft.transactionType !== 'cash_withdrawal') return false
  if (field === 'pan' && (draft.amount ?? 0) < 50000) return false
  return true
}

function filled(draft: Draft, field: Field) {
  if (field === 'name') return !!draft.accountHolderName
  if (field === 'account') return !!draft.accountNumber
  if (field === 'branch') return !!draft.branch
  if (field === 'passbook') return !!draft.passbookNumber
  return !!draft.pan
}

function skipRemaining(draft: Draft) {
  for (const field of OPTIONAL) {
    if (!applicable(draft, field) || filled(draft, field) || draft.skipped.includes(field)) continue
    draft.skipped.push(field)
  }
}

export function formBankIds(state: EngineState, selected: string[]) {
  if (state.bankCandidate && !selected.includes(state.bankCandidate) && state.draft.bankId !== state.bankCandidate) return []
  if (state.draft.useAllBanks) return [...selected]
  if (state.draft.bankId) return [state.draft.bankId]
  if (selected.length === 1) return [...selected]
  return []
}

export function canGenerate(state: EngineState, selected: string[]) {
  return !!state.draft.transactionType && state.draft.amount != null && state.draft.amountConfirmed && formBankIds(state, selected).length > 0
}

function nextQuestion(state: EngineState, selected: string[]): Question {
  const draft = state.draft
  if (state.bankCandidate && state.draft.bankId !== state.bankCandidate && !selected.includes(state.bankCandidate)) return 'addBank'
  if (!draft.transactionType) return 'service'
  if (draft.amount == null) return 'amount'
  if (!draft.amountConfirmed) return 'confirmAmount'
  if (!formBankIds(state, selected).length) return 'whichBank'
  if (state.pendingAccount && !draft.accountConfirmed) return 'confirmAccount'
  for (const field of OPTIONAL) {
    if (!applicable(draft, field) || draft.skipped.includes(field) || filled(draft, field)) continue
    return field
  }
  return 'ready'
}

function plainWords(text: string, max: number) {
  const value = text.trim()
  if (value.length < 2 || value.length > max || /\d/.test(value)) return
  return value
}

export function step(
  prev: EngineState,
  args: { text: string; parsed: Parsed; selectedBankIds: string[]; generate?: boolean; uncertain?: boolean },
) {
  const text = args.text.trim()
  if (!text && !args.generate) return { state: prev, understood: false, skippedNow: false, secretOnly: false }
  const state = clone(prev)
  const parsed = args.parsed
  const asked = prev.question
  let skippedNow = false
  let addedBankId: string | undefined

  if (parsed.spokenLanguage) state.draft.spokenLanguage = parsed.spokenLanguage
  if (parsed.date) state.draft.date = parsed.date
  if (parsed.transactionType) state.draft.transactionType = parsed.transactionType
  if (parsed.accountHolderName && !state.draft.accountHolderName) state.draft.accountHolderName = parsed.accountHolderName
  if (parsed.branch && asked !== 'branch') state.draft.branch = parsed.branch
  if (parsed.pan && asked !== 'pan') state.draft.pan = parsed.pan
  if (parsed.passbookNumber && asked !== 'passbook') state.draft.passbookNumber = parsed.passbookNumber
  if (parsed.accountNumber && asked !== 'account' && asked !== 'confirmAccount') state.pendingAccount = parsed.accountNumber

  if (parsed.amount != null && asked !== 'account' && asked !== 'confirmAccount' && asked !== 'passbook') {
    const changed = state.draft.amount !== parsed.amount
    state.draft.amount = parsed.amount
    state.draft.amountConfirmed = !changed && state.draft.amountConfirmed ? true : parsed.amountConfident && !args.uncertain
    if (changed && prev.draft.amount != null) state.draft.amountConfirmed = false
  }

  if (parsed.bankId && asked !== 'addBank') {
    if (args.selectedBankIds.includes(parsed.bankId)) {
      state.draft.bankId = parsed.bankId
      state.draft.useAllBanks = false
      state.bankCandidate = undefined
    } else state.bankCandidate = parsed.bankId
  }
  if (parsed.allBanks && args.selectedBankIds.length > 1) {
    state.draft.useAllBanks = true
    state.draft.bankId = undefined
    state.bankCandidate = undefined
  }

  let answered = false
  if ((args.generate || parsed.generate) && state.draft.amount != null && state.draft.transactionType && !state.bankCandidate) {
    state.pendingAccount = undefined
    skipRemaining(state.draft)
    answered = true
  } else if (asked === 'addBank') {
    if (parsed.yes && state.bankCandidate) {
      addedBankId = state.bankCandidate
      state.draft.bankId = state.bankCandidate
      state.bankCandidate = undefined
      state.draft.useAllBanks = false
      answered = true
    } else if (parsed.no) {
      state.bankCandidate = undefined
      answered = true
    }
  } else if (asked === 'whichBank') {
    if (parsed.allBanks || parsed.bankId) answered = true
  } else if (asked === 'confirmAmount') {
    const same = parsed.amount == null || parsed.amount === prev.draft.amount
    if ((parsed.yes && same) || (parsed.amount != null && parsed.amount === prev.draft.amount)) {
      state.draft.amount = prev.draft.amount
      state.draft.amountConfirmed = true
      answered = true
    } else if (parsed.amount != null) answered = true
    else if (parsed.no) {
      state.draft.amount = undefined
      state.draft.amountConfirmed = false
      answered = true
    }
  } else if (asked === 'confirmAccount') {
    if (parsed.yes && state.pendingAccount) {
      state.draft.accountNumber = state.pendingAccount
      state.draft.accountConfirmed = true
      state.pendingAccount = undefined
      answered = true
    } else if (parsed.skip) {
      state.pendingAccount = undefined
      if (!state.draft.skipped.includes('account')) state.draft.skipped.push('account')
      skippedNow = true
      answered = true
    } else if (parsed.no) {
      state.pendingAccount = undefined
      answered = true
    } else if (parsed.accountNumber) {
      state.pendingAccount = parsed.accountNumber
      answered = true
    }
  } else if (asked === 'amount') answered = parsed.amount != null
  else if (asked === 'service') answered = !!state.draft.transactionType
  else if (asked === 'name' || asked === 'account' || asked === 'branch' || asked === 'passbook' || asked === 'pan') {
    if (parsed.skip || parsed.no) {
      if (!state.draft.skipped.includes(asked)) state.draft.skipped.push(asked)
      skippedNow = true
      answered = true
    } else if (asked === 'name') {
      const name = parsed.accountHolderName || plainWords(text, 60)
      if (name) {
        state.draft.accountHolderName = name
        answered = true
      }
    } else if (asked === 'account' && (parsed.accountNumber || /^\d{6,18}$/.test(text))) {
      state.pendingAccount = parsed.accountNumber || text
      answered = true
    } else if (asked === 'branch') {
      const branch = parsed.branch || plainWords(text, 40)
      if (branch) {
        state.draft.branch = branch
        answered = true
      }
    } else if (asked === 'passbook' && (parsed.passbookNumber || /^\d{4,18}$/.test(text))) {
      state.draft.passbookNumber = parsed.passbookNumber || text
      answered = true
    } else if (asked === 'pan' && parsed.pan) {
      state.draft.pan = parsed.pan
      answered = true
    }
  } else if (asked === 'ready') answered = true

  const corrected =
    prev.draft.amount !== state.draft.amount ||
    prev.draft.transactionType !== state.draft.transactionType ||
    prev.draft.bankId !== state.draft.bankId ||
    prev.draft.useAllBanks !== state.draft.useAllBanks

  if (!answered && !corrected) {
    if (parsed.secret) return { state: prev, understood: true, skippedNow: false, secretOnly: true }
    return { state: prev, understood: false, skippedNow: false, secretOnly: false }
  }

  const selectedNow = addedBankId ? [...args.selectedBankIds, addedBankId] : args.selectedBankIds
  state.question = nextQuestion(state, selectedNow)
  const criticalReady = !!state.draft.transactionType && state.draft.amount != null && state.draft.amountConfirmed && formBankIds(state, selectedNow).length > 0
  const justConfirmed = asked === 'confirmAmount' && state.draft.amountConfirmed
  state.wantsPreview = (state.question === 'ready' && criticalReady && (!!args.generate || parsed.generate || (asked === 'ready' && parsed.yes))) || (justConfirmed && criticalReady)
  const ack = !prev.acked && !!state.draft.transactionType
  state.acked = prev.acked || ack
  return { state, understood: true, skippedNow, secretOnly: false, addedBankId, ack, secret: parsed.secret }
}

export function syncQuestion(state: EngineState, selected: string[]) {
  const next = clone(state)
  next.question = nextQuestion(next, selected)
  return next
}
