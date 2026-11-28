import type { Bank } from '../banking/banks'

export type TxType = 'cash_withdrawal' | 'cash_deposit'

export type Parsed = {
  bankId?: string
  transactionType?: TxType
  amount?: number
  amountConfident: boolean
  spokenLanguage: string
  accountHolderName?: string
  accountNumber?: string
  branch?: string
  passbookNumber?: string
  pan?: string
  secret: boolean
  skip: boolean
  yes: boolean
  no: boolean
  allBanks: boolean
  generate: boolean
  date?: string
}

const WITHDRAW = /withdraw|withraw|cash\s*out|edukka|edukanum|edukkanum|எடுக்க|எடுத்து|விதவா|வித்ரா|விதரா|வித்ட்ரா|निकाल|निकासी|काढ|తీయాలి|తీసుకోవాలి|తీయండి/i
const DEPOSIT = /deposit|pay\s*in|போடணும்|போடு|जमा|भरायच|డిపాజిట్|జమ/i
const SECRET = /\b(pin|otp|cvv|password|passwd|பாஸ்வேர்டு|கடவுச்சொல்)\b|पासवर्ड|ओटीपी|पिन\b/i
const SKIP = /skip|later|don'?t have|do not have|not with me|fill (it |that )?later|தெரியல|தெரியாது|இப்போ இல்ல|இப்போ இல்லை|पता नहीं|अभी नहीं|माहिती नाही|नाही आहे|తెలియదు|ఇప్పుడు లేదు|లేదు/i
const YES = /^(yes|yeah|yep|ok|okay|sure|continue|correct|right|confirm|confirmed|haan|ha|சரி|ஆமா|ஆம்|ஆமாம்|हाँ|हां|हो|ठीक|होय|అవును|సరే)(?:\b[,.! ]+(?:confirm|confirmed|correct|right|sure|please))*[.!?\s]*$/i
const NO = /^(no|nope|wrong|incorrect|இல்லை|இல்ல|வேண்டாம்|नहीं|नाही|కాదు)[.!?\s]*$/i
const ALL = /all banks|all of them|all selected|எல்லா வங்கி|அனைத்து|सभी बैंक|सारे बैंक|सर्व बँक|అన్నీ/i
const GENERATE = /^(generate|make the form|create the form|pdf)$|generate the form|படிவத்தை உருவாக்கு|फॉर्म बनाओ|फॉर्म तयार|ఫారం తయారు/i

const WORD_AMOUNTS: [RegExp, number][] = [
  [/ஐநூறு|five hundred|पांच सौ|पाचशे|ఐదు వందలు/i, 500],
  [/இரண்டாயிரம்|two thousand|दो हजार|दोन हजार|రెండు వేలు/i, 2000],
  [/ஒரு ஆயிரம்|one thousand|एक हजार|एक हजार|ఒక వేయి/i, 1000],
]

function escapeReg(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasProseLatin(text: string) {
  const words = text.match(/[A-Za-z]{4,}/g) ?? []
  return words.some((word) => !/^(sbi|hdfc|icici|axis|bank|from|with|rs|inr)$/i.test(word))
}

export function detectSpoken(text: string) {
  const ta = /[\u0B80-\u0BFF]/.test(text)
  const te = /[\u0C00-\u0C7F]/.test(text)
  const dv = /[\u0900-\u097F]/.test(text)
  const prose = hasProseLatin(text)
  if (ta && prose) return 'Tanglish'
  if (ta) return 'Tamil'
  if (te && prose) return 'Mixed'
  if (te) return 'Telugu'
  if (dv && prose) return 'Hinglish'
  if (dv) return /ळ|आहे|मला|काढाय|तुमचा|येथे|नाही/.test(text) ? 'Marathi' : 'Hindi'
  const low = text.toLowerCase()
  if (/enak|vandh|pannanum|eduk|venum|irundhu/.test(low)) return 'Tanglish'
  if (/\b(nahi|chahiye|nikal|rupaye)\b/.test(low)) return 'Hinglish'
  return 'English'
}

function findBank(text: string, banks: Bank[]) {
  const aliases = banks
    .flatMap((bank) => bank.match.map((name) => ({ id: bank.id, name })))
    .sort((a, b) => b.name.length - a.name.length)
  for (const alias of aliases) {
    if (/[^\u0000-\u007f]/.test(alias.name)) {
      if (text.includes(alias.name)) return alias.id
    } else if (new RegExp(`\\b${escapeReg(alias.name)}\\b`, 'i').test(text)) return alias.id
  }
}

function money(text: string) {
  const match =
    text.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) ||
    text.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:₹|rs\b|rupees?|rupay|ரூபாய்|ரூபா|ரூபீஸ்|ரூபீ|रुपये|रुपए|రూపాయలు|రూపాయి)/i) ||
    text.match(/(?:amount|தொகை|राशि|रक्कम|మొత్తం)\D{0,12}([\d,]{1,12})/i)
  if (!match) return
  const amount = Number(match[1].replace(/,/g, ''))
  if (!amount || amount >= 1_000_000_000) return
  return amount
}

