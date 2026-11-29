// @ts-expect-error Node built-in in test environment
import fs from 'node:fs'
// @ts-expect-error Node built-in in test environment
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildPdf, type FontFiles, type PdfInput } from './generate'

describe('PDF Generation', () => {
  const fontDir = path.resolve('public/fonts')
  const files: FontFiles = {
    latin: fs.readFileSync(path.join(fontDir, 'NotoSans-Regular.ttf')).buffer as ArrayBuffer,
    tamil: fs.readFileSync(path.join(fontDir, 'NotoSansTamil-Regular.ttf')).buffer as ArrayBuffer,
    deva: fs.readFileSync(path.join(fontDir, 'NotoSansDevanagari-Regular.ttf')).buffer as ArrayBuffer,
    telugu: fs.readFileSync(path.join(fontDir, 'NotoSansTelugu-Regular.ttf')).buffer as ArrayBuffer,
  }

  it('generates authentic cash deposit slip matching sample', async () => {
    const input: PdfInput = {
      bank: 'Indian Bank',
      transactionType: 'cash_deposit',
      branch: 'Tindivanam',
      date: '2026-11-28',
      dateDigits: ['2', '8', '1', '1', '2', '0', '2', '6'],
      accountNumber: '875696352',
      accountDigits: ['8', '7', '5', '6', '9', '6', '3', '5', '2', ' ', ' ', ' ', ' ', ' '],
      holderName: 'yoganandani',
      mobile: '8608160617',
      pan: 'ABCDE1234F',
      amount: '58',
      numericAmount: 58,
      words: 'Fifty-eight rupees only',
      lang: 'ta',
    }

    const bytes = await buildPdf(input, files)
    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(bytes.length).toBeGreaterThan(1000)

    const pdfText = new TextDecoder('latin1').decode(bytes)
    expect(pdfText).not.toContain('Voice Vedha')
    expect(pdfText).not.toContain('Demo template')
    expect(pdfText).not.toContain('OFFICIAL COPY')
  })

  it('generates authentic cash withdrawal slip matching sample', async () => {
    const input: PdfInput = {
      bank: 'Indian Bank',
      transactionType: 'cash_withdrawal',
      branch: 'Tindivanam',
      date: '2026-11-28',
      dateDigits: ['2', '8', '1', '1', '2', '0', '2', '6'],
      accountNumber: '875696352',
      accountDigits: ['8', '7', '5', '6', '9', '6', '3', '5', '2', ' ', ' ', ' ', ' ', ' '],
      holderName: 'yoganandani',
      mobile: '8608160617',
      amount: '5000',
      numericAmount: 5000,
      words: 'Five thousand rupees only',
      lang: 'hi',
    }

    const bytes = await buildPdf(input, files)
    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(bytes.length).toBeGreaterThan(1000)

    const pdfText = new TextDecoder('latin1').decode(bytes)
    expect(pdfText).not.toContain('Voice Vedha')
    expect(pdfText).not.toContain('Demo template')
    expect(pdfText).not.toContain('OFFICIAL COPY')
  })
})
