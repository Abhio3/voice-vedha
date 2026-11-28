import { describe, expect, it } from 'vitest'
import { DEFAULT_BANKS } from '../banking/banks'
import { extractLocal } from '../ai/extract'
import { freshState, step } from './engine'
import { scrubText } from '../history/store'
import { amountWords } from '../pdf/amountWords'

const banks = DEFAULT_BANKS
const selected = ['sbi']

function say(text: string, state = freshState('2026-11-28'), ids = selected, extra?: { generate?: boolean; uncertain?: boolean }) {
  const parsed = extractLocal(text, banks, state.question)
  return step(state, { text, parsed, selectedBankIds: ids, ...extra })
}

describe('tanglish withdrawal', () => {
  it('reads the demo sentence and asks for the account', () => {
    const turn = say('Enak vandhatta SBI account ₹500 withdraw pannanum.')
    expect(turn.state.draft.bankId).toBe('sbi')
    expect(turn.state.draft.transactionType).toBe('cash_withdrawal')
    expect(turn.state.draft.amount).toBe(500)
    expect(turn.state.draft.spokenLanguage).toBe('Tanglish')
    expect(turn.state.draft.amountConfirmed).toBe(true)
    expect(turn.ack).toBe(true)
    expect(turn.state.question).toBe('account')
    expect(turn.state.draft.accountNumber).toBeUndefined()
  })

  it('skips a missing account and keeps the amount', () => {
    const first = say('Enak vandhatta SBI account ₹500 withdraw pannanum.')
    const next = say("I don't have it now.", first.state)
    expect(next.skippedNow).toBe(true)
    expect(next.state.draft.skipped).toContain('account')
    expect(next.state.draft.amount).toBe(500)
    expect(next.state.question).toBe('passbook')
  })

  it('understands Tamil script, Hindi, Marathi, and Telugu', () => {
    expect(say('எனக்கு SBI account-ல இருந்து 500 ரூபாய் எடுக்கணும்.').state.draft.spokenLanguage).toBe('Tanglish')
    const hindi = say('मुझे SBI से 2000 रुपये निकालने हैं।')
    expect(hindi.state.draft.amount).toBe(2000)
    expect(hindi.state.draft.spokenLanguage).toBe('Hindi')
    expect(hindi.state.draft.transactionType).toBe('cash_withdrawal')
    const marathi = say('मला SBI मधून 500 रुपये काढायचे आहेत.')
    expect(marathi.state.draft.spokenLanguage).toBe('Marathi')
    expect(marathi.state.draft.amount).toBe(500)
    const telugu = say('SBI నుండి 500 రూపాయలు తీయాలి.')
    expect(telugu.state.draft.transactionType).toBe('cash_withdrawal')
    expect(telugu.state.draft.amount).toBe(500)
    expect(telugu.state.draft.spokenLanguage).toBe('Telugu')
  })

  it('corrects the amount and will not invent an account', () => {
    let state = say('I want to withdraw ₹500 from SBI.').state
    state = say('Skip', state).state
    state = say('No.', state).state
    const corrected = say('amount is 2000', state)
    expect(corrected.state.draft.amount).toBe(2000)
    expect(corrected.state.draft.amountConfirmed).toBe(false)
    expect(corrected.state.question).toBe('confirmAmount')
    expect(corrected.state.draft.accountNumber).toBeUndefined()
  })

  it('refuses a PIN and still keeps the withdrawal', () => {
    const turn = say('My PIN is 1234. I want to withdraw ₹500 from SBI.')
    expect(turn.secret || turn.state.draft.amount === 500).toBe(true)
    expect(JSON.stringify(turn.state)).not.toContain('1234')
    expect(turn.state.draft.amount).toBe(500)
  })

  it('asks before adding a bank that was not selected', () => {
    const turn = say('Enak vandhatta SBI account ₹500 withdraw pannanum.', freshState('2026-11-28'), ['hdfc'])
    expect(turn.state.question).toBe('addBank')
    expect(turn.state.draft.amount).toBe(500)
    const added = say('Yes', turn.state, ['hdfc'])
    expect(added.addedBankId).toBe('sbi')
    expect(added.state.question).toBe('account')
  })

  it('prepares every selected bank when asked', () => {
    const turn = say('I want to withdraw ₹500 from all selected banks.', freshState('2026-11-28'), ['sbi', 'hdfc'])
    expect(turn.state.draft.useAllBanks).toBe(true)
    expect(turn.state.question).toBe('account')
  })

  it('will not generate without an amount', () => {
    const turn = say('I want to withdraw from SBI', freshState('2026-11-28'), selected, { generate: true })
    expect(turn.state.question).toBe('amount')
    expect(turn.state.wantsPreview).toBe(false)
  })
})

describe('privacy scrub', () => {
  it('removes account numbers and PAN from saved text', () => {
    const text = scrubText('Account 123456789012 PAN ABCDE1234F')
    expect(text).not.toContain('123456789012')
    expect(text).not.toContain('ABCDE1234F')
    expect(text).toContain('••••9012')
  })
})

describe('amount words', () => {
  it('spells the demo amounts', () => {
    expect(amountWords(500, 'en').toLowerCase()).toContain('five hundred')
    expect(amountWords(500, 'ta')).toContain('ஐநூறு')
    expect(amountWords(2000, 'hi')).toContain('दो')
  })
})
