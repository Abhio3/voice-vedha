import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Screen, TextButton } from '../components/Ui'
import { useSession, type FormState } from '../context/Session'
import { bankName } from '../features/banking/banks'
import { freshState, syncQuestion, type Field } from '../features/conversation/engine'
import { clearHistory, deleteHistory, loadHistory, type HistoryItem } from '../features/history/store'

const FIELDS: Field[] = ['name', 'account', 'branch', 'passbook', 'pan']

export function PastRecordings() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { banks, addCustom, setSelected, setForm } = useSession()
  const [items, setItems] = useState<HistoryItem[]>(() => loadHistory())
  const [open, setOpen] = useState<HistoryItem | null>(null)

  function hydrate(item: HistoryItem): FormState {
    item.bankIds.forEach((id, index) => {
      if (!banks.some((bank) => bank.id === id)) addCustom(item.bankNames[index] || id, id)
    })
    setSelected(item.bankIds)
    const engine = freshState(item.date)
    engine.draft = {
      ...engine.draft,
      bankId: item.useAllBanks ? undefined : item.bankIds[0],
      useAllBanks: item.useAllBanks,
      transactionType: item.transactionType,
      amount: item.amount,
      amountConfirmed: item.amount != null,
      accountHolderName: item.holderName,
      branch: item.branch,
      skipped: item.skipped.filter((field): field is Field => FIELDS.includes(field as Field)),
      spokenLanguage: item.spokenLanguage,
      date: item.date,
    }
    engine.acked = !!item.transactionType
    const synced = syncQuestion(engine, item.bankIds)
    return {
      engine: synced,
      messages: [{ id: crypto.randomUUID(), role: 'assistant', text: `${t('history.notSaved')} ${t(`q.${synced.question}`, { amount: item.amount ?? '', bank: bankName(banks, synced.bankCandidate ?? ''), mask: '' })}` }],
      historyId: item.id,
      pdfGenerated: item.pdfGenerated,
      startedAt: item.createdAt,
    }
  }

  function openItem(item: HistoryItem, mode: 'talk' | 'preview') {
    setForm(hydrate(item))
    navigate(mode === 'preview' && item.amount != null ? '/preview' : '/talk')
  }

  return (
    <Screen>
      <TextButton className="mt-4 self-start px-0" onClick={() => navigate('/speak')}>
        {t('back')}
      </TextButton>
      <h1 className="text-3xl font-bold">{t('history.title')}</h1>
      <p className="mt-3 text-muted">{t('history.privacy')}</p>
      <p className="mt-2 text-muted">{t('history.external')}</p>
      {!items.length ? <p className="mt-8 text-lg">{t('history.empty')}</p> : null}
      <div className="mt-4 grid gap-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-3xl bg-soft px-4 py-4">
            <button className="w-full text-left" onClick={() => setOpen(open?.id === item.id ? null : item)}>
              <p className="font-semibold">{new Date(item.createdAt).toLocaleString()}</p>
              <p className="mt-1">{item.bankNames.join(', ') || '—'}</p>
              <p className="text-muted">
                {item.transactionType ? t(item.transactionType === 'cash_withdrawal' ? 'field.withdrawal' : 'field.deposit') : '—'}
                {item.amount != null ? ` · ₹${item.amount}` : ''}
              </p>
              <p className="text-muted">{item.pdfGenerated ? t('history.pdf') : t('history.progress')}</p>
            </button>
            {open?.id === item.id ? (
              <div className="mt-3 grid gap-2">
                <p className="font-semibold">{t('history.details')}</p>
                <p>
                  {t('field.account')}: {item.accountMask ?? t('field.later')}
                </p>
                <p>
                  {t('field.pan')}: {item.panMask ?? t('field.later')}
                </p>
                <p className="font-semibold">{t('history.transcript')}</p>
                {item.transcript.map((message, index) => (
                  <p key={index} className="text-base">
                    {message.text}
                  </p>
                ))}
                <button className="h-12 rounded-full bg-white font-semibold text-royal" onClick={() => openItem(item, 'preview')}>
                  {t('history.reopen')}
                </button>
                <button className="h-12 rounded-full bg-white font-semibold text-royal" onClick={() => openItem(item, 'talk')}>
                  {t('history.continue')}
                </button>
                <button
                  className="h-12 font-semibold text-danger"
                  onClick={() => {
                    setItems(deleteHistory(item.id))
                    setOpen(null)
                  }}
                >
                  {t('delete')}
                </button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      {items.length ? (
        <button
          className="mt-6 mb-8 h-12 font-semibold text-danger"
          onClick={() => {
            if (!window.confirm(t('history.confirmClear'))) return
            clearHistory()
            setItems([])
          }}
        >
          {t('clearAll')}
        </button>
      ) : null}
    </Screen>
  )
}
