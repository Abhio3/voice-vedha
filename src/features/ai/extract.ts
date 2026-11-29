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
  mobile?: string
  pan?: string
  secret: boolean
  skip: boolean
  yes: boolean
  no: boolean
  change: boolean
  editField?: 'amount' | 'account' | 'name' | 'branch' | 'mobile' | 'pan'
  allBanks: boolean
  generate: boolean
  date?: string
}

const WITHDRAW = /withdraw|withraw|cash\s*out|edukka|edukanum|edukkanum|vaanga|panam\s*edukka|kasu\s*edukka|பணம்\s*எடுக்க|பணம்\s*எடுத்தல்|பணம்\s*எடுப்பு|எடுப்பு|காசு\s*எடுக்க|எடுக்க|எடுத்தல்|எடுத்து|விதவா|வித்ரா|விதரா|வித்ட்ரா|வித்டிரா|செலவு|निकाल|निकासी|पैसे\s*निकाल|काढ|काढणे|पैसे\s*काढ|काढायचे|తీయాలి|తీసుకోవాలి|తీయండి|డబ్బులు\s*తీయ|విత్‌డ్రా/i
const DEPOSIT = /deposit|deposite|pay\s*in|credit|katta|podanum|பணம்\s*செலுத்த|பணம்\s*செலுத்துதல்|பணம்\s*போட|போடணும்|போடு|போட்டு|கட்ட|கட்டணும்|செலுத்த|செலுத்துதல்|டெபாசிட்|டெபாஸிட்|जमा|पैसे\s*जमा|भर|भरणे|भरायच|पैसे\s*भरायचे|भरणा|డిపాజిట్|జమ|డబ్బులు\s*జమ/i
const SECRET = /\b(pin|otp|cvv|password|passwd|பாஸ்வேர்டு|கடவுச்சொல்)\b|पासवर्ड|ओटीपी|पिन\b/i
const SKIP = /skip|later|don'?t have|do not have|not with me|fill (it |that )?later|தெரியல|தெரியாது|இப்போ இல்ல|இப்போ இல்லை|அப்புறம்|பிறகு|पता नहीं|अभी नहीं|बाद में|माहिती नाही|नाही आहे|नंतर|తెలియదు|ఇప్పుడు లేదు|తర్వాత|లేదు/i
const YES =
  /\b(yes|yeah|yep|ok|okay|sure|continue|correct|right|confirm|confirmed|haan|ha|haanjii?|sahi|barabar|proceed|ready|done|no\s*change|all\s*good)\b|ஆமா|ஆம்|ஆமாம்|சரி|சரிதான்|சரியானது|சரியாக|நிச்சயம்|கரெக்ட்|அதுதான்|எஸ்|हाँ|हां|सही\s*है|बिल्कुल|ठीक\s*है|होय|बरोबर\s*आहे|बरोबर|అవును|సరిగ్గా\s*ఉంది|సరే|కరెక్ట్/i
const NO =
  /\b(no|nope|wrong|incorrect|not\s*correct|not\s*right)\b|இல்லை|இல்ல|இல்லீங்க|வேண்டாம்|தவறு|தவறானது|ராங்|நோ|नहीं|गलत|गलत\s*है|नाही|चूक|चुकीचे|కాదు|తప్పు/i
const ALL = /all banks|all of them|all selected|எல்லா வங்கி|அனைத்து|அனைத்து வங்கி|सभी बैंक|सारे बैंक|सर्व बँक|అన్నీ/i
const GENERATE = /\b(generate|generat|genrate|generated|create|make)\b.*?\b(form|slip|pdf|padivam|parchi)?\b|\b(form|slip|pdf)\b.*?\b(ready|generate|generated|banao|tayyar)?\b|no\s*change|all\s*good|ready\s*to\s*generate|படிவத்தை\s*உருவாக்கு|படிவம்\s*செய்|உருவாக்கு|உருவாக்குங்கள்|முடிந்தது|தயார்|फ़ॉर्म\s*बनाओ|फॉर्म\s*बनाओ|पर्ची\s*बनाओ|तैयार\s*करें|अर्ज\s*तयार|तयार\s*करा|ఫారమ్\s*తయారు|తయారు\s*చేయండి|ఫారం\s*చేయి/i
const CHANGE = /\b(change|edit|update|modify|alter|different|correct|fix)\b|மாற்று|மாத்து|திருத்து|சரி\s*செய்|बदल|बदलो|सुधार|सुधारो|बदला|दुरुस्त|మార్చు|సవరించు/i

