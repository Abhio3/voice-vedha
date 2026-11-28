import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { Pill, Screen, TextButton } from '../components/Ui'
import { useSession } from '../context/Session'
import { bankName } from '../features/banking/banks'
import { canGenerate, formBankIds, syncQuestion, type Draft, type Field } from '../features/conversation/engine'
import { toHistory, upsertHistory } from '../features/history/store'
import { amountWords } from '../features/pdf/amountWords'
import { buildPdf, loadFonts, type PdfInput, type PdfRow } from '../features/pdf/generate'

const LOCALE: Record<string, string> = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN', mr: 'mr-IN', te: 'te-IN' }

function rows(draft: Draft, t: (key: string) => string): PdfRow[] {
  const line = (field: Field, label: string, value?: string, show = true) => {
    if (!show) return null
    return { label, value: value || t(`ph.${field}`), placeholder: !value }
  }
  return [
    line('name', t('pdf.holder'), draft.accountHolderName),
    line('account', t('pdf.account'), draft.accountNumber),
    line('passbook', t('pdf.passbook'), draft.passbookNumber, draft.transactionType === 'cash_withdrawal'),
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
  const sheet = rows(draft, t)

  return (
    <Screen
      footer={
        <div className="no-print grid gap-2">
          <Pill disabled={!ready} onClick={() => void download()}>
            {bankIds.length > 1 ? t('preview.all') : t('download')}
          </Pill>
          <TextButton disabled={!ready} onClick={() => window.print()}>
            {t('print')}
          </TextButton>
          <TextButton onClick={() => setEditing((open) => !open)}>{editing ? t('done') : t('edit')}</TextButton>
          <TextButton
            onClick={() => {
              resetForm()
              navigate('/speak')
            }}
          >
            {t('startAnother')}
          </TextButton>
        </div>
      }
    >
      <TextButton className="no-print mt-4 self-start px-0" onClick={() => navigate('/talk')}>
        {t('back')}
      </TextButton>
      <h1 className="text-3xl font-bold">{t('preview.title')}</h1>
      <p className="mt-2 text-muted">{t('preview.demo')}</p>
      {!ready ? <p className="mt-4 text-danger">{t('preview.missing')}</p> : null}
      {error ? <p className="mt-2 text-danger">{error}</p> : null}
      {editing ? (
        <div className="no-print mt-4 grid gap-3">
          <label className="grid gap-1">
            {t('field.amount')}
            <input value={draft.amount ?? ''} onChange={(event) => update({ amount: Number(event.target.value) || undefined, amountConfirmed: !!Number(event.target.value) })} className="h-12 rounded-2xl bg-soft px-3" inputMode="decimal" />
          </label>
          <label className="grid gap-1">
            {t('field.name')}
            <input value={draft.accountHolderName ?? ''} placeholder={t('ph.name')} onChange={(event) => update({ accountHolderName: event.target.value }, 'name')} className="h-12 rounded-2xl bg-soft px-3" />
          </label>
          <label className="grid gap-1">
            {t('field.account')}
            <input value={draft.accountNumber ?? ''} placeholder={t('ph.account')} onChange={(event) => update({ accountNumber: event.target.value, accountConfirmed: !!event.target.value }, 'account')} className="h-12 rounded-2xl bg-soft px-3" />
          </label>
          <label className="grid gap-1">
            {t('field.branch')}
            <input value={draft.branch ?? ''} placeholder={t('ph.branch')} onChange={(event) => update({ branch: event.target.value }, 'branch')} className="h-12 rounded-2xl bg-soft px-3" />
          </label>
          <label className="grid gap-1">
            {t('field.passbook')}
            <input value={draft.passbookNumber ?? ''} placeholder={t('ph.passbook')} onChange={(event) => update({ passbookNumber: event.target.value }, 'passbook')} className="h-12 rounded-2xl bg-soft px-3" />
          </label>
          <label className="grid gap-1">
            {t('field.pan')}
            <input value={draft.pan ?? ''} placeholder={t('ph.pan')} onChange={(event) => update({ pan: event.target.value.toUpperCase() }, 'pan')} className="h-12 rounded-2xl bg-soft px-3" />
          </label>
        </div>
      ) : null}
      <div id="print-root" className="mt-4 grid gap-4 pb-4">
        {bankIds.map((id) => (
          <article key={id} className="rounded-3xl border border-line px-4 py-5">
            <h2 className="text-xl font-bold text-royal">{t('appName')}</h2>
            <p className="mt-1 text-sm text-muted">{t('pdf.demo')}</p>
            <p className="mt-4 text-sm text-muted">{t('pdf.bank')}</p>
            <p className="text-lg font-semibold">{bankName(banks, id)}</p>
            <p className="mt-3 text-sm text-muted">{t('pdf.service')}</p>
            <p>{t(draft.transactionType === 'cash_deposit' ? 'field.deposit' : 'field.withdrawal')}</p>
            {sheet.map((row) => (
              <div key={row.label} className="mt-3">
                <p className="text-sm text-muted">{row.label}</p>
                <p className={row.placeholder ? 'text-royal' : 'text-lg'}>{row.value}</p>
              </div>
            ))}
            <p className="mt-3 text-sm text-muted">{t('pdf.amount')}</p>
            <p className="text-lg font-semibold">{draft.amount != null ? `₹${draft.amount.toLocaleString('en-IN')}` : '—'}</p>
            <p className="mt-3 text-sm text-muted">{t('pdf.words')}</p>
            <p>{draft.amount != null ? amountWords(draft.amount, i18n.language) : '—'}</p>
            <p className="mt-6 text-sm text-muted">{t('pdf.signature')}</p>
            <div className="mt-8 h-px w-48 bg-ink" />
            <p className="mt-1 text-sm text-muted">{t('pdf.signHere')}</p>
          </article>
        ))}
      </div>
    </Screen>
  )
}
