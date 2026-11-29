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
  | 'mobile'
  | 'confirmMobile'
  | 'pan'
  | 'changeField'
  | 'ready'

export type Field = 'name' | 'account' | 'branch' | 'mobile' | 'pan'

export type Draft = {
  bankId?: string
  useAllBanks: boolean
  transactionType?: TxType
  amount?: number
  amountConfirmed: boolean
  accountHolderName?: string
  accountNumber?: string
  accountConfirmed: boolean
  mobile?: string
  mobileConfirmed: boolean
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
  pendingMobile?: string
  acked: boolean
  wantsPreview: boolean
}

const OPTIONAL: Field[] = ['account', 'name', 'branch', 'mobile', 'pan']

export function freshState(date = new Date().toISOString().slice(0, 10)): EngineState {
  return {
    draft: {
      useAllBanks: false,
      amountConfirmed: false,
      accountConfirmed: false,
      mobileConfirmed: false,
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
  if (field === 'pan' && (draft.amount ?? 0) < 50000) return false
  return true
}

function filled(draft: Draft, field: Field) {
  if (field === 'name') return !!draft.accountHolderName
  if (field === 'account') return !!draft.accountNumber
  if (field === 'branch') return !!draft.branch
  if (field === 'mobile') return !!draft.mobile && draft.mobileConfirmed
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
  if (state.draft.useAllBanks && selected.length > 0) return [...selected]
  if (state.draft.bankId) return [state.draft.bankId]
  if (selected.length > 0) return selected.length === 1 ? [...selected] : [selected[0]]
  return ['sbi']
}

export function canGenerate(state: EngineState, selected: string[]) {
  return !!state.draft.transactionType && state.draft.amount != null && formBankIds(state, selected).length > 0
}

function nextQuestion(state: EngineState, selected: string[]): Question {
  const draft = state.draft
  if (state.bankCandidate && state.draft.bankId !== state.bankCandidate && !selected.includes(state.bankCandidate)) return 'addBank'
  if (!draft.transactionType) return 'service'
  if (draft.amount == null) return 'amount'
  if (!draft.amountConfirmed) return 'confirmAmount'
  if (!formBankIds(state, selected).length) return 'whichBank'
  if (state.pendingAccount && !draft.accountConfirmed) return 'confirmAccount'
  if (state.pendingMobile && !draft.mobileConfirmed) return 'confirmMobile'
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
  if (parsed.mobile && asked !== 'mobile') state.draft.mobile = parsed.mobile
  if (parsed.accountNumber && asked !== 'account' && asked !== 'confirmAccount') state.pendingAccount = parsed.accountNumber

  if (parsed.amount != null && asked !== 'account' && asked !== 'confirmAccount' && asked !== 'mobile') {
    const changed = state.draft.amount !== parsed.amount
    state.draft.amount = parsed.amount
    if (asked === 'amount') {
      state.draft.amountConfirmed = false
    } else {
      state.draft.amountConfirmed = !changed && state.draft.amountConfirmed ? true : parsed.amountConfident && !args.uncertain
    }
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
  let wrongRetry = false
  if ((args.generate || parsed.generate) && state.draft.amount != null && state.draft.amountConfirmed && state.draft.transactionType && !state.bankCandidate) {
    state.pendingAccount = undefined
    state.pendingMobile = undefined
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
      wrongRetry = true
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
      wrongRetry = true
    } else if (parsed.accountNumber || /^\d{1,18}$/.test(text.trim())) {
      state.pendingAccount = parsed.accountNumber || text.trim()
      answered = true
    }
  } else if (asked === 'confirmMobile') {
    const mobClean = text.replace(/[\s-]/g, '')
    if (parsed.yes && state.pendingMobile) {
      state.draft.mobile = state.pendingMobile
      state.draft.mobileConfirmed = true
      state.pendingMobile = undefined
      answered = true
    } else if (parsed.skip) {
      state.pendingMobile = undefined
      if (!state.draft.skipped.includes('mobile')) state.draft.skipped.push('mobile')
      skippedNow = true
      answered = true
    } else if (parsed.no) {
      state.pendingMobile = undefined
      answered = true
      wrongRetry = true
    } else if (parsed.mobile || /^\d{7,15}$/.test(mobClean)) {
      state.pendingMobile = parsed.mobile || mobClean
      answered = true
    }
  } else if (asked === 'amount') answered = parsed.amount != null
  else if (asked === 'service') answered = !!state.draft.transactionType
  else if (asked === 'name' || asked === 'account' || asked === 'branch' || asked === 'mobile' || asked === 'pan') {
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
    } else if (asked === 'account' && (parsed.accountNumber || /^\d{1,18}$/.test(text.trim()))) {
      state.pendingAccount = parsed.accountNumber || text.trim()
      state.draft.accountConfirmed = false
      answered = true
    } else if (asked === 'branch') {
      const branch = parsed.branch || plainWords(text, 40)
      if (branch) {
        state.draft.branch = branch
        answered = true
      }
    } else if (asked === 'mobile') {
      const mobClean = text.replace(/[\s-]/g, '')
      const mob = parsed.mobile || (/^\d{7,15}$/.test(mobClean) ? mobClean : undefined)
      if (mob) {
        state.pendingMobile = mob
        state.draft.mobileConfirmed = false
        answered = true
      }
    } else if (asked === 'pan' && parsed.pan) {
      state.draft.pan = parsed.pan
      answered = true
    }
  } else if (asked === 'ready') {
    if (parsed.change || /change|edit|update|alter|correct|fix|மாற்று|மாத்து|திருத்து|சரி\s*செய்|बदल|बदलो|सुधार|सुधारो|बदला|दुरुस्त|మార్చు|సవరించు/i.test(text)) {
      if (parsed.editField === 'amount') {
        state.draft.amount = undefined
        state.draft.amountConfirmed = false
        state.question = 'amount'
      } else if (parsed.editField === 'account') {
        state.draft.accountNumber = undefined
        state.draft.accountConfirmed = false
        state.pendingAccount = undefined
        state.question = 'account'
      } else if (parsed.editField === 'name') {
        state.draft.accountHolderName = undefined
        state.question = 'name'
      } else if (parsed.editField === 'branch') {
        state.draft.branch = undefined
        state.question = 'branch'
      } else if (parsed.editField === 'mobile') {
        state.draft.mobile = undefined
        state.draft.mobileConfirmed = false
        state.pendingMobile = undefined
        state.question = 'mobile'
      } else if (parsed.editField === 'pan') {
        state.draft.pan = undefined
        state.question = 'pan'
      } else {
        state.question = 'changeField'
      }
      answered = true
    } else if (
      args.generate ||
      parsed.generate ||
      parsed.yes ||
      /generate|generated|yes|proceed|done|ready|சரி|உருவாக்கு|படிவம்|ஆம்|बनाओ|बनाएं|तयार|చేయి|చేయండి|all\s*good|no\s*change/i.test(text)
    ) {
      if (state.draft.amount != null) state.draft.amountConfirmed = true
      answered = true
    } else {
      answered = true
    }
  } else if (asked === 'changeField') {
    if (parsed.editField === 'amount' || /amount|தொகை|பணம்|காசு|राशि|रक्कम|रुपये|మొత్తం|డబ్బు/i.test(text)) {
      state.draft.amount = undefined
      state.draft.amountConfirmed = false
      state.question = 'amount'
      answered = true
    } else if (parsed.editField === 'account' || /account|கணக்கு|खाता|खाते|ఖాతా/i.test(text)) {
      state.draft.accountNumber = undefined
      state.draft.accountConfirmed = false
      state.pendingAccount = undefined
      state.question = 'account'
      answered = true
    } else if (parsed.editField === 'name' || /name|பெயர்|नाम|नाव|పేరు/i.test(text)) {
      state.draft.accountHolderName = undefined
      state.question = 'name'
      answered = true
    } else if (parsed.editField === 'branch' || /branch|கிளை|शाखा|బ్రాంచ్/i.test(text)) {
      state.draft.branch = undefined
      state.question = 'branch'
      answered = true
    } else if (parsed.editField === 'mobile' || /mobile|phone|contact|அலைபேசி|மொபைல்|मोबाइल|मोबाईल|ఫోన్/i.test(text)) {
      state.draft.mobile = undefined
      state.draft.mobileConfirmed = false
      state.pendingMobile = undefined
      state.question = 'mobile'
      answered = true
    } else if (parsed.editField === 'pan' || /pan|பான்|पैन/i.test(text)) {
      state.draft.pan = undefined
      state.question = 'pan'
      answered = true
    } else if (parsed.no || parsed.skip) {
      state.question = 'ready'
      answered = true
    }
  }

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
  const changedQuestion = (asked === 'ready' || asked === 'changeField') && state.question !== 'ready'
  if (!changedQuestion) {
    state.question = nextQuestion(state, selectedNow)
  }
  const criticalReady =
    !!state.draft.transactionType &&
    state.draft.amount != null &&
    (state.draft.amountConfirmed || asked === 'ready' || args.generate || parsed.generate) &&
    formBankIds(state, selectedNow).length > 0
  const isGenerateIntent =
    !!args.generate ||
    parsed.generate ||
    (asked === 'ready' &&
      !parsed.change &&
      !/change|edit|update|alter|correct|fix|மாற்று|மாத்து|திருத்து|சரி\s*செய்|बदल|बदलो|सुधार|सुधारो|बदला|दुरुस्त|మార్చు|సవరించు/i.test(text) &&
      (parsed.yes || /generate|generated|no\s*change|all\s*good|proceed|done|ready|சரி|உருவாக்கு|படிவம்|ஆம்|बनाओ|बनाएं|तयार|చేయి|చేయండి/i.test(text)))
  state.wantsPreview = criticalReady && (state.question === 'ready' || asked === 'ready') && isGenerateIntent
  const ack = !prev.acked && !!state.draft.transactionType
  state.acked = prev.acked || ack
  return { state, understood: true, skippedNow, secretOnly: false, addedBankId, ack, secret: parsed.secret, wrongRetry }
}

export function syncQuestion(state: EngineState, selected: string[]) {
  const next = clone(state)
  next.question = nextQuestion(next, selected)
  return next
}
