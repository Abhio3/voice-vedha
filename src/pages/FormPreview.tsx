import { Download, Edit3, FileText, Printer, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { AppHeader, Screen } from '../components/Ui'
import { useSession } from '../context/Session'
import { bankName } from '../features/banking/banks'
import { canGenerate, formBankIds, syncQuestion, type Draft, type Field } from '../features/conversation/engine'
import { toHistory, upsertHistory } from '../features/history/store'
import { amountWords } from '../features/pdf/amountWords'
import { buildPdf, loadFonts, type PdfInput, type PdfRow } from '../features/pdf/generate'
import { stopSpeaking } from '../services/speech'

const LOCALE: Record<string, string> = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN', mr: 'mr-IN', te: 'te-IN' }

const CHALLAN_STRINGS = {
  depositTitle: {
    en: 'CASH DEPOSIT (PAY-IN SLIP)',
    ta: 'பணம் செலுத்தும் படிவம்',
    hi: 'रोकड़ जमा पर्ची',
    mr: 'रोख भरणा पावती',
    te: 'నగదు డిపాజిట్ స్లిప్',
  },
  withdrawalTitle: {
    en: 'SAVINGS BANK WITHDRAWAL FORM',
    ta: 'சேமிப்பு வங்கி பணம் எடுக்கும் படிவம்',
    hi: 'बचत बैंक आहरण फॉर्म',
    mr: 'बचत बँक पैसे काढण्याचा अर्ज',
    te: 'పొదుపు బ్యాంకు నగదు విత్‌డ్రా ఫారమ్',
  },
  branch: {
    en: 'Branch',
    ta: 'கிளை',
    hi: 'शाखा',
    mr: 'शाखा',
    te: 'శాఖ',
  },
  date: {
    en: 'Date',
    ta: 'தேதி',
    hi: 'दिनांक',
    mr: 'दिनांक',
    te: 'తేదీ',
  },
  accountNo: {
    en: 'Credit Account Number',
    ta: 'வரவு கணக்கு எண்',
    hi: 'जमा खाता संख्या',
    mr: 'खाते क्रमांक',
    te: 'ఖాతా సంఖ్య',
  },
  sbAccNo: {
    en: 'Savings Bank Account No.',
    ta: 'சேமிப்பு கணக்கு எண்',
    hi: 'बचत खाता संख्या',
    mr: 'बचत खाते क्रमांक',
    te: 'పొదుపు ఖాతా సంఖ్య',
  },
  holder: {
    en: 'Name of Account Holder / Credit of',
    ta: 'கணக்கு வைத்திருப்பவர் பெயர்',
    hi: 'खाताधारक का नाम',
    mr: 'खातेदाराचे नाव',
    te: 'ఖాతాదారు పేరు',
  },
  mobile: {
    en: 'Mobile No.',
    ta: 'அலைபேசி எண்',
    hi: 'मोबाइल नंबर',
    mr: 'मोबाईल नंबर',
    te: 'మొబైల్ నంబర్',
  },
  pan: {
    en: 'PAN / GIR No. (Mandatory for ₹50,000 & above)',
    ta: 'பான் எண் (₹50,000 மற்றும் அதற்கு மேல் கட்டாயம்)',
    hi: 'पैन नंबर (₹50,000 या अधिक के लिए अनिवार्य)',
    mr: 'पॅन क्रमांक (₹50,000 आणि त्याहून अधिकसाठी अनिवार्य)',
    te: 'పాన్ నంబర్ (₹50,000 మరియు అంతకంటే ఎక్కువ తప్పనిసరి)',
  },
  amountFigures: {
    en: 'Total Amount',
    ta: 'மொத்த தொகை',
    hi: 'कुल राशि',
    mr: 'एकूण रक्कम',
    te: 'మొత్తం',
  },
  amountWords: {
    en: 'Rupees (in words)',
    ta: 'ரூபாய் (சொற்களில்)',
    hi: 'रुपये (शब्दों में)',
    mr: 'रुपये (अक्षरी)',
    te: 'రూపాయలు (అక్షరాల్లో)',
  },
  withdrawalNotice: {
    en: 'This form is not a Cheque. Payment will be refused if pass book is not produced with it.',
    ta: 'இந்த படிவம் காசோலை அல்ல. பாஸ்புக் சமர்ப்பிக்கப்படாவிட்டால் பணம் வழங்கப்படாது.',
    hi: 'यह फॉर्म चेक नहीं है। यदि इसके साथ पासबुक प्रस्तुत नहीं की गई तो भुगतान अस्वीकार कर दिया जाएगा।',
    mr: 'हा फॉर्म चेक नाही. यासोबत पासबुक सादर न केल्यास पैसे दिले जाणार नाहीत.',
    te: 'ఈ ఫారమ్ చెక్ కాదు. దీనితో పాటు పాస్‌బుక్ చూపించకపోతే నగదు చెల్లించబడదు.',
  },
  payClause: {
    en: 'Please pay self / ourselves the sum of Rupees',
    ta: 'எனக்கு / எங்களுக்கு ரூபாய் வழங்கவும்:',
    hi: 'कृपया मुझे / हमें यह राशि प्रदान करें:',
    mr: 'कृपया मला / आम्हाला ही रक्कम द्या:',
    te: 'దయచేసి నాకు / మాకు ఈ మొత్తాన్ని చెల్లించండి:',
  },
  signatureDepositor: {
    en: 'Signature of Depositor',
    ta: 'செலுத்துபவர் கையொப்பம்',
    hi: 'जमाकर्ता के हस्ताक्षर',
    mr: 'भरणाऱ्याची सही',
    te: 'డిపాజిటర్ సంతకం',
  },
  signatureHolder: {
    en: 'Signature of Account Holder(s)',
    ta: 'கணக்கு வைத்துள்ளவர் கையொப்பம்',
    hi: 'खाताधारक के हस्ताक्षर',
    mr: 'खातेदाराची सही',
    te: 'ఖాతాదారు సంతకం',
  },
  officeUse: {
    en: 'FOR OFFICE USE ONLY',
    ta: 'அலுவலக பயன்பாட்டிற்கு மட்டும்',
    hi: 'केवल कार्यालय उपयोग के लिए',
    mr: 'फक्त कार्यालयीन वापरासाठी',
    te: 'కార్యాలయ ఉపయోగం కోసం మాత్రమే',
  },
  cashier: {
    en: 'Cashier',
    ta: 'காசாளர்',
    hi: 'रोकड़िया / कैशियर',
    mr: 'कॅशियर',
    te: 'క్యాషియర్',
  },
  officer: {
    en: 'Passing Officer',
    ta: 'செலுத்தும் அதிகாரி',
    hi: 'अधिकारी',
    mr: 'अधिकारी',
    te: 'అధికారి',
  },
  denominations: {
    en: 'Denomination',
    ta: 'நோட்டுகள்',
    hi: 'नोट',
    mr: 'नोटा',
    te: 'నోట్లు',
  },
  pieces: {
    en: 'Pieces',
    ta: 'எண்ணிக்கை',
    hi: 'संख्या',
    mr: 'संख्या',
    te: 'సంఖ్య',
  },
  total: {
    en: 'Total',
    ta: 'மொத்தம்',
    hi: 'कुल',
    mr: 'एकूण',
    te: 'మొత్తం',
  },
} as const

function bText(item: { en: string; [k: string]: string }, curLang: string) {
  if (curLang === "en" || !item[curLang] || item[curLang] === item.en) return item.en;
  return `${item.en} / ${item[curLang]}`;
}

function computeDenominations(amount?: number) {
  const notes = [2000, 500, 200, 100, 50, 20, 10]
  if (!amount || amount <= 0) {
    return {
      rows: notes.map((val) => ({ val, count: 0, total: 0 })),
      coins: 0,
      totalCount: 0,
    }
  }
  let rem = amount
  let totalCount = 0
  const rows = notes.map((val) => {
    const count = Math.floor(rem / val)
    rem %= val
    totalCount += count
    return { val, count, total: count * val }
  })
  return { rows, coins: rem, totalCount }
}

function rows(draft: Draft, t: (key: string) => string): PdfRow[] {
  const line = (field: Field, label: string, value?: string, show = true) => {
    if (!show) return null
    return { label, value: value || t(`ph.${field}`), placeholder: !value }
  }
  return [
    line('name', t('pdf.holder'), draft.accountHolderName),
    line('account', t('pdf.account'), draft.accountNumber),
    line('mobile', t('field.mobile'), draft.mobile),
    line('pan', t('pdf.pan'), draft.pan, (draft.amount ?? 0) >= 50000),
    line('branch', t('pdf.branch'), draft.branch),
  ].filter((row): row is PdfRow => !!row)
}

export function FormPreview() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { banks, selectedIds, form, setForm, resetForm } = useSession()
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const draft = form.engine.draft
  const bankIds = formBankIds(form.engine, selectedIds)

  useEffect(() => {
    stopSpeaking()
  }, [])

  if (!selectedIds.length) return <Navigate to="/banks" replace />

  function update(partial: Partial<Draft>, unskip?: Field) {
    const skipped = unskip ? draft.skipped.filter((field) => field !== unskip) : draft.skipped
    const nextDraft = { ...draft, ...partial, skipped }
    const engine = syncQuestion({ ...form.engine, draft: nextDraft }, selectedIds)
    setForm({ ...form, engine })
  }

  function inputFor(bank: string): PdfInput {
    const when = new Date(`${draft.date}T00:00:00`).toLocaleDateString(LOCALE[i18n.language] ?? 'en-IN')
    return {
      title: t('appName'),
      disclaimer: t('pdf.demo'),
      bankLabel: t('pdf.bank'),
      bank,
      serviceLabel: t('pdf.service'),
      service: t(draft.transactionType === 'cash_deposit' ? 'field.deposit' : 'field.withdrawal'),
      dateLabel: t('pdf.date'),
      date: when,
      amountLabel: t('pdf.amount'),
      amount: draft.amount != null ? `₹${draft.amount.toLocaleString('en-IN')}` : '',
      wordsLabel: t('pdf.words'),
      words: draft.amount != null ? amountWords(draft.amount, i18n.language) : '',
      rows: rows(draft, t),
      signature: t('pdf.signature'),
      signHere: t('pdf.signHere'),
      generated: t('pdf.generated', { date: when }),
    }
  }

  async function download() {
    try {
      const fonts = await loadFonts()
      for (const id of bankIds) {
        const bytes = await buildPdf(inputFor(bankName(banks, id)), fonts)
        const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `voice-vedha-${id}.pdf`
        link.click()
        URL.revokeObjectURL(url)
      }
      const next = { ...form, pdfGenerated: true }
      setForm(next)
      if (next.historyId) {
        upsertHistory(
          toHistory({
            id: next.historyId,
            createdAt: next.startedAt,
            draft,
            bankIds,
            bankNames: bankIds.map((id) => bankName(banks, id)),
            transcript: next.messages,
            pdfGenerated: true,
          }),
        )
      }
    } catch {
      setError(t('preview.failed'))
    }
  }

  const ready = canGenerate(form.engine, selectedIds)

  return (
    <Screen
      footer={
        <div className="no-print pt-2 pb-1 space-y-2.5">
          {/* Primary Action: Download PDF */}
          <button
            type="button"
            disabled={!ready}
            onClick={() => void download()}
            className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-royal text-base font-bold text-white shadow-md active:scale-98 transition-all disabled:opacity-40"
          >
            <Download className="h-5 w-5" />
            <span>{bankIds.length > 1 ? t('preview.all') : t('download')}</span>
          </button>

          {/* Secondary Actions in one compact row: Edit Details & Start Another Form */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((open) => !open)}
              className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl border border-line bg-white text-xs font-bold text-ink shadow-2xs hover:bg-slate-50 active:scale-98 transition-all"
            >
              <Edit3 className="h-3.5 w-3.5 text-royal" />
              <span>{editing ? t('done') : t('edit')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm()
                navigate('/speak')
              }}
              className="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl border border-line bg-white text-xs font-bold text-ink shadow-2xs hover:bg-slate-50 active:scale-98 transition-all"
            >
              <RotateCcw className="h-3.5 w-3.5 text-royal" />
              <span>{t('startAnother')}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="no-print">
        <div className="flex items-center justify-between">
          <AppHeader backTo="/talk" />
          <button
            type="button"
            onClick={() => window.print()}
            title={t('print')}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-muted hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5 text-royal" />
            <span>{t('print')}</span>
          </button>
        </div>
        <div className="flex items-center justify-between mt-3 text-xs font-bold text-royal">
          <span>Step 3 of 3</span>
          <span className="flex items-center gap-1">
            <FileText className="h-3.5 w-3.5" />
            <span>Form Ready</span>
          </span>
        </div>
        <div className="flex items-center gap-2 mt-1.5 mb-3" aria-label="Step progress">
          <span className="h-1 flex-1 rounded-full bg-royal" />
          <span className="h-1 flex-1 rounded-full bg-royal" />
          <span className="h-1 flex-1 rounded-full bg-royal" />
        </div>
      </div>

      <div className="no-print">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('preview.title')}</h1>
        <p className="text-xs text-muted mt-0.5">{t('preview.demo')}</p>
        {!ready ? <p className="mt-2 text-xs font-semibold text-danger">{t('preview.missing')}</p> : null}
        {error ? <p className="mt-2 text-xs font-semibold text-danger">{error}</p> : null}
      </div>

      {editing ? (
        <div className="no-print mt-3 mb-3 grid gap-2.5 rounded-2xl border border-line bg-soft/50 p-3 text-xs">
          <label className="grid gap-1 font-semibold text-muted">
            {t('field.amount')}
            <input value={draft.amount ?? ''} onChange={(event) => update({ amount: Number(event.target.value) || undefined, amountConfirmed: !!Number(event.target.value) })} className="h-10 rounded-xl border border-line bg-white px-3 font-bold text-ink" inputMode="decimal" />
          </label>
          <label className="grid gap-1 font-semibold text-muted">
            {t('field.name')}
            <input value={draft.accountHolderName ?? ''} placeholder={t('ph.name')} onChange={(event) => update({ accountHolderName: event.target.value }, 'name')} className="h-10 rounded-xl border border-line bg-white px-3 font-bold text-ink" />
          </label>
          <label className="grid gap-1 font-semibold text-muted">
            {t('field.account')}
            <input value={draft.accountNumber ?? ''} placeholder={t('ph.account')} onChange={(event) => update({ accountNumber: event.target.value, accountConfirmed: !!event.target.value }, 'account')} className="h-10 rounded-xl border border-line bg-white px-3 font-bold text-ink" />
          </label>
          <label className="grid gap-1 font-semibold text-muted">
            {t('field.branch')}
            <input value={draft.branch ?? ''} placeholder={t('ph.branch')} onChange={(event) => update({ branch: event.target.value }, 'branch')} className="h-10 rounded-xl border border-line bg-white px-3 font-bold text-ink" />
          </label>
          <label className="grid gap-1 font-semibold text-muted">
            {t('field.mobile')}
            <input value={draft.mobile ?? ''} placeholder={t('ph.mobile')} onChange={(event) => update({ mobile: event.target.value }, 'mobile')} className="h-10 rounded-xl border border-line bg-white px-3 font-bold text-ink" />
          </label>
          <label className="grid gap-1 font-semibold text-muted">
            {t('field.pan')}
            <input value={draft.pan ?? ''} placeholder={t('ph.pan')} onChange={(event) => update({ pan: event.target.value.toUpperCase() }, 'pan')} className="h-10 rounded-xl border border-line bg-white px-3 font-bold text-ink" />
          </label>
        </div>
      ) : null}

      {/* Official-Style Bank Slip Preview Container */}
      <div id="print-root" className="mt-3 grid gap-5 pb-3">
        {bankIds.map((id) => {
          const curLang = (i18n.language.slice(0, 2) as keyof typeof CHALLAN_STRINGS.depositTitle) || 'en'
          const [yyyy, mm, dd] = (draft.date || '2026-11-28').split('-')
          const dateBoxes = [...(dd ?? '28').split(''), ...(mm ?? '11').split(''), ...(yyyy ?? '2026').split('')]
          const accDigits = (draft.accountNumber || '').padEnd(14, ' ').slice(0, 14).split('')
          const denoms = computeDenominations(draft.amount)
          const isDeposit = draft.transactionType === 'cash_deposit'

          return (
            <article
              key={id}
              className="rounded-2xl border-2 border-slate-700/80 bg-[#fafcfb] p-3.5 sm:p-5 shadow-md relative overflow-hidden text-slate-800 font-sans"
            >
              {/* Slip Bank Header & Bilingual Title */}
              <div className="border-b-2 border-slate-800 pb-2.5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                      {bankName(banks, id)}
                    </h2>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {isDeposit ? "CASH DEPOSIT (PAY-IN SLIP)" : "CASH WITHDRAWAL SLIP"}
                    </p>
                    {!isDeposit ? (
                      <p className="text-[9px] font-bold text-slate-600 mt-0.5">
                        (USABLE AT BASE BRANCH ONLY) • This form is not a cheque
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded border border-slate-400 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {isDeposit ? "PAY-IN SLIP" : "WITHDRAWAL FORM"}
                    </span>
                  </div>
                </div>

                {/* Challan Title Banner */}
                <div className="mt-2 rounded-md bg-slate-900 px-3 py-1.5 text-center text-white">
                  <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                    {isDeposit ? CHALLAN_STRINGS.depositTitle.en : CHALLAN_STRINGS.withdrawalTitle.en}
                  </h3>
                  {curLang !== "en" ? (
                    <p className="text-[11px] font-bold text-slate-200">
                      {isDeposit ? CHALLAN_STRINGS.depositTitle[curLang] : CHALLAN_STRINGS.withdrawalTitle[curLang]}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Branch & Date Row */}
              <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-300 pb-2.5 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-slate-600">
                    {bText(CHALLAN_STRINGS.branch, curLang)}:
                  </span>
                  <span className="font-black text-slate-900 underline text-sm tracking-wide">
                    {draft.branch || "Main Branch"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                  <span className="font-bold text-slate-600 text-[11px]">
                    {bText(CHALLAN_STRINGS.date, curLang)}:
                  </span>
                  <div className="flex gap-0.5">
                    {dateBoxes.map((digit, idx) => (
                      <span
                        key={idx}
                        className={`flex h-6 w-5 items-center justify-center rounded-xs border border-slate-600 bg-white text-[11px] font-black text-slate-900 shadow-2xs ${
                          idx === 1 || idx === 3 ? "mr-1" : ""
                        }`}
                      >
                        {digit}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Account Number Boxed Grid */}
              <div className="mt-2.5 rounded-lg border border-slate-400 bg-white p-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1">
                  <span>
                    {isDeposit
                      ? bText(CHALLAN_STRINGS.accountNo, curLang)
                      : bText(CHALLAN_STRINGS.sbAccNo, curLang)}
                  </span>
                  {isDeposit ? (
                    <div className="flex gap-2 text-[10px] text-slate-600 font-semibold">
                      <span className="font-bold text-slate-900">[✓] SB</span>
                      <span>[ ] CA</span>
                      <span>[ ] OD</span>
                      <span>[ ] CC</span>
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-500 font-semibold">
                      to the debit of my/our A/c
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {accDigits.map((ch, idx) => (
                    <span
                      key={idx}
                      className="flex h-7 w-6 items-center justify-center rounded border border-slate-700 bg-slate-50 text-xs font-black text-slate-900 shadow-2xs"
                    >
                      {ch.trim() || "—"}
                    </span>
                  ))}
                </div>
              </div>

              {/* Account Holder Name */}
              <div className="mt-2 flex items-center justify-between border-b border-dashed border-slate-300 py-1.5 text-xs">
                <span className="font-bold text-slate-600">
                  {bText(CHALLAN_STRINGS.holder, curLang)}:
                </span>
                <span className="font-black text-slate-900 text-sm">
                  {draft.accountHolderName || "—"}
                </span>
              </div>

              {/* Mobile Number */}
              <div className="mt-2 flex items-center justify-between border-b border-dashed border-slate-300 py-1.5 text-xs">
                <span className="font-bold text-slate-600 shrink-0">
                  {bText(CHALLAN_STRINGS.mobile, curLang)}:
                </span>
                <span className="font-black text-slate-900 font-mono tracking-wider text-sm">
                  {draft.mobile || "—"}
                </span>
              </div>

              {/* Deposit Specific: PAN (Mandatory if >= 50k) */}
              {isDeposit ? (
                <div className={`mt-2 flex items-center justify-between border-b border-dashed border-slate-300 py-1.5 text-xs ${
                  (draft.amount ?? 0) >= 50000 ? "bg-amber-50/80 px-2 rounded font-bold" : ""
                }`}>
                  <span className="font-bold text-slate-600 text-[11px]">
                    {bText(CHALLAN_STRINGS.pan, curLang)}:
                  </span>
                  <span className="font-black text-slate-900 font-mono tracking-wider">
                    {draft.pan || "—"}
                  </span>
                </div>
              ) : null}

              {/* Withdrawal Specific: Pay Order Clause & Amount Box matching Image 4 */}
              {!isDeposit ? (
                <div className="mt-2.5 rounded-lg border border-slate-300 bg-white p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-700 text-[11px]">
                        {bText(CHALLAN_STRINGS.payClause, curLang)}
                      </p>
                      <p className="mt-0.5 font-bold italic text-slate-900 underline decoration-slate-400">
                        {draft.amount != null ? `${amountWords(draft.amount, i18n.language)} Only` : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border-2 border-slate-800 bg-emerald-50 px-3 py-1.5 text-right shrink-0">
                      <span className="text-[10px] font-black uppercase text-emerald-900 block">
                        {bText(CHALLAN_STRINGS.amountFigures, curLang)}
                      </span>
                      <span className="text-lg font-black text-emerald-950 font-mono">
                        {draft.amount != null ? `₹ ${draft.amount.toLocaleString("en-IN")} /-` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Deposit Specific: Amount Box (Figures & Words) */}
              {isDeposit ? (
                <div className="mt-2.5 rounded-xl border-2 border-slate-800 bg-emerald-50/60 p-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900">
                        {bText(CHALLAN_STRINGS.amountFigures, curLang)}
                      </span>
                      <div className="text-xl sm:text-2xl font-black text-emerald-950 font-mono">
                        {draft.amount != null ? `₹ ${draft.amount.toLocaleString("en-IN")} /-` : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="rounded bg-emerald-700 px-2 py-1 text-xs font-black text-white shadow-2xs">
                        OFFICIAL COPY
                      </span>
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-emerald-900/90 italic border-t border-emerald-200/60 pt-1">
                    {CHALLAN_STRINGS.amountWords.en}: {draft.amount != null ? `${amountWords(draft.amount, i18n.language)} Only` : "—"}
                  </div>
                </div>
              ) : null}

              {/* Deposit Specific: Realistic 4-Column Denomination Breakdown Table */}
              {isDeposit ? (
                <div className="mt-3 rounded-lg border border-slate-400 bg-white overflow-hidden text-xs">
                  <div className="bg-slate-100 border-b border-slate-300 px-2 py-1 font-bold text-[10px] uppercase text-slate-700 tracking-wider">
                    {bText({ en: "Cash Denomination Breakdown", ta: "ரொக்க நோட்டுகள் விவரம்", hi: "रोकड़ विवरण", mr: "रोख तपशील", te: "నగదు వివరాలు" }, curLang)}
                  </div>
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-50 text-[10px] font-bold text-slate-600">
                        <th className="py-1 px-2 border-r border-slate-200">{CHALLAN_STRINGS.denominations.en}</th>
                        <th className="py-1 px-2 text-center border-r border-slate-200">{CHALLAN_STRINGS.pieces.en}</th>
                        <th className="py-1 px-2 text-right border-r border-slate-200">Rs. (₹)</th>
                        <th className="py-1 px-1.5 text-center">Ps.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {denoms.rows.map((row) => (
                        <tr key={row.val} className="border-b border-slate-200/70 hover:bg-slate-50/50">
                          <td className="py-0.5 px-2 font-bold text-slate-800 border-r border-slate-200">
                            ₹ {row.val}
                          </td>
                          <td className="py-0.5 px-2 text-center font-bold text-slate-900 border-r border-slate-200">
                            {row.count > 0 ? row.count : "—"}
                          </td>
                          <td className="py-0.5 px-2 text-right font-bold text-slate-900 border-r border-slate-200">
                            {row.total > 0 ? row.total.toLocaleString("en-IN") : "—"}
                          </td>
                          <td className="py-0.5 px-1.5 text-center text-slate-400">00</td>
                        </tr>
                      ))}
                      <tr className="border-b border-slate-200/70">
                        <td className="py-0.5 px-2 font-bold text-slate-700 border-r border-slate-200">
                          {bText({ en: "Coins", ta: "நாணயங்கள்", hi: "सिक्के", mr: "नाणी", te: "నాణేలు" }, curLang)}
                        </td>
                        <td className="py-0.5 px-2 text-center font-bold text-slate-900 border-r border-slate-200">
                          {denoms.coins > 0 ? "1" : "—"}
                        </td>
                        <td className="py-0.5 px-2 text-right font-bold text-slate-900 border-r border-slate-200">
                          {denoms.coins > 0 ? denoms.coins : "—"}
                        </td>
                        <td className="py-0.5 px-1.5 text-center text-slate-400">00</td>
                      </tr>
                      <tr className="border-t-2 border-slate-800 bg-slate-100/80 font-black">
                        <td className="py-1 px-2 uppercase text-slate-900 border-r border-slate-300">
                          {bText(CHALLAN_STRINGS.total, curLang)}
                        </td>
                        <td className="py-1 px-2 text-center text-slate-900 border-r border-slate-300">
                          {denoms.totalCount}
                        </td>
                        <td className="py-1 px-2 text-right text-slate-950 font-mono text-xs border-r border-slate-300">
                          ₹ {draft.amount != null ? draft.amount.toLocaleString("en-IN") : "0"}
                        </td>
                        <td className="py-1 px-1.5 text-center text-slate-600">00</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : null}

              {/* Signatures Area with Generous Space matching Image 4 */}
              <div className="mt-4 pt-3 border-t-2 border-slate-800 flex items-end justify-between gap-4">
                {isDeposit ? (
                  <div className="flex gap-3 text-[9px] font-bold text-slate-500">
                    <div className="border border-slate-300 rounded p-1.5 text-center min-w-[70px]">
                      <span>{bText(CHALLAN_STRINGS.cashier, curLang)}</span>
                      <div className="h-4" />
                      <span className="text-[8px] text-slate-400">Stamp</span>
                    </div>
                    <div className="border border-slate-300 rounded p-1.5 text-center min-w-[70px]">
                      <span>{bText(CHALLAN_STRINGS.officer, curLang)}</span>
                      <div className="h-4" />
                      <span className="text-[8px] text-slate-400">Stamp</span>
                    </div>
                  </div>
                ) : (
                  <span className="text-[10px] font-bold text-slate-500 italic max-w-[140px]">
                    Passbook produced & verified
                  </span>
                )}
                <div className="rounded-xl border-2 border-dashed border-slate-700 bg-white p-3 text-center min-w-[150px] shadow-2xs">
                  <div className="h-8" />
                  <div className="border-t border-slate-700 pt-1 text-[10px] font-black uppercase tracking-wider text-slate-900">
                    {isDeposit
                      ? bText(CHALLAN_STRINGS.signatureDepositor, curLang)
                      : bText(CHALLAN_STRINGS.signatureHolder, curLang)}
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 block mt-0.5">( Sign Here )</span>
                </div>
              </div>

              {/* Withdrawal Specific: For Office Use Only block matching Image 4 */}
              {!isDeposit ? (
                <div className="mt-3 rounded-xl border border-slate-400 bg-slate-50/90 p-2.5 text-xs">
                  <div className="text-[10px] font-black uppercase text-slate-700 tracking-wider mb-1.5 text-center border-b border-slate-300 pb-1">
                    {bText(CHALLAN_STRINGS.officeUse, curLang)}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px] text-center font-bold text-slate-600">
                    <div className="rounded-lg border border-slate-300 bg-white p-1.5">
                      <span className="text-slate-500 block">Trans. ID / Scroll</span>
                      <div className="h-4" />
                    </div>
                    <div className="rounded-lg border border-slate-300 bg-white p-1.5">
                      <span className="text-slate-500 block">Token No.</span>
                      <div className="h-4" />
                    </div>
                    <div className="rounded-lg border border-slate-300 bg-white p-1.5">
                      <span className="text-slate-500 block">{bText(CHALLAN_STRINGS.officer, curLang)}</span>
                      <div className="h-4" />
                    </div>
                  </div>
                </div>
              ) : null}
            </article>
          )
        })}
      </div>
    </Screen>
  )
}
