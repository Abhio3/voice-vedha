import 'regenerator-runtime/runtime'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb } from 'pdf-lib'
import {
  bText,
  CHALLAN_STRINGS,
  computeDenominations,
  type DenominationSummary,
} from './challan'

export type FontFiles = {
  latin: ArrayBuffer
  tamil: ArrayBuffer
  deva: ArrayBuffer
  telugu: ArrayBuffer
}

export type PdfRow = { label: string; value: string; placeholder: boolean }

export type PdfInput = {
  // Primary Challan Fields
  bank: string
  transactionType?: 'cash_deposit' | 'cash_withdrawal'
  branch?: string
  date: string
  dateDigits?: string[]
  accountNumber?: string
  accountDigits?: string[]
  holderName?: string
  mobile?: string
  pan?: string
  amount?: string
  numericAmount?: number
  words: string
  denominations?: DenominationSummary
  lang?: string

  // Legacy / Fallback Fields
  title?: string
  disclaimer?: string
  bankLabel?: string
  serviceLabel?: string
  service?: string
  dateLabel?: string
  amountLabel?: string
  wordsLabel?: string
  rows?: PdfRow[]
  signature?: string
  signHere?: string
  generated?: string
}

let cached: FontFiles | null = null

export async function loadFonts() {
  if (cached) return cached
  const load = async (name: string) => {
    const res = await fetch(`/fonts/${name}`)
    if (!res.ok) throw new Error(name)
    return res.arrayBuffer()
  }
  cached = {
    latin: await load('NotoSans-Regular.ttf'),
    tamil: await load('NotoSansTamil-Regular.ttf'),
    deva: await load('NotoSansDevanagari-Regular.ttf'),
    telugu: await load('NotoSansTelugu-Regular.ttf'),
  }
  return cached
}

function scriptOf(char: string) {
  const code = char.codePointAt(0) ?? 0
  if (code >= 0x0b80 && code <= 0x0bff) return 'tamil' as const
  if (code >= 0x0c00 && code <= 0x0c7f) return 'telugu' as const
  if (code >= 0x0900 && code <= 0x097f) return 'deva' as const
  return 'latin' as const
}

function chunks(text: string) {
  const parts: { script: ReturnType<typeof scriptOf>; text: string }[] = []
  for (const char of text) {
    const script = scriptOf(char)
    const last = parts[parts.length - 1]
    if (last?.script === script) last.text += char
    else parts.push({ script, text: char })
  }
  return parts
}

