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

  if (isDeposit) {
    // =========================================================================
    // CASH DEPOSIT SLIP (Faithful to Central Bank of India Sample - Image 3)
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

    // 1. Header (y = 745 to 792)
    // Top-left: For Cash Deposit
    draw(bText(CHALLAN_STRINGS.forCashDeposit, lang), innerX, 775, 8.5, darkInk)
    draw(bank, innerX, 755, 16, darkInk)

    // Top-right: Date & Voucher
    const dateLabel = `${bText(CHALLAN_STRINGS.date, lang)}:`
    draw(dateLabel, 356, 775, 8.5, darkInk)
    const dateStart = 426
    const boxW = 12
    const boxH = 15
    for (let i = 0; i < 8; i++) {
      let offset = i * (boxW + 2)
      if (i >= 2) offset += 3
      if (i >= 4) offset += 3
      const bx = dateStart + offset
      rect(bx, 768, boxW, boxH, { border: borderDark, borderWidth: 0.8, fill: white })
      drawCenter(dateDigits[i] || '', bx + boxW / 2, 772, 8.5, darkInk)
    }

    draw(`${bText(CHALLAN_STRINGS.voucherNo, lang)}:`, 356, 753, 7.5, muted)
    const vStart = 426
    for (let i = 0; i < 4; i++) {
      const bx = vStart + i * 16
      rect(bx, 749, 14, 12, { border: borderLight, borderWidth: 0.6, fill: white })
    }

    line(slipX, 742, slipX + slipW, 742, borderDark, 1)

    // 2. Branch Name Row (y = 722 to 742)
    draw(`${bText(CHALLAN_STRINGS.cashDepositedIn, lang)}:`, innerX, 728, 8, muted)
    draw(branchVal, 240, 728, 9, darkInk)
    line(innerX, 723, innerX + innerW, 723, borderSoft, 0.8)

    // 3. Credit Account Number Row (y = 680 to 722)
    // Single-line 14-box grid across top
    draw(`${bText(CHALLAN_STRINGS.accountNo, lang)}:`, innerX, 706, 8, darkInk)
    draw('[X] SB   [ ] CA   [ ] OD   [ ] CC   [ ] D Loan', 345, 706, 7.5, muted)

    const accBoxW = 18
    const accBoxH = 16
    const accGap = 2
    for (let i = 0; i < 14; i++) {
      const bx = innerX + i * (accBoxW + accGap)
      rect(bx, 686, accBoxW, accBoxH, { border: borderDark, borderWidth: 0.8, fill: bgCell })
      const digit = accDigits[i]?.trim() || ''
      if (digit) drawCenter(digit, bx + accBoxW / 2, 690, 8.5, darkInk)
    }

    line(slipX, 678, slipX + slipW, 678, borderDark, 1)

    // 4. Middle Section: Left Details (~285pt) & Right Denomination Table (~202pt)
    const midTop = 678
    const midBottom = 338
    const splitX = 337

    line(splitX, midTop, splitX, midBottom, borderDark, 1)

    // --- Left Column Details (matching Image 3) ---
    // Paid into credit of
    draw(`${bText(CHALLAN_STRINGS.paidToCreditOf, lang)}:`, innerX, 662, 7.5, muted)
    draw(holderVal, innerX, 646, 9.5, darkInk)
    line(innerX, 640, splitX - 10, 640, borderSoft, 0.6)

    // Mobile Number
    draw(`${bText(CHALLAN_STRINGS.mobile, lang)}:`, innerX, 622, 7.5, muted)
    rect(innerX, 604, 150, 16, { border: borderLight, borderWidth: 0.8, fill: white })
    draw(mobileVal, innerX + 8, 608, 9, darkInk)

    // PAN Notice
    draw(`${bText(CHALLAN_STRINGS.panNotice, lang)}:`, innerX, 584, 7, muted)
    draw(panVal, innerX, 570, 8.5, darkInk)
    line(innerX, 564, splitX - 10, 564, borderSoft, 0.6)

    // Total Amount (In Words) - clean black/slate text with underline, NO green box!
    draw(`${bText(CHALLAN_STRINGS.totalAmountWords, lang)}:`, innerX, 538, 8, darkInk)
    draw(wordsVal, innerX, 518, 9.5, darkInk)
    line(innerX, 512, splitX - 10, 512, borderDark, 0.8)

    // --- Right Column: Denomination Table (matching Image 3) ---
    const tColX = [splitX, splitX + 62, splitX + 104, splitX + 172, slipX + slipW]

    // Table Header
    rect(splitX, midTop - 18, slipX + slipW - splitX, 18, { fill: bgHeader })
    line(splitX, midTop - 18, slipX + slipW, midTop - 18, borderLight, 1)
    line(tColX[1], midTop, tColX[1], midBottom, borderLight, 0.8)
    line(tColX[2], midTop, tColX[2], midBottom, borderLight, 0.8)
    line(tColX[3], midTop, tColX[3], midBottom, borderLight, 0.8)

    drawCenter('Denomin.', (tColX[0] + tColX[1]) / 2, midTop - 13, 7, darkInk)
    drawCenter('Pieces', (tColX[1] + tColX[2]) / 2, midTop - 13, 7, darkInk)
    drawRight('Rs.', tColX[3] - 6, midTop - 13, 7, darkInk)
    drawCenter('Ps.', (tColX[3] + tColX[4]) / 2, midTop - 13, 7, darkInk)

    let tableY = midTop - 18
    const rowH = 16

    for (const row of denoms.rows) {
      tableY -= rowH
      line(splitX, tableY, slipX + slipW, tableY, borderSoft, 0.6)
      draw(String(row.val), tColX[0] + 8, tableY + 4, 7.5, darkInk)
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

    // Total Rs. row at the bottom of the table (matching Image 3)
    tableY -= 20
    rect(splitX, tableY, slipX + slipW - splitX, 20, { fill: bgHeader })
    line(splitX, tableY + 20, slipX + slipW, tableY + 20, borderDark, 1.2)
    line(splitX, tableY, slipX + slipW, tableY, borderDark, 1.2)

    draw(`${bText(CHALLAN_STRINGS.totalRs, lang)}:`, tColX[0] + 4, tableY + 6, 7.5, darkInk)
    drawCenter(String(denoms.totalCount), (tColX[1] + tColX[2]) / 2, tableY + 6, 8, darkInk)
    drawRight(`₹ ${amountFormatted}`, tColX[3] - 4, tableY + 6, 8.5, darkInk)
    drawCenter('00', (tColX[3] + tColX[4]) / 2, tableY + 6, 7.5, darkInk)

    // 5. Bottom Footer Row (matching Image 3)
    line(slipX, midBottom, slipX + slipW, midBottom, borderDark, 1)

    const footW = [90, 90, 100, 100, 131]
    let curFootX = slipX

    // Cell 1: Queue No.
    rect(curFootX, slipBottom, footW[0], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter('Queue / Scroll No.', curFootX + footW[0] / 2, midBottom - 18, 6.5, muted)
    curFootX += footW[0]

    // Cell 2: Journal No.
    rect(curFootX, slipBottom, footW[1], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter('Journal / Trans No.', curFootX + footW[1] / 2, midBottom - 18, 6.5, muted)
    curFootX += footW[1]

    // Cell 3: Cashier Sign
    rect(curFootX, slipBottom, footW[2], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter(bText(CHALLAN_STRINGS.cashier, lang), curFootX + footW[2] / 2, midBottom - 18, 7, muted)
    drawCenter('Signature', curFootX + footW[2] / 2, slipBottom + 12, 6.5, lightGreyText)
    curFootX += footW[2]

    // Cell 4: Passing Officer Sign
    rect(curFootX, slipBottom, footW[3], midBottom - slipBottom, { border: borderLight, borderWidth: 0.6 })
    drawCenter(bText(CHALLAN_STRINGS.officer, lang), curFootX + footW[3] / 2, midBottom - 18, 7, muted)
    drawCenter('Signature', curFootX + footW[3] / 2, slipBottom + 12, 6.5, lightGreyText)
    curFootX += footW[3]

    // Cell 5: Deposited by (Sign Here)
    rect(curFootX, slipBottom, footW[4], midBottom - slipBottom, { border: borderDark, borderWidth: 1 })
    drawCenter(bText(CHALLAN_STRINGS.signHere, lang), curFootX + footW[4] / 2, midBottom - 26, 7.5, lightGreyText)
    line(curFootX + 12, slipBottom + 22, curFootX + footW[4] - 12, slipBottom + 22, borderDark, 0.8)
    drawCenter(bText(CHALLAN_STRINGS.depositedBy, lang), curFootX + footW[4] / 2, slipBottom + 10, 7, darkInk)

  } else {
    // =========================================================================
    // CASH WITHDRAWAL SLIP (Faithful to Indian Bank Sample - Image 2)
    // =========================================================================
    const slipTop = 792
    const slipBottom = 330
    const slipH = slipTop - slipBottom

    // Outer Challan Border & Background
    rect(slipX, slipBottom, slipW, slipH, {
      border: borderDark,
      borderWidth: 1.2,
      fill: white,
    })

    // 1. Header (y = 735 to 792)
    // Left: Bank Name & Title
    draw(bank, innerX, 772, 16, darkInk)
    draw(bText(CHALLAN_STRINGS.withdrawalTitle, lang), innerX, 756, 9, darkInk)
    draw(bText(CHALLAN_STRINGS.passbookNotice, lang), innerX, 744, 7, muted)

    // Right: Non-cheque disclaimer & Date
    draw(bText(CHALLAN_STRINGS.withdrawalNotice, lang), 310, 776, 6.5, muted)
    const dateLabel = `${bText(CHALLAN_STRINGS.date, lang)}:`
    draw(dateLabel, 356, 754, 8.5, darkInk)
    const dateStart = 426
    const boxW = 12
    const boxH = 15
    for (let i = 0; i < 8; i++) {
      let offset = i * (boxW + 2)
      if (i >= 2) offset += 3
      if (i >= 4) offset += 3
      const bx = dateStart + offset
      rect(bx, 747, boxW, boxH, { border: borderDark, borderWidth: 0.8, fill: white })
      drawCenter(dateDigits[i] || '', bx + boxW / 2, 751, 8.5, darkInk)
    }

    line(slipX, 736, slipX + slipW, 736, borderDark, 1)

    // 2. Pay to self / us row + Amount in figures box (matching Image 2)
    // Left: Pay to self/us the sum of ₹ [ words ]
    draw(`${bText(CHALLAN_STRINGS.payClause, lang)}:`, innerX, 716, 8, darkInk)
    draw(wordsVal, innerX, 694, 10, darkInk)
    line(innerX, 688, 385, 688, borderDark, 0.8)

    // Right: Clean black bordered amount in figures box (like Image 2 ₹ : 5000/-)
    rect(395, 685, 146, 38, { border: borderDark, borderWidth: 1.2, fill: white })
    draw('₹ :', 405, 698, 12, darkInk)
    draw(`${amountFormatted} /-`, 430, 698, 13, darkInk)

    line(slipX, 672, slipX + slipW, 672, borderDark, 1)

    // 3. Account Number & Signature of Account Holder (matching Image 2)
    // Left: to the debit of my/our Bank A/c No. + 14 boxes
    draw(`${bText(CHALLAN_STRINGS.debitOf, lang)}:`, innerX, 656, 7.5, muted)
    const accBoxW = 18
    const accBoxH = 18
    const accGap = 2
    for (let i = 0; i < 14; i++) {
      const bx = innerX + i * (accBoxW + accGap)
      rect(bx, 632, accBoxW, accBoxH, { border: borderDark, borderWidth: 0.8, fill: bgCell })
      const digit = accDigits[i]?.trim() || ''
      if (digit) drawCenter(digit, bx + accBoxW / 2, 637, 8.5, darkInk)
    }

    // Customer details below boxes
    draw(`${bText(CHALLAN_STRINGS.holder, lang)}:`, innerX, 614, 7.5, muted)
    draw(holderVal, innerX + 160, 614, 9, darkInk)

    draw(`${bText(CHALLAN_STRINGS.branch, lang)}:`, innerX, 598, 7.5, muted)
    draw(branchVal, innerX + 60, 598, 8.5, darkInk)
    draw(`${bText(CHALLAN_STRINGS.mobile, lang)}:`, 190, 598, 7.5, muted)
    draw(mobileVal, 255, 598, 8.5, darkInk)

    // Right: Signature of A/c Holder box with ( Sign Here )
    rect(350, 592, 191, 72, { border: borderDark, borderWidth: 1, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.signHere, lang), 445, 642, 8, lightGreyText)
    line(365, 622, 525, 622, borderDark, 0.8)
    drawCenter(bText(CHALLAN_STRINGS.signatureHolder, lang), 445, 608, 7.5, darkInk)

    line(slipX, 584, slipX + slipW, 584, borderDark, 1)

    // 4. For Office Use Section (matching Image 2)
    rect(slipX, 564, slipW, 20, { fill: bgHeader, border: borderDark, borderWidth: 1 })
    drawCenter(bText(CHALLAN_STRINGS.officeUse, lang), slipX + slipW / 2, 570, 8, darkInk)

    // Left lines for office use
    const offY = 564
    draw(`${bText(CHALLAN_STRINGS.transId, lang)}: ____________________________________`, innerX, offY - 24, 7.5, muted)
    draw(`${bText(CHALLAN_STRINGS.tokenNo, lang)}: ____________________________________`, innerX, offY - 48, 7.5, muted)
    draw('Pay to Sh./Smt./Ms.: _______________________________', innerX, offY - 72, 7.5, muted)
    draw('₹ : ____________________________________', innerX, offY - 96, 7.5, muted)

    // Right boxes for Cashier and Passing Officer sign
    rect(350, slipBottom + 64, 191, 56, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.cashier, lang), 445, slipBottom + 104, 7, muted)
    drawCenter('Signature of Cashier', 445, slipBottom + 74, 6.5, lightGreyText)

    rect(350, slipBottom + 6, 191, 54, { border: borderLight, borderWidth: 0.8, fill: white })
    drawCenter(bText(CHALLAN_STRINGS.officer, lang), 445, slipBottom + 44, 7, muted)
    drawCenter('Signature of Passing Officer', 445, slipBottom + 16, 6.5, lightGreyText)
  }

  return doc.save()
}
