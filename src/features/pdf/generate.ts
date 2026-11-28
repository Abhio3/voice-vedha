import 'regenerator-runtime/runtime'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb } from 'pdf-lib'

export type FontFiles = {
  latin: ArrayBuffer
  tamil: ArrayBuffer
  deva: ArrayBuffer
  telugu: ArrayBuffer
}

export type PdfRow = { label: string; value: string; placeholder: boolean }

export type PdfInput = {
  title: string
  disclaimer: string
  bankLabel: string
  bank: string
  serviceLabel: string
  service: string
  dateLabel: string
  date: string
  amountLabel: string
  amount: string
  wordsLabel: string
  words: string
  rows: PdfRow[]
  signature: string
  signHere: string
  generated: string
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

export async function buildPdf(input: PdfInput, files: FontFiles) {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const fonts = {
    latin: await doc.embedFont(files.latin, { subset: true }),
    tamil: await doc.embedFont(files.tamil, { subset: true }),
    deva: await doc.embedFont(files.deva, { subset: true }),
    telugu: await doc.embedFont(files.telugu, { subset: true }),
  }
  const page = doc.addPage([595.28, 841.89])
  const ink = rgb(0.1, 0.1, 0.1)
  const muted = rgb(0.36, 0.4, 0.44)
  const royal = rgb(0.106, 0.227, 0.549)
  let y = 790

  const widthOf = (text: string, size: number) =>
    chunks(text).reduce((sum, part) => sum + fonts[part.script].widthOfTextAtSize(part.text, size), 0)

  const draw = (text: string, x: number, size: number, color: ReturnType<typeof rgb>, at = y) => {
    let cursor = x
    for (const part of chunks(text)) {
      page.drawText(part.text, { x: cursor, y: at, size, font: fonts[part.script], color })
      cursor += fonts[part.script].widthOfTextAtSize(part.text, size)
    }
  }

  const wrap = (text: string, size: number, max: number) => {
    const lines: string[] = []
    let line = ''
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (widthOf(next, size) > max && line) {
        lines.push(line)
        line = word
      } else line = next
    }
    if (line) lines.push(line)
    return lines.length ? lines : ['']
  }

  draw(input.title, 48, 22, royal)
  y -= 28
  for (const line of wrap(input.disclaimer, 11, 500)) {
    draw(line, 48, 11, muted)
    y -= 16
  }
  y -= 10
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: rgb(0.89, 0.91, 0.94) })
  y -= 32

  const pair = (label: string, value: string, placeholder = false) => {
    draw(label, 48, 12, muted)
    y -= 20
    for (const line of wrap(value, 16, 500)) {
      draw(line, 48, 16, placeholder ? royal : ink)
      y -= 22
    }
    y -= 10
  }

  pair(input.bankLabel, input.bank)
  pair(input.serviceLabel, input.service)
  pair(input.dateLabel, input.date)
  for (const row of input.rows) pair(row.label, row.value, row.placeholder)
  pair(input.amountLabel, input.amount)
  pair(input.wordsLabel, input.words)

  y -= 16
  draw(input.signature, 48, 12, muted)
  y -= 36
  page.drawLine({ start: { x: 48, y }, end: { x: 280, y }, thickness: 1, color: ink })
  y -= 18
  draw(input.signHere, 48, 11, muted)
  draw(input.generated, 48, 10, muted, 42)
  return doc.save()
}