export async function buildPdf(input: PdfInput, files: FontFiles): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)

  const fonts = {
    latin: await doc.embedFont(files.latin, { subset: true }),
    tamil: await doc.embedFont(files.tamil, { subset: true }),
    deva: await doc.embedFont(files.deva, { subset: true }),
    telugu: await doc.embedFont(files.telugu, { subset: true }),
  }

  const page = doc.addPage([595.28, 841.89])

  // Color Palette matching bank challans
  const ink = rgb(0.08, 0.1, 0.12)
  const muted = rgb(0.38, 0.43, 0.48)
  const darkNavy = rgb(0.08, 0.12, 0.22)
  const borderDark = rgb(0.2, 0.25, 0.32)
  const borderLight = rgb(0.72, 0.77, 0.83)
  const borderExtraLight = rgb(0.86, 0.89, 0.93)
  const white = rgb(1, 1, 1)
  const bgOffWhite = rgb(0.985, 0.99, 0.995)
  const bgSlate = rgb(0.94, 0.955, 0.97)
  const bgEmerald = rgb(0.93, 0.975, 0.945)
  const greenBorder = rgb(0.12, 0.48, 0.22)
  const greenText = rgb(0.05, 0.35, 0.15)
  const lightGreyText = rgb(0.62, 0.67, 0.72)

  const widthOf = (text: string, size: number) =>
    chunks(text).reduce((sum, part) => sum + fonts[part.script].widthOfTextAtSize(part.text, size), 0)

  const draw = (text: string, x: number, y: number, size: number, color = ink) => {
    let cursor = x
    for (const part of chunks(text)) {
      page.drawText(part.text, { x: cursor, y, size, font: fonts[part.script], color })
      cursor += fonts[part.script].widthOfTextAtSize(part.text, size)
    }
  }

  const drawCenter = (text: string, centerX: number, y: number, size: number, color = ink) => {
    const w = widthOf(text, size)
    draw(text, centerX - w / 2, y, size, color)
  }

  const drawRight = (text: string, rightX: number, y: number, size: number, color = ink) => {
    const w = widthOf(text, size)
    draw(text, rightX - w, y, size, color)
  }

  const rect = (
    x: number,
    y: number,
    width: number,
    height: number,
    options: {
      border?: ReturnType<typeof rgb>
      borderWidth?: number
      fill?: ReturnType<typeof rgb>
    } = {},
  ) => {
    page.drawRectangle({
      x,
      y,
      width,
      height,
      borderColor: options.border,
      borderWidth: options.borderWidth ?? (options.border ? 1 : 0),
      color: options.fill,
    })
  }

  const line = (x1: number, y1: number, x2: number, y2: number, color = borderLight, thickness = 1) => {
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness,
      color,
    })
  }

  const isDeposit = input.transactionType !== 'cash_withdrawal'
  const lang = (input.lang?.slice(0, 2) as keyof typeof CHALLAN_STRINGS.depositTitle) || 'en'
  const bank = input.bank || 'Bank'
  const branchVal = input.branch || 'Main Branch'
  const holderVal = input.holderName || '—'
  const mobileVal = input.mobile || '—'
  const panVal = input.pan || '—'
  const amountStr = input.amount?.replace(/^[₹\s]+/, '').replace(/\s*\/-$/, '') || (input.numericAmount != null ? input.numericAmount.toLocaleString('en-IN') : '0')
  const amountFormatted = amountStr
  const wordsVal = input.words ? `${input.words} Only` : '—'

  // Date 8 digits [D, D, M, M, Y, Y, Y, Y]
  let dateDigits = input.dateDigits
  if (!dateDigits || dateDigits.length !== 8) {
    const parts = (input.date || '2026-11-28').split(/[-/]/)
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        const [y, m, d] = parts
        dateDigits = [...d.padStart(2, '0').split(''), ...m.padStart(2, '0').split(''), ...y.split('')]
      } else {
        // DD-MM-YYYY
        const [d, m, y] = parts
        dateDigits = [...d.padStart(2, '0').split(''), ...m.padStart(2, '0').split(''), ...y.split('')]
      }
    } else {
      dateDigits = ['2', '8', '1', '1', '2', '0', '2', '6']
    }
  }

  // Account 14 single-line digits
  const rawAcc = input.accountNumber || ''
  const accDigits = input.accountDigits && input.accountDigits.length === 14
    ? input.accountDigits
    : rawAcc.padEnd(14, ' ').slice(0, 14).split('')

  const denoms = input.denominations || computeDenominations(input.numericAmount ?? (Number(amountStr.replace(/,/g, '')) || 0))

  // Layout boundaries
  const slipX = 42
  const slipW = 511
  const innerX = 54
  const innerW = 487

  if (isDeposit) {
    // -------------------------------------------------------------
    // CASH DEPOSIT (PAY-IN SLIP)
    // -------------------------------------------------------------
    const slipTop = 792
    const slipBottom = 258
    const slipH = slipTop - slipBottom

    // Outer Challan Border & Background
    rect(slipX, slipBottom, slipW, slipH, {
      border: borderDark,
      borderWidth: 1.5,
      fill: bgOffWhite,
    })

    // Bank Header & Pay-in Slip Badge
    draw(bank, innerX, 764, 18, darkNavy)
    draw('CASH DEPOSIT (PAY-IN SLIP)', innerX, 750, 8.5, muted)

    // Badge on top right
    rect(440, 756, 101, 20, { border: borderLight, borderWidth: 1, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.depositBadge, lang), 490, 762, 8.5, darkNavy)

    // Dark Navy Title Banner
    rect(slipX, 720, slipW, 22, { fill: darkNavy })
    const bannerTitle = lang === 'en'
      ? CHALLAN_STRINGS.depositTitle.en
      : `${CHALLAN_STRINGS.depositTitle.en}  -  ${CHALLAN_STRINGS.depositTitle[lang] || ''}`
    drawCenter(bannerTitle, slipX + slipW / 2, 727, 9.5, white)

    // Branch & Date Row
    line(slipX, 720, slipX + slipW, 720, borderLight, 1)
    const branchLabel = `${bText(CHALLAN_STRINGS.branch, lang)}:`
    draw(branchLabel, innerX, 703, 9, muted)
    const branchLblW = widthOf(branchLabel, 9)
    draw(branchVal, innerX + branchLblW + 6, 703, 10, darkNavy)

    // Date label & 8 boxed digits
    const dateLabel = `${bText(CHALLAN_STRINGS.date, lang)}:`
    draw(dateLabel, 356, 703, 8.5, muted)
    const dateStart = 426
    const boxW = 12
    const boxH = 15
    for (let i = 0; i < 8; i++) {
      let offset = i * (boxW + 2)
      if (i >= 2) offset += 3 // space after DD
      if (i >= 4) offset += 3 // space after MM
      const bx = dateStart + offset
      rect(bx, 696, boxW, boxH, { border: borderDark, borderWidth: 0.8, fill: white })
      drawCenter(dateDigits[i] || '', bx + boxW / 2, 700, 8.5, darkNavy)
    }

    line(slipX, 690, slipX + slipW, 690, borderLight, 1)

    // Single-Line 14-Box Account Number Section
    rect(innerX, 646, innerW, 38, { border: borderLight, borderWidth: 1, fill: white })
    draw(bText(CHALLAN_STRINGS.accountNo, lang), innerX + 8, 672, 8, muted)
    draw('[X] SB   [ ] CA   [ ] OD   [ ] CC', 382, 672, 8, muted)

    // 14 boxes in ONE row
    const accBoxW = 20
    const accBoxH = 16
    const accGap = 3
    const accStartX = innerX + 8
    for (let i = 0; i < 14; i++) {
      const bx = accStartX + i * (accBoxW + accGap)
      rect(bx, 650, accBoxW, accBoxH, { border: borderDark, borderWidth: 1, fill: bgSlate })
      const digit = accDigits[i]?.trim() || ''
      if (digit) {
        drawCenter(digit, bx + accBoxW / 2, 654, 9, darkNavy)
      }
    }

    // Account Holder Name Row
    line(innerX, 640, innerX + innerW, 640, borderExtraLight, 0.8)
    draw(`${bText(CHALLAN_STRINGS.holder, lang)}:`, innerX + 4, 626, 8.5, muted)
    draw(holderVal, innerX + 180, 626, 9.5, darkNavy)

    // Mobile Number & PAN Row
    line(innerX, 620, innerX + innerW, 620, borderExtraLight, 0.8)
    draw(`${bText(CHALLAN_STRINGS.mobile, lang)}:`, innerX + 4, 606, 8.5, muted)
    draw(mobileVal, innerX + 85, 606, 9.5, darkNavy)

    draw(`${bText(CHALLAN_STRINGS.pan, lang)}:`, 270, 606, 8, muted)
    draw(panVal, 480, 606, 8.5, darkNavy)

    // Total Amount Box (Emerald Green highlight)
    rect(innerX, 552, innerW, 44, { border: greenBorder, borderWidth: 1.5, fill: bgEmerald })
    draw(`TOTAL AMOUNT / ${bText(CHALLAN_STRINGS.amountFigures, lang)}`, innerX + 10, 582, 7.5, greenText)
    draw(`Rs. ${amountFormatted} /-`, innerX + 10, 564, 15, greenText)

    // Official copy badge
    rect(430, 572, 101, 18, { fill: greenBorder })
    drawCenter(bText(CHALLAN_STRINGS.officialCopy, lang), 480, 577, 8, white)

    // Amount in words inside emerald box
    line(innerX + 10, 560, innerX + innerW - 10, 560, rgb(0.8, 0.9, 0.82), 0.8)
    draw(`${CHALLAN_STRINGS.amountWords.en}: ${wordsVal}`, innerX + 10, 552, 7.5, greenText)

    // Cash Denomination Breakdown Table
    const tableTop = 540
    rect(innerX, tableTop - 15, innerW, 15, { fill: bgSlate, border: borderLight, borderWidth: 1 })
    drawCenter(bText(CHALLAN_STRINGS.breakdown, lang), innerX + innerW / 2, tableTop - 11, 7.5, darkNavy)

    // Table Header
    const colX = [innerX, innerX + 130, innerX + 210, innerX + 410, innerX + innerW]
    rect(innerX, tableTop - 30, innerW, 15, { fill: rgb(0.96, 0.97, 0.98), border: borderLight, borderWidth: 1 })
    draw(bText(CHALLAN_STRINGS.denominations, lang), colX[0] + 6, tableTop - 26, 7.5, muted)
    drawCenter(bText(CHALLAN_STRINGS.pieces, lang), (colX[1] + colX[2]) / 2, tableTop - 26, 7.5, muted)
    drawRight('Rs. (₹)', colX[3] - 10, tableTop - 26, 7.5, muted)
    drawCenter('Ps.', (colX[3] + colX[4]) / 2, tableTop - 26, 7.5, muted)

    // Note rows
    let currentY = tableTop - 30
    for (const row of denoms.rows) {
      currentY -= 14
      rect(innerX, currentY, innerW, 14, { border: borderExtraLight, borderWidth: 0.6 })
      line(colX[1], currentY, colX[1], currentY + 14, borderExtraLight, 0.6)
      line(colX[2], currentY, colX[2], currentY + 14, borderExtraLight, 0.6)
      line(colX[3], currentY, colX[3], currentY + 14, borderExtraLight, 0.6)

      draw(`Rs. ${row.val}`, colX[0] + 8, currentY + 4, 8, darkNavy)
      drawCenter(row.count > 0 ? String(row.count) : '—', (colX[1] + colX[2]) / 2, currentY + 4, 8, darkNavy)
      drawRight(row.total > 0 ? row.total.toLocaleString('en-IN') : '—', colX[3] - 10, currentY + 4, 8, darkNavy)
      drawCenter('00', (colX[3] + colX[4]) / 2, currentY + 4, 7.5, lightGreyText)
    }

    // Coins row
    currentY -= 14
    rect(innerX, currentY, innerW, 14, { border: borderExtraLight, borderWidth: 0.6 })
    line(colX[1], currentY, colX[1], currentY + 14, borderExtraLight, 0.6)
    line(colX[2], currentY, colX[2], currentY + 14, borderExtraLight, 0.6)
    line(colX[3], currentY, colX[3], currentY + 14, borderExtraLight, 0.6)
    draw(bText(CHALLAN_STRINGS.coins, lang), colX[0] + 8, currentY + 4, 8, muted)
    drawCenter(denoms.coins > 0 ? '1' : '—', (colX[1] + colX[2]) / 2, currentY + 4, 8, darkNavy)
    drawRight(denoms.coins > 0 ? String(denoms.coins) : '—', colX[3] - 10, currentY + 4, 8, darkNavy)
    drawCenter('00', (colX[3] + colX[4]) / 2, currentY + 4, 7.5, lightGreyText)

    // Total row
    currentY -= 16
    rect(innerX, currentY, innerW, 16, { fill: bgSlate, border: borderDark, borderWidth: 1 })
    line(colX[1], currentY, colX[1], currentY + 16, borderLight, 1)
    line(colX[2], currentY, colX[2], currentY + 16, borderLight, 1)
    line(colX[3], currentY, colX[3], currentY + 16, borderLight, 1)
    draw(bText(CHALLAN_STRINGS.total, lang), colX[0] + 8, currentY + 4, 8, darkNavy)
    drawCenter(String(denoms.totalCount), (colX[1] + colX[2]) / 2, currentY + 4, 8.5, darkNavy)
    drawRight(`Rs. ${amountFormatted}`, colX[3] - 10, currentY + 4, 9, darkNavy)
    drawCenter('00', (colX[3] + colX[4]) / 2, currentY + 4, 8, darkNavy)

    // Signatures Section
    line(slipX, 332, slipX + slipW, 332, borderLight, 1)

    // Cashier stamp box
    rect(innerX, 268, 85, 54, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.cashier, lang), innerX + 42, 310, 7.5, muted)
    drawCenter('Stamp', innerX + 42, 276, 7.5, lightGreyText)

    // Officer stamp box
    rect(innerX + 95, 268, 85, 54, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.officer, lang), innerX + 95 + 42, 310, 7.5, muted)
    drawCenter('Stamp', innerX + 95 + 42, 276, 7.5, lightGreyText)

    // Depositor signature box with ( Sign Here )
    rect(310, 264, 231, 60, { border: borderDark, borderWidth: 1.2, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.signHere, lang), 425, 304, 8.5, lightGreyText)
    line(325, 284, 525, 284, borderDark, 0.8)
    drawCenter(bText(CHALLAN_STRINGS.signatureDepositor, lang), 425, 272, 7.5, darkNavy)

  } else {
    // -------------------------------------------------------------
    // CASH WITHDRAWAL SLIP
    // -------------------------------------------------------------
    const slipTop = 792
    const slipBottom = 330
    const slipH = slipTop - slipBottom

    // Outer Challan Border & Background
    rect(slipX, slipBottom, slipW, slipH, {
      border: borderDark,
      borderWidth: 1.5,
      fill: bgOffWhite,
    })

    // Bank Header & Sub-notices
    draw(bank, innerX, 764, 18, darkNavy)
    draw('CASH WITHDRAWAL SLIP', innerX, 751, 8.5, muted)
    draw(bText(CHALLAN_STRINGS.passbookNotice, lang), innerX, 740, 7, darkNavy)

    // Badge on top right
    rect(420, 755, 121, 22, { border: borderLight, borderWidth: 1, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.withdrawalBadge, lang), 480, 762, 8, darkNavy)

    // Dark Navy Title Banner
    rect(slipX, 716, slipW, 22, { fill: darkNavy })
    const bannerTitle = lang === 'en'
      ? CHALLAN_STRINGS.withdrawalTitle.en
      : `${CHALLAN_STRINGS.withdrawalTitle.en}  -  ${CHALLAN_STRINGS.withdrawalTitle[lang] || ''}`
    drawCenter(bannerTitle, slipX + slipW / 2, 723, 9.5, white)

    // Branch & Date Row
    line(slipX, 716, slipX + slipW, 716, borderLight, 1)
    const branchLabel = `${bText(CHALLAN_STRINGS.branch, lang)}:`
    draw(branchLabel, innerX, 699, 9, muted)
    const branchLblW = widthOf(branchLabel, 9)
    draw(branchVal, innerX + branchLblW + 6, 699, 10, darkNavy)

    // Date label & 8 boxed digits
    const dateLabel = `${bText(CHALLAN_STRINGS.date, lang)}:`
    draw(dateLabel, 356, 699, 8.5, muted)
    const dateStart = 426
    const boxW = 12
    const boxH = 15
    for (let i = 0; i < 8; i++) {
      let offset = i * (boxW + 2)
      if (i >= 2) offset += 3 // space after DD
      if (i >= 4) offset += 3 // space after MM
      const bx = dateStart + offset
      rect(bx, 692, boxW, boxH, { border: borderDark, borderWidth: 0.8, fill: white })
      drawCenter(dateDigits[i] || '', bx + boxW / 2, 696, 8.5, darkNavy)
    }

    line(slipX, 686, slipX + slipW, 686, borderLight, 1)

    // Single-Line 14-Box Account Number Section
    rect(innerX, 642, innerW, 38, { border: borderLight, borderWidth: 1, fill: white })
    draw(bText(CHALLAN_STRINGS.sbAccNo, lang), innerX + 8, 668, 8, muted)
    draw(bText(CHALLAN_STRINGS.debitOf, lang), 370, 668, 7.5, muted)

    // 14 boxes in ONE row
    const accBoxW = 20
    const accBoxH = 16
    const accGap = 3
    const accStartX = innerX + 8
    for (let i = 0; i < 14; i++) {
      const bx = accStartX + i * (accBoxW + accGap)
      rect(bx, 646, accBoxW, accBoxH, { border: borderDark, borderWidth: 1, fill: bgSlate })
      const digit = accDigits[i]?.trim() || ''
      if (digit) {
        drawCenter(digit, bx + accBoxW / 2, 650, 9, darkNavy)
      }
    }

    // Account Holder Name & Mobile
    line(innerX, 636, innerX + innerW, 636, borderExtraLight, 0.8)
    draw(`${bText(CHALLAN_STRINGS.holder, lang)}:`, innerX + 4, 622, 8.5, muted)
    draw(holderVal, innerX + 180, 622, 9.5, darkNavy)

    line(innerX, 614, innerX + innerW, 614, borderExtraLight, 0.8)
    draw(`${bText(CHALLAN_STRINGS.mobile, lang)}:`, innerX + 4, 600, 8.5, muted)
    draw(mobileVal, innerX + 85, 600, 9.5, darkNavy)

    // Pay Order Clause & Amount Figures Box
    rect(innerX, 536, innerW, 56, { border: greenBorder, borderWidth: 1.5, fill: bgEmerald })
    draw(`${bText(CHALLAN_STRINGS.payClause, lang)}:`, innerX + 10, 574, 8, greenText)
    draw(wordsVal, innerX + 10, 556, 9.5, darkNavy)
    line(innerX + 10, 552, 360, 552, borderLight, 0.8)

    // Amount Figures Box inside emerald container
    rect(370, 542, 161, 44, { border: greenBorder, borderWidth: 1.2, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.amountFigures, lang), 450, 572, 7.5, greenText)
    drawCenter(`Rs. ${amountFormatted} /-`, 450, 552, 13, greenText)

    // Disclaimer
    draw(bText(CHALLAN_STRINGS.withdrawalNotice, lang), innerX + 4, 522, 7, muted)

    // Signatures Area
    line(slipX, 514, slipX + slipW, 514, borderLight, 1)

    // Left: Passbook verified box
    rect(innerX, 436, 190, 68, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter('Passbook produced & verified', innerX + 95, 484, 8, muted)
    line(innerX + 20, 458, innerX + 170, 458, borderLight, 0.8)
    drawCenter('Signature of Official', innerX + 95, 446, 7.5, lightGreyText)

    // Right: Signature of Account Holder(s) box with ( Sign Here )
    rect(260, 432, 281, 74, { border: borderDark, borderWidth: 1.2, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.signHere, lang), 400, 478, 8.5, lightGreyText)
    line(280, 456, 520, 456, borderDark, 0.8)
    drawCenter(bText(CHALLAN_STRINGS.signatureHolder, lang), 400, 442, 8, darkNavy)

    // FOR OFFICE USE ONLY Box
    line(slipX, 422, slipX + slipW, 422, borderLight, 1)
    rect(innerX, 340, innerW, 74, { border: borderLight, borderWidth: 1, fill: bgSlate })
    rect(innerX, 396, innerW, 18, { fill: rgb(0.9, 0.92, 0.95) })
    drawCenter(bText(CHALLAN_STRINGS.officeUse, lang), innerX + innerW / 2, 401, 7.5, darkNavy)

    const cellW = (innerW - 24) / 3
    const cellH = 44
    const cellY = 346

    // Cell 1: Trans. ID / Scroll
    rect(innerX + 6, cellY, cellW, cellH, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter('Trans. ID / Scroll', innerX + 6 + cellW / 2, cellY + 30, 7.5, muted)

    // Cell 2: Token No.
    rect(innerX + 12 + cellW, cellY, cellW, cellH, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter('Token No.', innerX + 12 + cellW * 1.5, cellY + 30, 7.5, muted)

    // Cell 3: Passing Officer
    rect(innerX + 18 + cellW * 2, cellY, cellW, cellH, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.officer, lang), innerX + 18 + cellW * 2.5, cellY + 30, 7.5, muted)
  }

  return doc.save()
}