const WORD_AMOUNTS: [RegExp, number][] = [
  [/ஐநூறு|five hundred|5 hundred|पांच सौ|पाचशे|ఐదు వందలు/i, 500],
  [/ஒரு ஆயிரம்|ஆயிரம்|one thousand|1 thousand|एक हजार|हजार|ఒక వేయి|వేయి/i, 1000],
  [/இரண்டாயிரம்|ரெண்டாயிரம்|two thousand|2 thousand|दो हजार|दोन हजार|రెండు వేలు/i, 2000],
  [/ஐயாயிரம்|அஞ்சாயிரம்|five thousand|5 thousand|पांच हजार|पाच हजार|ఐదు వేలు/i, 5000],
  [/பத்தாயிரம்|ten thousand|10 thousand|दस हजार|दहा हजार|పది వేలు/i, 10000],
  [/இருபதாயிரம்|twenty thousand|20 thousand|बीस हजार|वीस हजार|ఇరవై వేలు/i, 20000],
  [/ஐம்பதாயிரம்|fifty thousand|50 thousand|पचास हजार|पन्नास हजार|యాభై వేలు/i, 50000],
  [/ஒரு லட்சம்|லட்சம்|one lakh|1 lakh|एक लाख|ఒక లక్ష|లక్ష/i, 100000],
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
    text.match(/(?:amount|தொகை|பணம்|காசு|राशि|रक्कम|మొత్తం)\D{0,12}([\d,]{1,12})/i)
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
    /(?:account\s*(?:no\.?|number)|a\/c(?:\s*no\.?)?|acc(?:ount)?\s*no\.?|खाता\s*(?:संख्या|नंबर)|खाते\s*क्रमांक|ఖాతా\s*నంబర్|அக்கவுண்ட்\s*எண்|கணக்கு\s*எண்)(?:\s+is)?\D{0,6}(\d{3,18})/i,
  )
  let accountNumber = accountMatch?.[1]
  if (!accountNumber && (expecting === 'account' || expecting === 'confirmAccount')) {
    const digitsOnly = cleaned.match(/\b(\d{1,18})\b/)?.[1]
    if (digitsOnly) accountNumber = digitsOnly
  }

  const pan = cleaned.toUpperCase().match(/\b([A-Z]{5}\d{4}[A-Z])\b/)?.[1]
  const name = cleaned.match(/(?:my name is|name is|i am|என் பெயர்|मेरा नाम|माझं नाव|నా పేరు)\s+([A-Za-z][A-Za-z .]{1,40})/i)?.[1]?.trim()
  const branch = cleaned.match(/(?:branch(?:\s*name)?(?:\s*is)?|கிளை|शाखा|శాఖ)\s+([A-Za-z][A-Za-z .]{1,40})/i)?.[1]?.trim()
  const compactDigits = cleaned.replace(/[\s-]/g, '')
  let mobile = cleaned.match(/(?:mobile|phone|contact|அலைபேசி|செல்|மொபைல்|फोन|मोबाईल|ఫోన్)\D{0,12}(\d{7,15})/i)?.[1]
  if (!mobile) mobile = compactDigits.match(/(?:mobile|phone|contact|அலைபேசி|செல்|மொபைல்|फोन|मोबाईल|ఫోన్)\D{0,12}(\d{7,15})/i)?.[1]
  if (!mobile && (expecting === 'mobile' || expecting === 'confirmMobile')) {
    const digits = compactDigits.match(/\b(\d{7,15})\b/)?.[1]
    if (digits) mobile = digits
    else if (/^\d{7,15}$/.test(compactDigits)) mobile = compactDigits
  }

  const polaritySkip = SKIP.test(cleaned)
  const no = !polaritySkip && NO.test(cleaned)
  const yes = !polaritySkip && !no && YES.test(cleaned)
  const change = CHANGE.test(cleaned)

  let editField: Parsed['editField']
  if (/(?:amount|தொகை|பணம்|காசு|राशि|रक्कम|रुपये|మొత్తం|డబ్బు)/i.test(cleaned)) editField = 'amount'
  else if (/(?:account|a\/c|acc|கணக்கு|கணக்கு\s*எண்|खाता|खाते|ఖాతా)/i.test(cleaned)) editField = 'account'
  else if (/(?:name|பெயர்|नाम|नाव|పేరు)/i.test(cleaned)) editField = 'name'
  else if (/(?:branch|கிளை|शाखा|బ్రాంచ్)/i.test(cleaned)) editField = 'branch'
  else if (/(?:mobile|phone|contact|அலைபேசி|மொபைல்|मोबाइल|मोबाईल|ఫోన్)/i.test(cleaned)) editField = 'mobile'
  else if (/(?:pan|பான்|पैन)/i.test(cleaned)) editField = 'pan'

  return {
    bankId: findBank(cleaned, banks),
    transactionType: withdraw === deposit ? undefined : withdraw ? 'cash_withdrawal' : deposit ? 'cash_deposit' : undefined,
    amount,
    amountConfident,
    spokenLanguage: detectSpoken(text),
    accountHolderName: name,
    accountNumber,
    branch,
    mobile,
    pan,
    secret,
    skip: polaritySkip,
    yes,
    no,
    change,
    editField,
    allBanks: ALL.test(cleaned),
    generate: GENERATE.test(cleaned.trim()),
    date: cleaned.match(/\b(20\d{2}-\d{2}-\d{2})\b/)?.[1],
  }
}
