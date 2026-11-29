export type Bank = { id: string; name: string; match: string[]; code?: string; short?: string }

export const DEFAULT_BANKS: Bank[] = [
  {
    id: 'sbi',
    name: 'State Bank of India (SBI)',
    short: 'State Bank',
    code: 'SBI',
    match: [
      'state bank of india',
      'state bank',
      'sbi',
      'எஸ்பிஐ',
      'ஸ்டேட் வங்கி',
      'ஸ்டேட் பாங்க்',
      'ஸ்டேட் பேங்க்',
      'பாரத ஸ்டேட் வங்கி',
      'பாரத ஸ்டேட் பேங்க்',
      'एसबीआई',
      'स्टेट बैंक',
      'स्टेट बँक',
      'ఎస్బీఐ',
      'స్టేట్ బ్యాంక్',
    ],
  },
  {
    id: 'hdfc',
    name: 'HDFC Bank',
    short: 'HDFC',
    code: 'HDFC',
    match: [
      'hdfc bank',
      'hdfc',
      'hdf',
      'எச்டிஎஃப்சி',
      'ஹச்டிஎப்சி',
      'एचडीएफसी बैंक',
      'एचडीएफसी',
      'హెచ్‌డిఎఫ్‌సి',
    ],
  },
  {
    id: 'indian',
    name: 'Indian Bank',
    short: 'Indian Bank',
    code: 'IB',
    match: [
      'indian bank',
      'indian',
      'இந்தியன் வங்கி',
      'இந்தியன் பாங்க்',
      'इंडियन बैंक',
      'इंडियन बँक',
      'ఇండియన్ బ్యాంక్',
    ],
  },
  {
    id: 'icici',
    name: 'ICICI Bank',
    short: 'ICICI',
    code: 'ICICI',
    match: [
      'icici bank',
      'icici',
      'ஐசிஐசி',
      'ஐசிஐசிஐ வங்கி',
      'ஐசிஐசிஐ',
      'आईसीआईसीआई बैंक',
      'आईसीआईसीआई',
      'आईसीआईसी',
      'ఐసిఐసిఐ',
    ],
  },
  {
    id: 'pnb',
    name: 'Punjab National Bank (PNB)',
    short: 'PNB',
    code: 'PNB',
    match: [
      'punjab national bank',
      'punjab national',
      'punjab bank',
      'pnb',
      'பஞ்சாப் நேஷனல் வங்கி',
      'பஞ்சாப் வங்கி',
      'पंजाब नेशनल बैंक',
      'पंजाब नॅशनल बँक',
      'पंजाब बैंक',
      'పిఎన్‌బి',
    ],
  },
  {
    id: 'bob',
    name: 'Bank of Baroda (BoB)',
    short: 'Baroda',
    code: 'BOB',
    match: [
      'bank of baroda',
      'baroda bank',
      'baroda',
      'bob',
      'பேங்க் ஆஃப் பரோடா',
      'பரோடா வங்கி',
      'பரோடா',
      'बैंक ऑफ बड़ौदा',
      'बँक ऑफ बडोदा',
      'बड़ौदा बैंक',
      'బరోడా బ్యాంక్',
      'బరోడా',
    ],
  },
  {
    id: 'axis',
    name: 'Axis Bank',
    short: 'Axis',
    code: 'AXIS',
    match: [
      'axis bank',
      'axis',
      'ஆக்சிஸ் வங்கி',
      'ஆக்சிஸ்',
      'एक्सिस बैंक',
      'अ‍ॅक्सिस बँक',
      'యాక్సిస్ బ్యాంక్',
      'యాక్సిస్',
    ],
  },
  {
    id: 'canara',
    name: 'Canara Bank',
    short: 'Canara',
    code: 'CB',
    match: [
      'canara bank',
      'canara',
      'கனரா வங்கி',
      'கனரா',
      'केनरा बैंक',
      'कॅनरा बँक',
      'కెనరా బ్యాంక్',
      'కెనరా',
    ],
  },
  {
    id: 'union',
    name: 'Union Bank of India',
    short: 'Union Bank',
    code: 'UBI',
    match: [
      'union bank of india',
      'union bank',
      'union',
      'யூனியன் வங்கி',
      'யூனியன் பாங்க்',
      'यूनियन बैंक ऑफ इंडिया',
      'यूनियन बैंक',
      'युनियन बँक',
      'యూనియన్ బ్యాంక్',
    ],
  },
  {
    id: 'kotak',
    name: 'Kotak Mahindra Bank',
    short: 'Kotak',
    code: 'KOTAK',
    match: [
      'kotak mahindra bank',
      'kotak mahindra',
      'kotak bank',
      'kotak',
      'கோடக் மஹிந்திரா வங்கி',
      'கோடக் வங்கி',
      'கோடக்',
      'कोटक महिंद्रा बैंक',
      'कोटक बैंक',
      'कोटक महिंद्रा बँक',
      'కోటక్ మహీంద్రా బ్యాంక్',
      'కోటక్',
    ],
  },
  {
    id: 'indusind',
    name: 'IndusInd Bank',
    short: 'IndusInd',
    code: 'INDUS',
    match: [
      'indusind bank',
      'indusind',
      'indus ind',
      'இண்டஸ்இண்ட் வங்கி',
      'இண்டஸ்இண்ட்',
      'इंडसइंड बैंक',
      'इंडसइंड बँक',
      'इंडसइंड',
      'ఇండస్‌ఇండ్ బ్యాంక్',
      'ఇండస్‌ఇండ్',
    ],
  },
]

export function bankName(banks: Bank[], id: string) {
  return banks.find((b) => b.id === id)?.name ?? id
}

export function bankCode(bank: Bank) {
  if (bank.code) return bank.code
  const parts = bank.name.split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return bank.name.slice(0, 2).toUpperCase()
}

export function bankShortName(bank: Bank) {
  if (bank.short) return bank.short
  return bank.name.replace(/\s+Bank.*$/i, '').trim() || bank.name
}

export function matchBankFromSpeech(text: string, banks: Bank[]): Bank | null {
  const clean = text
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, '')
    .trim()
  if (!clean || clean.length < 2) return null

  // Generic words that should not trigger a match alone
  const genericWords = new Set(['bank', 'வங்கி', 'பாங்க்', 'பேங்க்', 'बँक', 'बैंक', 'బ్యాంక్', 'the', 'of', 'and'])
  if (genericWords.has(clean)) return null

  // 1. Direct code or id match
  const codeMatch = banks.find((b) => b.code?.toLowerCase() === clean || b.id.toLowerCase() === clean)
  if (codeMatch) return codeMatch

  // 2. Specific alias match from bank.match
  for (const b of banks) {
    for (const m of b.match) {
      const mLow = m.toLowerCase()
      if (clean === mLow || clean.includes(mLow) || (mLow.length > 3 && mLow.includes(clean))) {
        return b
      }
    }
  }

  // 3. Significant word overlap (excluding generic word "bank")
  const spokenTokens = clean.split(/\s+/).filter((w) => !genericWords.has(w) && w.length >= 3)
  if (spokenTokens.length > 0) {
    for (const b of banks) {
      const bankTokens = b.name.toLowerCase().split(/\s+/).filter((w) => !genericWords.has(w))
      for (const st of spokenTokens) {
        if (bankTokens.some((bt) => bt.includes(st) || st.includes(bt))) {
          return b
        }
      }
    }
  }

  return null
}
