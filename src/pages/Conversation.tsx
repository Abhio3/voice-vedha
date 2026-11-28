import { Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { Bars, Pill, Screen, TextButton } from '../components/Ui'
import { useSession } from '../context/Session'
import { extractLocal } from '../features/ai/extract'
import { bankName } from '../features/banking/banks'
import { canGenerate, formBankIds, step, type EngineState } from '../features/conversation/engine'
import { maskId, toHistory, upsertHistory } from '../features/history/store'
import { understand } from '../services/ai'
import { ensureMicrophone, listen, speak, speechInputSupported, stopSpeaking } from '../services/speech'

const seen = new Set<string>()
const SKIPPABLE = new Set(['name', 'account', 'branch', 'passbook', 'pan', 'confirmAccount'])

function replyText(state: EngineState, flags: { understood: boolean; secretOnly: boolean; secret?: boolean; skippedNow: boolean; ack?: boolean }, t: (key: string, vars?: Record<string, string>) => string, candidateName: string) {
  if (!flags.understood) return t('q.repeat')
  if (flags.secretOnly) return t('q.secret')
  const parts: string[] = []
  if (flags.secret) parts.push(t('q.secret'))
  if (flags.skippedNow) parts.push(t('skipAck'))
  if (flags.ack && state.draft.transactionType) parts.push(t(state.draft.transactionType === 'cash_withdrawal' ? 'ack.withdraw' : 'ack.deposit'))
  parts.push(
    t(`q.${state.question}`, {
      amount: state.draft.amount != null ? String(state.draft.amount) : '',
      bank: candidateName,
      mask: state.pendingAccount ? (maskId(state.pendingAccount) ?? '') : '',
    }),
  )
  return parts.join(' ')
}

export function Conversation() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const session = useSession()
  const { selectedIds, banks, form, setForm, pending, setPending, addCustom } = session
  const formRef = useRef(form)
  const idsRef = useRef(selectedIds)
  const banksRef = useRef(banks)
  formRef.current = form
  idsRef.current = selectedIds
  banksRef.current = banks
  const [phase, setPhase] = useState<'idle' | 'listening' | 'speaking' | 'denied' | 'network'>('idle')
  const [manual, setManual] = useState('')
  const [showManual, setShowManual] = useState(false)
  const stopRef = useRef<{ stop: () => void } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  async function submit(text: string, uncertain = false, mode?: 'skip' | 'generate') {
    const current = formRef.current
    const parsed = mode === 'skip' ? extractLocal('skip', banksRef.current, current.engine.question) : await understand(text, banksRef.current, current.engine.question)
    const result = step(current.engine, {
      text: mode === 'skip' ? 'skip' : text,
      parsed,
      selectedBankIds: idsRef.current,
      uncertain,
      generate: mode === 'generate',
    })
    if (result.addedBankId) addCustom(bankName(banksRef.current, result.addedBankId), result.addedBankId)
    const nextIds = result.addedBankId && !idsRef.current.includes(result.addedBankId) ? [...idsRef.current, result.addedBankId] : idsRef.current
    const assistant = replyText(result.state, result, (key, vars) => t(key, vars), bankName(banksRef.current, result.state.bankCandidate ?? ''))
    const messages = [
      ...current.messages,
      { id: crypto.randomUUID(), role: 'user' as const, text },
      { id: crypto.randomUUID(), role: 'assistant' as const, text: assistant },
    ]
    const startedAt = current.startedAt ?? new Date().toISOString()
    const historyId = current.historyId ?? crypto.randomUUID()
    const next = { engine: result.state, messages, historyId, pdfGenerated: current.pdfGenerated, startedAt }
    formRef.current = next
    setForm(next)
    const bankIds = formBankIds(result.state, nextIds)
    const ids = bankIds.length ? bankIds : nextIds
    upsertHistory(
      toHistory({
        id: historyId,
        createdAt: startedAt,
        draft: result.state.draft,
        bankIds: ids,
        bankNames: ids.map((id) => bankName(banksRef.current, id)),
        transcript: messages,
        pdfGenerated: current.pdfGenerated,
      }),
    )
    if (result.state.wantsPreview) navigate('/preview')
    else {
      setPhase('speaking')
      await speak(assistant, i18n.language)
      setPhase('idle')
    }
  }

  useEffect(() => {
    if (!pending || seen.has(pending.id)) return
    seen.add(pending.id)
    const item = pending
    setPending(undefined)
    void submit(item.text, item.uncertain)
    // submit identity changes every render; pending id guards the double call
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [form.messages, phase])

  if (!selectedIds.length) return <Navigate to="/banks" replace />

  async function onMic() {
    stopSpeaking()
    if (phase === 'listening') {
      stopRef.current?.stop()
      setPhase('idle')
      return
    }
    if (!speechInputSupported()) {
      setShowManual(true)
      return
    }
    try {
      await ensureMicrophone()
    } catch {
      setPhase('denied')
      setShowManual(true)
      return
    }
    setPhase('listening')
    stopRef.current = listen({
      onPartial: () => {},
      onFinal: (text, uncertain) => {
        setPhase('idle')
        void submit(text, uncertain)
      },
      onError: (next) => {
        setPhase(next === 'network' ? 'network' : 'denied')
        setShowManual(true)
      },
      onEnd: () => setPhase((current) => (current === 'listening' ? 'idle' : current)),
    })
  }

  const draft = form.engine.draft
  const service = draft.transactionType ? t(draft.transactionType === 'cash_withdrawal' ? 'field.withdrawal' : 'field.deposit') : '—'
  const progress = [
    [t('field.bank'), formBankIds(form.engine, selectedIds).map((id) => bankName(banks, id)).join(', ') || '—'],
    [t('field.service'), service],
    [t('field.amount'), draft.amount != null ? `₹${draft.amount}` : '—'],
    [t('field.account'), draft.accountNumber ? maskId(draft.accountNumber) : draft.skipped.includes('account') ? t('field.later') : '—'],
  ]

  return (
    <Screen
      footer={
        <div className="grid gap-3">
          {SKIPPABLE.has(form.engine.question) ? <TextButton onClick={() => void submit(t('skip'), false, 'skip')}>{t('skip')}</TextButton> : null}
          {canGenerate(form.engine, selectedIds) ? <Pill onClick={() => void submit(t('generate'), false, 'generate')}>{t('generate')}</Pill> : null}
          <div className="flex items-center justify-center gap-4">
            <button aria-label={t('tap')} onClick={() => void onMic()} className="grid h-16 w-16 place-items-center rounded-full bg-royal text-white">
              <Mic className="h-7 w-7" />
            </button>
            {phase === 'listening' ? <Bars /> : <span className="text-muted">{phase === 'speaking' ? t('speaking') : t('tap')}</span>}
          </div>
          <button className="text-base text-muted underline" onClick={() => setShowManual((open) => !open)}>
            {t('typeInstead')}
          </button>
          {showManual ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                const text = manual.trim()
                if (!text) return
                setManual('')
                void submit(text)
              }}
            >
              <input value={manual} onChange={(event) => setManual(event.target.value)} placeholder={t('manualPlaceholder')} className="h-14 min-w-0 flex-1 rounded-full bg-soft px-4 outline-none focus:outline focus:outline-2 focus:outline-royal" />
              <button className="h-14 rounded-full bg-royal px-5 font-semibold text-white">{t('send')}</button>
            </form>
          ) : null}
        </div>
      }
    >
      <TextButton className="mt-4 self-start px-0" onClick={() => navigate('/speak')}>
        {t('back')}
      </TextButton>
      <h1 className="text-2xl font-bold">{t('appName')}</h1>
      <ul className="mt-3 grid gap-1 text-base text-muted">
        {progress.map(([label, value]) => (
          <li key={label}>
            {label}: {value}
          </li>
        ))}
      </ul>
      {phase === 'denied' ? <p className="mt-2 text-danger">{t('denied')}</p> : null}
      {phase === 'network' ? <p className="mt-2 text-danger">{t('network')}</p> : null}
      <div ref={scroller} className="mt-4 flex flex-1 flex-col gap-3 overflow-y-auto pb-4">
        {form.messages.map((message) => (
          <p key={message.id} className={message.role === 'user' ? 'self-end max-w-[90%] rounded-3xl bg-soft px-4 py-3' : 'max-w-[95%] text-lg'}>
            {message.text}
          </p>
        ))}
      </div>
    </Screen>
  )
}
