const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function enUnder100(n: number): string {
  if (n < 20) return EN_ONES[n]
  const ten = Math.floor(n / 10)
  const one = n % 10
  return one ? `${EN_TENS[ten]}-${EN_ONES[one]}` : EN_TENS[ten]
}

function enWords(n: number): string {
  if (n < 100) return enUnder100(n)
  if (n < 1000) return `${EN_ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${enUnder100(n % 100)}` : ''}`
  if (n < 100000) return `${enWords(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${enWords(n % 1000)}` : ''}`
  if (n < 10000000) return `${enWords(Math.floor(n / 100000))} lakh${n % 100000 ? ` ${enWords(n % 100000)}` : ''}`
  return `${enWords(Math.floor(n / 10000000))} crore${n % 10000000 ? ` ${enWords(n % 10000000)}` : ''}`
}

// ponytail: exact phrases for common amounts. Other numbers fall back to English words plus the local "rupees" suffix. Swap for CLDR spellout if a branch rejects a form.
function ta(n: number) {
  if (n === 500) return 'ஐநூறு'
  if (n === 2000) return 'இரண்டாயிரம்'
  if (n === 1000) return 'ஆயிரம்'
  return enWords(n)
}

function hi(n: number) {
  if (n === 500) return 'पाँच सौ'
  if (n === 2000) return 'दो हज़ार'
  if (n === 1000) return 'एक हज़ार'
  const ones = ['', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ']
  if (n < 1000 && n % 100 === 0) return `${ones[n / 100]} सौ`.trim()
  if (n < 100000 && n % 1000 === 0) return `${ones[n / 1000]} हज़ार`.trim()
  return enWords(n)
}

function mr(n: number) {
  if (n === 500) return 'पाचशे'
  if (n === 2000) return 'दोन हजार'
  if (n === 1000) return 'एक हजार'
  return hi(n).replace('पाँच', 'पाच').replace('हज़ार', 'हजार')
}

function te(n: number) {
  if (n === 500) return 'ఐదు వందలు'
  if (n === 2000) return 'రెండు వేలు'
  if (n === 1000) return 'వెయ్యి'
  return enWords(n)
}

const SUFFIX: Record<string, string> = {
  en: 'rupees only',
  ta: 'ரூபாய் மட்டும்',
  hi: 'रुपये मात्र',
  mr: 'रुपये फक्त',
  te: 'రూపాయలు మాత్రమే',
}

export function amountWords(amount: number, lang: string) {
  const rounded = Math.round(amount)
  const body =
    lang === 'ta' ? ta(rounded) : lang === 'hi' ? hi(rounded) : lang === 'mr' ? mr(rounded) : lang === 'te' ? te(rounded) : enWords(rounded)
  const phrase = body.charAt(0).toUpperCase() + body.slice(1)
  return `${phrase} ${SUFFIX[lang] ?? SUFFIX.en}`
}
