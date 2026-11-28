import { describe, expect, it } from 'vitest'
import { DEFAULT_BANKS, matchBankFromSpeech } from './banks'

describe('matchBankFromSpeech multi-lingual testing', () => {
  it('matches ICICI in Tamil, English, and Hindi', () => {
    expect(matchBankFromSpeech('ஐசிஐசி', DEFAULT_BANKS)?.id).toBe('icici')
    expect(matchBankFromSpeech('ICICI bank', DEFAULT_BANKS)?.id).toBe('icici')
    expect(matchBankFromSpeech('आईसीआईसीआई बैंक', DEFAULT_BANKS)?.id).toBe('icici')
  })

  it('matches State Bank of India in all forms without false positive', () => {
    expect(matchBankFromSpeech('SBI', DEFAULT_BANKS)?.id).toBe('sbi')
    expect(matchBankFromSpeech('ஸ்டேட் பாங்க்', DEFAULT_BANKS)?.id).toBe('sbi')
    expect(matchBankFromSpeech('स्टेट बैंक', DEFAULT_BANKS)?.id).toBe('sbi')
    expect(matchBankFromSpeech('state bank of india', DEFAULT_BANKS)?.id).toBe('sbi')
  })

  it('matches Canara Bank only when specifically requested', () => {
    expect(matchBankFromSpeech('canara', DEFAULT_BANKS)?.id).toBe('canara')
    expect(matchBankFromSpeech('கனரா வங்கி', DEFAULT_BANKS)?.id).toBe('canara')
    // Generic word "bank" should NOT match Canara or any other bank
    expect(matchBankFromSpeech('bank', DEFAULT_BANKS)).toBeNull()
    expect(matchBankFromSpeech('வங்கி', DEFAULT_BANKS)).toBeNull()
  })

  it('matches HDFC, Axis, PNB, Indian Bank, Kotak, IndusInd, Union, BoB', () => {
    expect(matchBankFromSpeech('hdfc', DEFAULT_BANKS)?.id).toBe('hdfc')
    expect(matchBankFromSpeech('axis', DEFAULT_BANKS)?.id).toBe('axis')
    expect(matchBankFromSpeech('pnb', DEFAULT_BANKS)?.id).toBe('pnb')
    expect(matchBankFromSpeech('indian bank', DEFAULT_BANKS)?.id).toBe('indian')
    expect(matchBankFromSpeech('kotak', DEFAULT_BANKS)?.id).toBe('kotak')
    expect(matchBankFromSpeech('indusind', DEFAULT_BANKS)?.id).toBe('indusind')
    expect(matchBankFromSpeech('union bank', DEFAULT_BANKS)?.id).toBe('union')
    expect(matchBankFromSpeech('baroda', DEFAULT_BANKS)?.id).toBe('bob')
  })
})