export function extractLocal(text: string, banks: Bank[], expecting?: string): Parsed {
  const secret = SECRET.test(text)
  const cleaned = text.replace(/\b(pin|otp|cvv|password|passwd)\b\D{0,16}\d{3,8}/gi, ' ')
  const withdraw = WITHDRAW.test(cleaned)
  const deposit = DEPOSIT.test(cleaned)
  let amount = money(cleaned)
  let amountConfident = amount != null
  if (amount == null) {
    const word = WORD_AMOUNTS.find(([re]) => re.test(cleaned))
    if (word) {
      amount = word[1]
      amountConfident = false
    }
  }
  const bare = cleaned.trim().match(/^([\d,]{1,9})$/)
  if (amount == null && bare && (expecting === 'amount' || expecting === 'confirmAmount')) {
    amount = Number(bare[1].replace(/,/g, ''))
    amountConfident = true
  }

  const accountMatch = cleaned.match(
    /(?:account(?:\s*number)?|a\/c|acc(?:ount)?|खाता(?:\s*नंबर)?|खाते(?:\s*क्रमांक)?|ఖాతా(?:\s*నంబర్)?|அக்கவுண்ட்)\D{0,16}(\d{6,18})/i,
  )
  let accountNumber = accountMatch?.[1]
  if (!accountNumber && (expecting === 'account' || expecting === 'confirmAccount') && /^\d{6,18}$/.test(cleaned.trim())) {
    accountNumber = cleaned.trim()
  }

  const pan = cleaned.toUpperCase().match(/\b([A-Z]{5}\d{4}[A-Z])\b/)?.[1]
  const name = cleaned.match(/(?:my name is|name is|i am|என் பெயர்|मेरा नाम|माझं नाव|నా పేరు)\s+([A-Za-z][A-Za-z .]{1,40})/i)?.[1]?.trim()
  const branch = cleaned.match(/(?:branch(?:\s*name)?(?:\s*is)?|கிளை|शाखा|శాఖ)\s+([A-Za-z][A-Za-z .]{1,40})/i)?.[1]?.trim()
  let passbookNumber = cleaned.match(/(?:passbook(?:\s*number)?|பாஸ்புக்)\D{0,12}(\d{4,18})/i)?.[1]
  if (!passbookNumber && expecting === 'passbook' && /^\d{4,18}$/.test(cleaned.trim())) passbookNumber = cleaned.trim()

  const polaritySkip = SKIP.test(cleaned)
  const yes = !polaritySkip && YES.test(cleaned.trim())
  const no = NO.test(cleaned.trim())

  return {
    bankId: findBank(cleaned, banks),
    transactionType: withdraw === deposit ? undefined : withdraw ? 'cash_withdrawal' : deposit ? 'cash_deposit' : undefined,
    amount,
    amountConfident,
    spokenLanguage: detectSpoken(text),
    accountHolderName: name,
    accountNumber,
    branch,
    passbookNumber,
    pan,
    secret,
    skip: polaritySkip,
    yes,
    no,
    allBanks: ALL.test(cleaned),
    generate: GENERATE.test(cleaned.trim()),
    date: cleaned.match(/\b(20\d{2}-\d{2}-\d{2})\b/)?.[1],
  }
}
