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

  // Clean authentic monochrome bank challan palette (no green highlight!)
  const darkInk = rgb(0.08, 0.1, 0.12)
  const muted = rgb(0.35, 0.4, 0.45)
  const borderDark = rgb(0.2, 0.24, 0.3)
  const borderLight = rgb(0.72, 0.76, 0.8)
  const borderSoft = rgb(0.86, 0.88, 0.91)
  const white = rgb(1, 1, 1)
  const bgCell = rgb(0.97, 0.98, 0.99)
  const bgHeader = rgb(0.93, 0.95, 0.97)
  const lightGreyText = rgb(0.55, 0.6, 0.65)

  const widthOf = (text: string, size: number) =>
    chunks(text).reduce((sum, part) => sum + fonts[part.script].widthOfTextAtSize(part.text, size), 0)

  const draw = (text: string, x: number, y: number, size: number, color = darkInk) => {
    let cursor = x
    for (const part of chunks(text)) {
      page.drawText(part.text, { x: cursor, y, size, font: fonts[part.script], color })
      cursor += fonts[part.script].widthOfTextAtSize(part.text, size)
    }
  }

  const drawCenter = (text: string, centerX: number, y: number, size: number, color = darkInk) => {
    const w = widthOf(text, size)
    draw(text, centerX - w / 2, y, size, color)
  }

  const drawRight = (text: string, rightX: number, y: number, size: number, color = darkInk) => {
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
        const [y, m, d] = parts
        dateDigits = [...d.padStart(2, '0').split(''), ...m.padStart(2, '0').split(''), ...y.split('')]
      } else {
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

  const slipX = 42
  const slipW = 511
  const innerX = 54
  const innerW = 487
  const innerRight = innerX + innerW

  if (isDeposit) {
    // =========================================================================
    // CASH DEPOSIT SLIP (Faithful to Bank Pay-In Slip)
    // =========================================================================
    const slipTop = 792
    const slipBottom = 265
    const slipH = slipTop - slipBottom

    // Outer Challan Border & Background
    rect(slipX, slipBottom, slipW, slipH, {
      border: borderDark,
      borderWidth: 1.2,
      fill: white,
    })

    // 1. Slip Bank Header & Title (y = 720 to 792)
    draw(bank, innerX, 770, 15, darkInk)
    draw('CASH DEPOSIT (PAY-IN SLIP)', innerX, 756, 8, muted)

    const badgeW = 90
    const badgeH = 16
    rect(innerRight - badgeW, 766, badgeW, badgeH, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter('PAY-IN SLIP', innerRight - badgeW / 2, 771, 7, darkInk)

    // Challan Title Banner
    rect(slipX, 720, slipW, 20, { fill: darkInk })
    drawCenter(CHALLAN_STRINGS.depositTitle.en, slipX + slipW / 2, 726, 8, white)

    // 2. Branch & Date Row (y = 684 to 720)
    draw(`${bText(CHALLAN_STRINGS.branch, lang)}:`, innerX, 698, 8, muted)
    draw(branchVal, innerX + 70, 698, 9, darkInk)

    const dateLabel = `${bText(CHALLAN_STRINGS.date, lang)}:`
    drawRight(dateLabel, innerRight - 128, 698, 8, muted)
    const dateStart = innerRight - 120
    const boxW = 12
    const boxH = 15
    for (let i = 0; i < 8; i++) {
      let offset = i * (boxW + 2)
      if (i >= 2) offset += 3
      if (i >= 4) offset += 3
      const bx = dateStart + offset
      rect(bx, 692, boxW, boxH, { border: borderDark, borderWidth: 0.8, fill: white })
      drawCenter(dateDigits[i] || '', bx + boxW / 2, 696, 8.5, darkInk)
    }

    line(slipX, 684, slipX + slipW, 684, borderDark, 1)

    // 3. Account Number Boxed Grid (y = 640 to 684)
    draw(bText(CHALLAN_STRINGS.accountNo, lang), innerX, 668, 8, darkInk)
    drawRight('[X] SB   [ ] CA   [ ] OD   [ ] CC', innerRight, 668, 7.5, muted)

    const accBoxW = 18
    const accBoxH = 17
    const accGap = 3
    for (let i = 0; i < 14; i++) {
      const bx = innerX + i * (accBoxW + accGap)
      rect(bx, 646, accBoxW, accBoxH, { border: borderDark, borderWidth: 0.8, fill: bgCell })
      const digit = accDigits[i]?.trim() || ''
      if (digit) drawCenter(digit, bx + accBoxW / 2, 650, 8.5, darkInk)
    }

    line(slipX, 638, slipX + slipW, 638, borderDark, 1)

    // 4. Middle Section: Left Details & Right Denomination Table (y = 338 to 638)
    const midTop = 638
    const midBottom = 338
    const splitX = 310

    line(splitX, midTop, splitX, midBottom, borderDark, 1)

    // --- Left Column Details ---
    draw(`${bText(CHALLAN_STRINGS.paidToCreditOf, lang)}:`, innerX, 622, 7.5, muted)
    draw(holderVal, innerX, 608, 9, darkInk)
    line(innerX, 602, splitX - 10, 602, borderSoft, 0.6)

    draw(`${bText(CHALLAN_STRINGS.mobile, lang)}:`, innerX, 586, 7.5, muted)
    draw(mobileVal, innerX, 572, 9, darkInk)
    line(innerX, 566, splitX - 10, 566, borderSoft, 0.6)

    draw(`${bText(CHALLAN_STRINGS.pan, lang)}:`, innerX, 550, 7, muted)
    draw(panVal, innerX, 536, 8.5, darkInk)
    line(innerX, 530, splitX - 10, 530, borderSoft, 0.6)

    draw(`${bText(CHALLAN_STRINGS.totalAmountWords, lang)}:`, innerX, 510, 7.5, muted)
    draw(`${wordsVal} Only`, innerX, 492, 9, darkInk)
    line(innerX, 484, splitX - 10, 484, borderSoft, 0.6)

    // Signature box in left column
    rect(innerX, 350, splitX - innerX - 10, 60, { border: borderDark, borderWidth: 0.8, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.signHere, lang), innerX + (splitX - innerX - 10) / 2, 394, 7, lightGreyText)
    line(innerX + 15, 376, splitX - 25, 376, borderDark, 0.8)
    drawCenter(bText(CHALLAN_STRINGS.depositedBy, lang), innerX + (splitX - innerX - 10) / 2, 362, 7, darkInk)

    // --- Right Column: Denomination Breakdown Table ---
    const tColX = [splitX, splitX + 54, splitX + 96, splitX + 158, slipX + slipW]

    rect(splitX, midTop - 18, slipX + slipW - splitX, 18, { fill: bgHeader })
    line(splitX, midTop - 18, slipX + slipW, midTop - 18, borderLight, 1)
    line(tColX[1], midTop, tColX[1], midBottom, borderLight, 0.8)
    line(tColX[2], midTop, tColX[2], midBottom, borderLight, 0.8)
    line(tColX[3], midTop, tColX[3], midBottom, borderLight, 0.8)

    drawCenter('Denomin.', (tColX[0] + tColX[1]) / 2, midTop - 13, 7, darkInk)
    drawCenter('Pieces', (tColX[1] + tColX[2]) / 2, midTop - 13, 7, darkInk)
    drawRight('Rs. (₹)', tColX[3] - 6, midTop - 13, 7, darkInk)
    drawCenter('Ps.', (tColX[3] + tColX[4]) / 2, midTop - 13, 7, darkInk)

    let tableY = midTop - 18
    const rowH = 16

    for (const row of denoms.rows) {
      tableY -= rowH
      line(splitX, tableY, slipX + slipW, tableY, borderSoft, 0.6)
      draw(`₹ ${row.val}`, tColX[0] + 6, tableY + 4, 7.5, darkInk)
      drawCenter(row.count > 0 ? String(row.count) : '—', (tColX[1] + tColX[2]) / 2, tableY + 4, 7.5, darkInk)
      drawRight(row.total > 0 ? row.total.toLocaleString('en-IN') : '—', tColX[3] - 6, tableY + 4, 7.5, darkInk)
      drawCenter('00', (tColX[3] + tColX[4]) / 2, tableY + 4, 7, lightGreyText)
    }

    // Coins row
    tableY -= rowH
    line(splitX, tableY, slipX + slipW, tableY, borderSoft, 0.6)
    draw(bText(CHALLAN_STRINGS.coins, lang), tColX[0] + 6, tableY + 4, 7, muted)
    drawCenter(denoms.coins > 0 ? '1' : '—', (tColX[1] + tColX[2]) / 2, tableY + 4, 7.5, darkInk)
    drawRight(denoms.coins > 0 ? String(denoms.coins) : '—', tColX[3] - 6, tableY + 4, 7.5, darkInk)
    drawCenter('00', (tColX[3] + tColX[4]) / 2, tableY + 4, 7, lightGreyText)

    // Total Rs. row
    tableY -= 20
    rect(splitX, tableY, slipX + slipW - splitX, 20, { fill: bgHeader })
    line(splitX, tableY + 20, slipX + slipW, tableY + 20, borderDark, 1.2)
    line(splitX, tableY, slipX + slipW, tableY, borderDark, 1.2)

    draw(`${bText(CHALLAN_STRINGS.totalRs, lang)}:`, tColX[0] + 4, tableY + 6, 7.5, darkInk)
    drawCenter(String(denoms.totalCount), (tColX[1] + tColX[2]) / 2, tableY + 6, 8, darkInk)
    drawRight(`₹ ${amountFormatted}`, tColX[3] - 4, tableY + 6, 8.5, darkInk)
    drawCenter('00', (tColX[3] + tColX[4]) / 2, tableY + 6, 7.5, darkInk)

    // 5. Bottom Footer Row (y = 265 to 338)
    line(slipX, midBottom, slipX + slipW, midBottom, borderDark, 1)

    const footW = [120, 130, 130, 131]
    let curFootX = slipX

    rect(curFootX, slipBottom, footW[0], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter('Queue / Scroll No.', curFootX + footW[0] / 2, midBottom - 18, 6.5, muted)
    curFootX += footW[0]

    rect(curFootX, slipBottom, footW[1], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter('Journal / Trans No.', curFootX + footW[1] / 2, midBottom - 18, 6.5, muted)
    curFootX += footW[1]

    rect(curFootX, slipBottom, footW[2], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter(bText(CHALLAN_STRINGS.cashier, lang), curFootX + footW[2] / 2, midBottom - 18, 7, muted)
    drawCenter('Signature of Cashier', curFootX + footW[2] / 2, slipBottom + 14, 6.5, lightGreyText)
    curFootX += footW[2]

    rect(curFootX, slipBottom, footW[3], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter(bText(CHALLAN_STRINGS.officer, lang), curFootX + footW[3] / 2, midBottom - 18, 7, muted)
    drawCenter('Passing Officer', curFootX + footW[3] / 2, slipBottom + 14, 6.5, lightGreyText)

  } else {
    // =========================================================================
    // CASH WITHDRAWAL SLIP (Faithful to Bank Withdrawal Form)
    // =========================================================================
    const slipTop = 792
    const slipBottom = 310
    const slipH = slipTop - slipBottom

    // Outer Challan Border & Background
    rect(slipX, slipBottom, slipW, slipH, {
      border: borderDark,
      borderWidth: 1.2,
      fill: white,
    })

    // 1. Slip Bank Header & Title (y = 720 to 792)
    draw(bank, innerX, 770, 15, darkInk)
    draw('CASH WITHDRAWAL SLIP', innerX, 756, 8, muted)
    draw('(USABLE AT BASE BRANCH ONLY) • This form is not a cheque', innerX, 746, 6.5, lightGreyText)

    // Top-Right Badge: WITHDRAWAL FORM
    const badgeW = 96
    const badgeH = 16
    rect(innerRight - badgeW, 766, badgeW, badgeH, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter('WITHDRAWAL FORM', innerRight - badgeW / 2, 771, 7, darkInk)

    // Challan Title Banner
    rect(slipX, 720, slipW, 20, { fill: darkInk })
    drawCenter(CHALLAN_STRINGS.withdrawalTitle.en, slipX + slipW / 2, 726, 8, white)

    // 2. Branch & Date Row (y = 684 to 720)
    draw(`${bText(CHALLAN_STRINGS.branch, lang)}:`, innerX, 698, 8, muted)
    draw(branchVal, innerX + 70, 698, 9, darkInk)

    const dateLabel = `${bText(CHALLAN_STRINGS.date, lang)}:`
    drawRight(dateLabel, innerRight - 128, 698, 8, muted)
    const dateStart = innerRight - 120
    const boxW = 12
    const boxH = 15
    for (let i = 0; i < 8; i++) {
      let offset = i * (boxW + 2)
      if (i >= 2) offset += 3
      if (i >= 4) offset += 3
      const bx = dateStart + offset
      rect(bx, 692, boxW, boxH, { border: borderDark, borderWidth: 0.8, fill: white })
      drawCenter(dateDigits[i] || '', bx + boxW / 2, 696, 8.5, darkInk)
    }

    line(slipX, 684, slipX + slipW, 684, borderDark, 1)

    // 3. Account Number Boxed Grid (y = 640 to 684)
    draw(bText(CHALLAN_STRINGS.sbAccNo, lang), innerX, 668, 8, darkInk)
    drawRight('to the debit of my/our A/c', innerRight, 668, 7.5, muted)

    const accBoxW = 18
    const accBoxH = 17
    const accGap = 3
    for (let i = 0; i < 14; i++) {
      const bx = innerX + i * (accBoxW + accGap)
      rect(bx, 646, accBoxW, accBoxH, { border: borderDark, borderWidth: 0.8, fill: bgCell })
      const digit = accDigits[i]?.trim() || ''
      if (digit) drawCenter(digit, bx + accBoxW / 2, 650, 8.5, darkInk)
    }

    line(slipX, 638, slipX + slipW, 638, borderDark, 0.8)

    // 4. Account Holder Name & Mobile Number (y = 586 to 638)
    draw(`${bText(CHALLAN_STRINGS.holder, lang)}:`, innerX, 622, 7.5, muted)
    drawRight(holderVal, innerRight, 622, 9, darkInk)
    line(innerX, 614, innerRight, 614, borderSoft, 0.6)

    draw(`${bText(CHALLAN_STRINGS.mobile, lang)}:`, innerX, 598, 7.5, muted)
    drawRight(mobileVal, innerRight, 598, 9, darkInk)

    line(slipX, 586, slipX + slipW, 586, borderDark, 1)

    // 5. Pay Clause & Amount in Figures Box (y = 530 to 586)
    draw(`${bText(CHALLAN_STRINGS.payClause, lang)}:`, innerX, 568, 7.5, muted)
    draw(`${wordsVal} Only`, innerX, 546, 9.5, darkInk)
    line(innerX, 540, 360, 540, borderDark, 0.8)

    // Right: Amount in Figures Box
    rect(370, 538, innerRight - 370, 38, { border: borderDark, borderWidth: 1.2, fill: white })
    draw('₹ :', 382, 551, 11, darkInk)
    draw(`${amountFormatted} /-`, 406, 551, 12, darkInk)

    line(slipX, 530, slipX + slipW, 530, borderDark, 1)

    // 6. Signature of Account Holder & Passbook Verification (y = 466 to 530)
    draw('Passbook produced & verified', innerX, 494, 7.5, muted)

    const signBoxX = 320
    const signBoxW = innerRight - signBoxX
    rect(signBoxX, 472, signBoxW, 52, { border: borderDark, borderWidth: 1, fill: white })
    drawCenter('( Sign Here )', signBoxX + signBoxW / 2, 508, 7, lightGreyText)
    line(signBoxX + 15, 492, signBoxX + signBoxW - 15, 492, borderDark, 0.8)
    drawCenter('SIGNATURE OF ACCOUNT HOLDER(S)', signBoxX + signBoxW / 2, 480, 6.5, darkInk)

    line(slipX, 466, slipX + slipW, 466, borderDark, 1)

    // 7. For Office Use Section (y = 310 to 466)
    rect(slipX, 448, slipW, 18, { fill: bgHeader, border: borderDark, borderWidth: 0.8 })
    drawCenter(bText(CHALLAN_STRINGS.officeUse, lang), slipX + slipW / 2, 453, 7.5, darkInk)

    const offY = 448
    draw(`${bText(CHALLAN_STRINGS.transId, lang)}: ________________________________`, innerX, offY - 26, 7, muted)
    draw(`${bText(CHALLAN_STRINGS.tokenNo, lang)}: ________________________________`, innerX, offY - 50, 7, muted)
    draw('Pay to Sh./Smt./Ms.: _______________________________', innerX, offY - 74, 7, muted)
    draw('₹ : ____________________________________________', innerX, offY - 98, 7, muted)

    const stampBoxX = 320
    const stampBoxW = innerRight - stampBoxX
    rect(stampBoxX, 386, stampBoxW, 50, { border: borderLight, borderWidth: 0.6, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.cashier, lang), stampBoxX + stampBoxW / 2, 420, 6.5, muted)
    drawCenter('Signature of Cashier', stampBoxX + stampBoxW / 2, 396, 6, lightGreyText)

    rect(stampBoxX, 326, stampBoxW, 50, { border: borderLight, borderWidth: 0.6, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.officer, lang), stampBoxX + stampBoxW / 2, 360, 6.5, muted)
    drawCenter('Signature of Passing Officer', stampBoxX + stampBoxW / 2, 336, 6, lightGreyText)
  }

  return doc.save()
}
