export type Bank = { id: string; name: string; match: string[] }

export const DEFAULT_BANKS: Bank[] = [
  { id: 'sbi', name: 'State Bank of India (SBI)', match: ['state bank of india', 'state bank', 'sbi', 'எஸ்பிஐ', 'एसबीआई', 'ఎస్బీఐ'] },
  { id: 'hdfc', name: 'HDFC Bank', match: ['hdfc bank', 'hdfc', 'hdf', 'எச்டிஎஃப்சி', 'एचडीएफसी'] },
  { id: 'icici', name: 'ICICI Bank', match: ['icici bank', 'icici', 'ஐசிஐசிஐ', 'आईसीआईसीआई'] },
  { id: 'indian', name: 'Indian Bank', match: ['indian bank', 'இந்தியன் வங்கி'] },
  { id: 'canara', name: 'Canara Bank', match: ['canara bank', 'canara', 'கனரா'] },
  { id: 'axis', name: 'Axis Bank', match: ['axis bank', 'axis', 'ஆக்சிஸ்'] },
  { id: 'bob', name: 'Bank of Baroda', match: ['bank of baroda', 'baroda', 'bob'] },
  { id: 'pnb', name: 'Punjab National Bank', match: ['punjab national bank', 'pnb'] },
  { id: 'union', name: 'Union Bank of India', match: ['union bank of india', 'union bank'] },
]

export function bankName(banks: Bank[], id: string) {
  return banks.find((b) => b.id === id)?.name ?? id
}
