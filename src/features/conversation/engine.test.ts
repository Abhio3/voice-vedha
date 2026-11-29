import { describe, expect, it } from 'vitest'
import { DEFAULT_BANKS } from '../banking/banks'
import { extractLocal } from '../ai/extract'
import { freshState, step } from './engine'
import { scrubText } from '../history/store'
import { amountWords } from '../pdf/amountWords'
import { isDepositMatch, isWithdrawalMatch } from './voicePrompts'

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
    expect(next.state.question).toBe('name')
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

  it('accepts a confirmation and then opens the form', () => {
    const heard = say('Hi, வாய்ஸ் வேதா. எனக்கு வந்துட்டு HDFC Bankல வந்து ஒரு 500 ரூபீஸ் வந்து விதவா பண்ணணும்.', freshState('2026-11-28'), ['hdfc'])
    expect(heard.state.draft.bankId).toBe('hdfc')
    expect(heard.state.draft.transactionType).toBe('cash_withdrawal')
    expect(heard.state.draft.amount).toBe(500)
    expect(heard.state.draft.amountConfirmed).toBe(true)
    expect(heard.state.question).toBe('account')

    let pending = say('I want to withdraw five hundred rupees from HDFC Bank.', freshState('2026-11-28'), ['hdfc'])
    expect(pending.state.question).toBe('confirmAmount')
    for (const reply of ['Yes, confirm.', 'Confirm five hundred rupees.', 'Five hundred rupees.', 'ஆமா, ஐநூறு ரூபா தான்.']) {
      const confirmed = say(reply, pending.state, ['hdfc'])
      expect(confirmed.state.draft.amount).toBe(500)
      expect(confirmed.state.draft.amountConfirmed).toBe(true)
      expect(confirmed.state.question).toBe('account')
    }
    const ready = say('Generate form', pending.state, ['hdfc'], { generate: true })
    expect(ready.state.wantsPreview).toBe(false)
    const afterYes = say('Yes, confirm.', pending.state, ['hdfc'])
    const preview = say('Generate form', afterYes.state, ['hdfc'], { generate: true })
    expect(preview.state.wantsPreview).toBe(true)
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

describe('voice operation matches', () => {
  it('detects deposit across all 5 languages', () => {
    expect(isDepositMatch('பணம் செலுத்த')).toBe(true)
    expect(isDepositMatch('டெபாசிட்')).toBe(true)
    expect(isDepositMatch('பணம் செலுத்துதல் (Deposit)')).toBe(true)
    expect(isDepositMatch('पैसे जमा करना')).toBe(true)
    expect(isDepositMatch('नकद जमा (Deposit)')).toBe(true)
    expect(isDepositMatch('पैसे भरणे')).toBe(true)
    expect(isDepositMatch('నగదు డిపాజిట్')).toBe(true)
    expect(isDepositMatch('Cash Deposit')).toBe(true)
  })

  it('detects withdrawal across all 5 languages', () => {
    expect(isWithdrawalMatch('பணம் எடுக்க வேண்டும்')).toBe(true)
    expect(isWithdrawalMatch('பணம் எடுத்தல்')).toBe(true)
    expect(isWithdrawalMatch('பணம் எடுப்பு')).toBe(true)
    expect(isWithdrawalMatch('பணம் எடுப்பு (Withdrawal)')).toBe(true)
    expect(isWithdrawalMatch('पैसे निकालना')).toBe(true)
    expect(isWithdrawalMatch('नकद निकासी (Withdrawal)')).toBe(true)
    expect(isWithdrawalMatch('पैसे काढणे')).toBe(true)
    expect(isWithdrawalMatch('విత్‌డ్రా చేయాలి')).toBe(true)
    expect(isWithdrawalMatch('నగదు విత్‌డ్రా (Withdrawal)')).toBe(true)
    expect(isWithdrawalMatch('Cash Withdrawal')).toBe(true)
  })

  it('understands natural confirmations like "எஸ் ஆமா சரிதான்"', () => {
    const parsedYes = extractLocal('எஸ் ஆமா சரிதான்', banks, 'confirmAccount')
    expect(parsedYes.yes).toBe(true)
    expect(parsedYes.no).toBe(false)

    const parsedHindi = extractLocal('हाँ सही है', banks, 'confirmAccount')
    expect(parsedHindi.yes).toBe(true)

    const parsedMarathi = extractLocal('होय बरोबर आहे', banks, 'confirmAccount')
    expect(parsedMarathi.yes).toBe(true)

    const parsedTelugu = extractLocal('అవును సరిగ్గా ఉంది', banks, 'confirmAccount')
    expect(parsedTelugu.yes).toBe(true)

    const parsedNo = extractLocal('இல்லை தவறு', banks, 'confirmAccount')
    expect(parsedNo.no).toBe(true)
    expect(parsedNo.yes).toBe(false)
  })

  it('triggers wrongRetry on negative confirmation and allows re-entry', () => {
    let turn = say('I want to deposit ₹500 in SBI.')
    expect(turn.state.question).toBe('account')

    // Provide account number
    turn = say('account number is 1234567890', turn.state, ['sbi'])
    expect(turn.state.question).toBe('confirmAccount')

    // Reject it with vernacular "தவறு"
    const rejected = say('தவறு', turn.state, ['sbi'])
    expect(rejected.wrongRetry).toBe(true)
    expect(rejected.state.draft.accountConfirmed).toBe(false)
    expect(rejected.state.question).toBe('account')
  })

  it('supports voice-driven field edit dialogue at ready stage', () => {
    let turn = say('I want to deposit ₹500 in SBI.')
    // Skip optional fields to reach ready
    turn = say('skip', turn.state, ['sbi']) // skip account
    turn = say('skip', turn.state, ['sbi']) // skip name
    turn = say('skip', turn.state, ['sbi']) // skip branch
    turn = say('skip', turn.state, ['sbi']) // skip mobile
    expect(turn.state.question).toBe('ready')

    // User asks to change
    const changeTurn = say('மாற்று', turn.state, ['sbi'])
    expect(changeTurn.state.question).toBe('changeField')

    // User names the field to change: "தொகை"
    const pickAmount = say('தொகை', changeTurn.state, ['sbi'])
    expect(pickAmount.state.question).toBe('amount')

    // User enters new amount: 2000
    const newAmount = say('2000', pickAmount.state, ['sbi'])
    expect(newAmount.state.draft.amount).toBe(2000)
  })

  it('generates form when user says "generated" or "சரி" at ready', () => {
    let turn = say('I want to deposit ₹500 in SBI.')
    turn = say('skip', turn.state, ['sbi'])
    turn = say('skip', turn.state, ['sbi'])
    turn = say('skip', turn.state, ['sbi'])
    turn = say('skip', turn.state, ['sbi'])
    expect(turn.state.question).toBe('ready')

    const generated = say('generated', turn.state, ['sbi'])
    expect(generated.state.wantsPreview).toBe(true)
  })

  it('confirms mobile number with yes or no like account number', () => {
    let turn = say('I want to withdraw ₹500 from SBI.')
    turn = say('skip', turn.state, ['sbi']) // skip account
    turn = say('skip', turn.state, ['sbi']) // skip name
    turn = say('skip', turn.state, ['sbi']) // skip branch
    expect(turn.state.question).toBe('mobile')

    // User speaks mobile with spaces: "9047 257 564"
    turn = say('9047 257 564', turn.state, ['sbi'])
    expect(turn.state.question).toBe('confirmMobile')
    expect(turn.state.pendingMobile).toBe('9047257564')

    // Confirm with "yes"
    turn = say('yes', turn.state, ['sbi'])
    expect(turn.state.draft.mobile).toBe('9047257564')
    expect(turn.state.draft.mobileConfirmed).toBe(true)
    expect(turn.state.question).toBe('ready')
  })

  it('handles 9-digit mobile number like 860868289 and confirms with yes', () => {
    let turn = say('I want to withdraw ₹500 from SBI.')
    turn = say('skip', turn.state, ['sbi'])
    turn = say('skip', turn.state, ['sbi'])
    turn = say('skip', turn.state, ['sbi'])
    expect(turn.state.question).toBe('mobile')

    // User speaks 9 digits: "860868289"
    turn = say('860868289', turn.state, ['sbi'])
    expect(turn.state.question).toBe('confirmMobile')
    expect(turn.state.pendingMobile).toBe('860868289')

    // User confirms with "yes"
    turn = say('yes', turn.state, ['sbi'])
    expect(turn.state.draft.mobile).toBe('860868289')
    expect(turn.state.draft.mobileConfirmed).toBe(true)
    expect(turn.state.question).toBe('ready')
  })
})
