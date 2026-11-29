import { AlertCircle, Calculator, Mic, Volume2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { AppHeader, Pill, Screen, VisualKeypad, WaveformVisualizer } from '../components/Ui'
import { useSession, type SummaryItem } from '../context/Session'
import { extractLocal } from '../features/ai/extract'
import { bankName } from '../features/banking/banks'
import { formBankIds, step, type EngineState } from '../features/conversation/engine'
import { UI_STRINGS } from '../features/conversation/uiTranslations'
import { maskId, toHistory, upsertHistory } from '../features/history/store'
import { useMic } from '../hooks/useMic'
import { naturalize, understand } from '../services/ai'
import { speak, stopSpeaking } from '../services/speech'

const seen = new Set<string>()
const SKIPPABLE = new Set(['name', 'account', 'branch', 'mobile', 'pan', 'confirmAccount', 'confirmMobile'])

function replyText(
  state: EngineState,
  flags: { understood: boolean; secretOnly: boolean; secret?: boolean; skippedNow: boolean; ack?: boolean; wrongRetry?: boolean },
  t: (key: string, vars?: Record<string, string>) => string,
  candidateName: string,
): { text: string; summaryItems?: SummaryItem[] } {
  if (!flags.understood) return { text: t('q.repeat') }
  if (flags.secretOnly) return { text: t('q.secret') }
  const parts: string[] = []
  if (flags.secret) parts.push(t('q.secret'))
  if (flags.wrongRetry) parts.push(t('q.wrongRetry'))
  if (flags.skippedNow) parts.push(t('skipAck'))
  if (flags.ack && state.draft.transactionType) parts.push(t(state.draft.transactionType === 'cash_withdrawal' ? 'ack.withdraw' : 'ack.deposit'))

  let summaryItems: SummaryItem[] | undefined

  if (state.question === 'ready') {
    summaryItems = []
    const bName = candidateName || state.draft.bankId || ''
    if (bName) summaryItems.push({ label: t('field.bank'), value: bName })
    if (state.draft.transactionType) {
      summaryItems.push({
        label: t('field.service'),
        value: t(state.draft.transactionType === 'cash_withdrawal' ? 'field.withdrawal' : 'field.deposit'),
      })
    }
    if (state.draft.amount != null) {
      summaryItems.push({ label: t('field.amount'), value: `₹${state.draft.amount}` })
    }
    const acc = state.draft.accountNumber || state.pendingAccount
    if (acc) {
      const maskedAcc = maskId(acc) || acc || ''
      if (maskedAcc) summaryItems.push({ label: t('field.account'), value: maskedAcc })
    }
    const mob = state.draft.mobile || state.pendingMobile
    if (mob) {
      summaryItems.push({ label: t('field.mobile'), value: mob })
    }
    if (state.draft.accountHolderName) {
      summaryItems.push({ label: t('field.name'), value: state.draft.accountHolderName })
    }
    if (state.draft.branch) {
      summaryItems.push({ label: t('field.branch'), value: state.draft.branch })
    }
  }

  parts.push(
    t(`q.${state.question}`, {
      amount: state.draft.amount != null ? String(state.draft.amount) : '',
      bank: candidateName,
      mask: state.pendingAccount ? (maskId(state.pendingAccount) ?? '') : '',
      mobileMask: state.pendingMobile ?? '',
      generateBtn: t('generate'),
    }),
  )
  return { text: parts.join(' '), summaryItems }
}

export function Conversation() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const session = useSession()
  const { selectedIds, banks, form, setForm, pending, setPending, addCustom, speechSpeed, setSpeechSpeed, resetForm } = session
  const formRef = useRef(form)
  const idsRef = useRef(selectedIds)
  const banksRef = useRef(banks)
  formRef.current = form
  idsRef.current = selectedIds
  banksRef.current = banks
  const [speaking, setSpeaking] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [manual, setManual] = useState('')
  const [showKeypad, setShowKeypad] = useState(false)
  const [keypadInput, setKeypadInput] = useState('')
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const [exitTarget, setExitTarget] = useState<'/' | '/speak'>('/speak')
  const showExitConfirmRef = useRef(false)
  showExitConfirmRef.current = showExitConfirm
  const scroller = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  function confirmExit() {
    stopSpeaking()
    setSpeaking(false)
    setShowExitConfirm(false)
    resetForm()
    navigate(exitTarget)
  }

  const mic = useMic((text, uncertain) => {
    if (showExitConfirmRef.current) {
      if (/yes|leave|exit|quit|back|ஆம்|சரி|வெளியேறு|हाँ|निकलो|होय|बाहेर|అవును|నిష్క్రమించు/i.test(text)) {
        confirmExit()
        return
      }
      if (/no|cancel|stay|தொடரவும்|இல்லை|नहीं|रद्द|नाही|వద్దు|రద్దు/i.test(text)) {
        setShowExitConfirm(false)
        return
      }
    }
    void submit(text, uncertain)
  }, i18n.language)
  const { phase, live, showManual, setShowManual } = mic

  async function submit(text: string, uncertain = false, mode?: 'skip' | 'generate') {
    setSubmitting(true)
    const current = formRef.current
    // 1. Immediately show user bubble for instant acknowledgment that voice was received
    const userMsg = { id: crypto.randomUUID(), role: 'user' as const, text }
    const messagesWithUser = [...current.messages, userMsg]
    formRef.current = { ...current, messages: messagesWithUser }
    setForm(formRef.current)

    try {
      const parsed = mode === 'skip' ? extractLocal('skip', banksRef.current, current.engine.question) : await understand(text, banksRef.current, current.engine.question)
      const isGen =
        mode === 'generate' ||
        (current.engine.question === 'ready' &&
          (parsed.generate ||
            parsed.yes ||
            /generate|generated|no\s*change|all\s*good|proceed|done|ready|சரி|உருவாக்கு|ஆம்|बनाओ|तयार|చేయి/i.test(text)))

      const result = step(current.engine, {
        text: mode === 'skip' ? 'skip' : text,
        parsed,
        selectedBankIds: idsRef.current,
        uncertain,
        generate: isGen,
      })
      if (result.addedBankId) addCustom(bankName(banksRef.current, result.addedBankId), result.addedBankId)
      const nextIds = result.addedBankId && !idsRef.current.includes(result.addedBankId) ? [...idsRef.current, result.addedBankId] : idsRef.current
      const { text: plain, summaryItems } = replyText(result.state, result, (key, vars) => t(key, vars), bankName(banksRef.current, result.state.bankCandidate ?? ''))
      const assistant = result.state.question === 'ready' ? plain : await naturalize(plain, i18n.language)
      const assistantMsg = { id: crypto.randomUUID(), role: 'assistant' as const, text: assistant, summaryItems }
      const messages = [...messagesWithUser, assistantMsg]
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
      setSubmitting(false)

      if (result.state.wantsPreview || (isGen && result.state.draft.amount != null && !!result.state.draft.transactionType)) {
        stopSpeaking()
        setSpeaking(false)
        navigate('/preview')
        return
      } else {
        setSpeaking(true)
        await speak(assistant, i18n.language, speechSpeed)
        setSpeaking(false)
      }
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    return () => {
      stopSpeaking()
      setSpeaking(false)
    }
  }, [])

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
    const scrollToBottom = () => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      if (scroller.current) {
        scroller.current.scrollTop = scroller.current.scrollHeight
      }
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
    }
    scrollToBottom()
    const t1 = setTimeout(scrollToBottom, 60)
    const t2 = setTimeout(scrollToBottom, 200)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [form.messages.length, speaking, submitting, phase, showKeypad, form.engine.question])

  useEffect(() => {
    // Keep keypad closed by default; user explicitly clicks the button to open it
    if (!['amount', 'account', 'mobile'].includes(form.engine.question)) {
      setShowKeypad(false)
    } else {
      // When entering numbers, close manual typepad so it doesn't conflict
      setShowManual(false)
    }
  }, [form.engine.question, setShowManual])

  if (!selectedIds.length) return <Navigate to="/banks" replace />

  async function onMic() {
    stopSpeaking()
    setSpeaking(false)
    await mic.toggle()
  }

  const draft = form.engine.draft
  const currentLang = i18n.language.slice(0, 2)
  const service = draft.transactionType ? t(draft.transactionType === 'cash_withdrawal' ? 'field.withdrawal' : 'field.deposit') : '—'
  const isNumberQuestion = ['amount', 'account', 'mobile'].includes(form.engine.question)

  const keypadToggleText = showKeypad
    ? (UI_STRINGS.closeKeypad as Record<string, string>)[currentLang] || UI_STRINGS.closeKeypad.en
    : (UI_STRINGS.openKeypad as Record<string, string>)[currentLang] || UI_STRINGS.openKeypad.en

  const keypadTitle = form.engine.question.includes('amount')
    ? (UI_STRINGS.enterAmountTitle as Record<string, string>)[currentLang] || UI_STRINGS.enterAmountTitle.en
    : form.engine.question.includes('mobile')
      ? (UI_STRINGS.enterMobileTitle as Record<string, string>)[currentLang] || 'Enter Mobile Number'
      : (UI_STRINGS.enterAccountTitle as Record<string, string>)[currentLang] || UI_STRINGS.enterAccountTitle.en

  const keypadPlaceholder = form.engine.question.includes('amount')
    ? (UI_STRINGS.amountPlaceholder as Record<string, string>)[currentLang] || '500'
    : form.engine.question.includes('mobile')
      ? (UI_STRINGS.mobilePlaceholder as Record<string, string>)[currentLang] || '10-digit mobile number'
      : (UI_STRINGS.accountPlaceholder as Record<string, string>)[currentLang] || 'Account digits'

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
          {showKeypad ? (
            <VisualKeypad
              value={keypadInput}
              onChange={setKeypadInput}
              title={keypadTitle}
              placeholder={keypadPlaceholder}
              prefix={form.engine.question.includes('amount') ? '₹' : undefined}
              clearLabel={t('delete') || 'Clear'}
              confirmLabel={t('continue')}
              onConfirm={() => {
                if (!keypadInput.trim()) return
                const val = keypadInput.trim()
                setKeypadInput('')
                setShowKeypad(false)
                void submit(val)
              }}
            />
          ) : null}

          {/* Keypad button: ONLY shown when asking for amount or account number */}
          {isNumberQuestion ? (
            <button
              type="button"
              onClick={() => setShowKeypad((open) => !open)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-blue-50/80 py-2.5 px-4 text-sm font-bold text-royal border border-blue-200/60 shadow-xs active:scale-98 transition-all"
            >
              <Calculator className="h-4 w-4" />
              <span>{keypadToggleText}</span>
            </button>
          ) : null}

          {/* In the middle of details collection: Show "Move on to the next question" instead of Generate PDF */}
          {form.engine.question !== 'ready' && SKIPPABLE.has(form.engine.question) ? (
            <button
              type="button"
              onClick={() => void submit(t('skip'), false, 'skip')}
              className="flex items-center justify-center gap-2 rounded-2xl bg-slate-100/90 py-2.5 px-4 text-xs font-bold text-muted hover:text-ink hover:bg-slate-200/80 active:scale-98 transition-all"
            >
              <span>{(UI_STRINGS.nextQuestion as Record<string, string>)[currentLang] ?? 'Move on to the next question →'}</span>
            </button>
          ) : null}

          {/* When asking which field to edit: Show quick field pills */}
          {form.engine.question === 'changeField' ? (
            <div className="flex flex-wrap gap-2 justify-center py-1">
              <button
                type="button"
                onClick={() => void submit(t('field.amount'))}
                className="rounded-xl border border-royal/30 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-royal hover:bg-blue-100 active:scale-98"
              >
                {t('field.amount')}
              </button>
              <button
                type="button"
                onClick={() => void submit(t('field.account'))}
                className="rounded-xl border border-royal/30 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-royal hover:bg-blue-100 active:scale-98"
              >
                {t('field.account')}
              </button>
              <button
                type="button"
                onClick={() => void submit(t('field.name'))}
                className="rounded-xl border border-royal/30 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-royal hover:bg-blue-100 active:scale-98"
              >
                {t('field.name')}
              </button>
              <button
                type="button"
                onClick={() => void submit(t('field.branch'))}
                className="rounded-xl border border-royal/30 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-royal hover:bg-blue-100 active:scale-98"
              >
                {t('field.branch')}
              </button>
              <button
                type="button"
                onClick={() => void submit(t('field.mobile'))}
                className="rounded-xl border border-royal/30 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-royal hover:bg-blue-100 active:scale-98"
              >
                {t('field.mobile')}
              </button>
            </div>
          ) : null}

          {/* Only when all required details are collected (ready stage): Show Generate Form */}
          {form.engine.question === 'ready' ? (
            <Pill onClick={() => void submit(t('generate'), false, 'generate')}>
              {t('generate')}
            </Pill>
          ) : null}

          {/* Waveform & Live Typed Speech Visualizer */}
          {phase === 'listening' ? (
            <div className="w-full flex flex-col items-center gap-2">
              <WaveformVisualizer active={true} label={t('listening')} />
              {live ? (
                <div className="w-full max-w-sm rounded-2xl bg-blue-50/95 px-4 py-2 border border-blue-200/70 text-royal font-medium text-sm text-center shadow-xs animate-in fade-in zoom-in-95">
                  <span className="italic">"{live}"</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {submitting ? (
            <div className="w-full flex flex-col items-center gap-2">
              <WaveformVisualizer active={true} label={t('processing')} />
              <div className="flex items-center gap-2 text-xs font-bold text-royal bg-blue-50 px-3.5 py-1.5 rounded-full border border-blue-200/60 animate-pulse">
                <span className="h-2 w-2 rounded-full bg-royal animate-ping" />
                <span>
                  {currentLang === 'ta'
                    ? 'செயலாக்குகிறது...'
                    : currentLang === 'hi'
                      ? 'तैयार कर रहे हैं...'
                      : 'Processing your answer...'}
                </span>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-center gap-4">
            <button
              aria-label={t('tap')}
              onClick={() => void onMic()}
              disabled={submitting}
              className={`relative grid h-16 w-16 place-items-center rounded-full text-white shadow-md active:scale-95 transition-all ${
                phase === 'listening'
                  ? 'bg-[#142e70] ring-4 ring-blue-300'
                  : submitting
                    ? 'bg-royal ring-4 ring-blue-200 animate-pulse'
                    : 'bg-royal'
              }`}
            >
              <Mic className="h-7 w-7" />
            </button>
            <span className="text-sm font-medium text-muted">
              {speaking
                ? t('speaking')
                : submitting
                  ? t('processing')
                  : phase === 'processing'
                    ? t('processing')
                    : phase === 'listening'
                      ? t('finish')
                      : t('tap')}
            </span>
          </div>

          {/* Text typing pad only when NOT a number question */}
          {!isNumberQuestion ? (
            <div className="w-full flex flex-col items-center">
              {!showManual ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-royal hover:underline py-1 active:scale-95 transition-all"
                  onClick={() => setShowManual(true)}
                >
                  ⌨️ {t('typeInstead')}
                </button>
              ) : (
                <form
                  className="flex items-center gap-2 w-full animate-in fade-in duration-150"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const text = manual.trim()
                    if (!text) return
                    setManual('')
                    setShowManual(false)
                    void submit(text)
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setShowManual(false)}
                    className="flex h-14 w-12 items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 text-slate-500 hover:bg-slate-200 active:scale-95 transition-all shrink-0"
                    title={t('close') || 'Close'}
                    aria-label="Close typepad"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <input
                    value={manual}
                    onChange={(event) => setManual(event.target.value)}
                    placeholder={t('manualPlaceholder')}
                    className="h-14 min-w-0 flex-1 rounded-2xl bg-soft px-4 outline-none border border-line focus:outline focus:outline-2 focus:outline-royal"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="h-14 rounded-2xl bg-royal px-5 font-semibold text-white shadow-xs active:scale-95 transition-all shrink-0"
                  >
                    {t('send')}
                  </button>
                </form>
              )}
            </div>
          ) : null}
        </div>
      }
    >
      <AppHeader
        onBack={() => {
          setExitTarget('/speak')
          setShowExitConfirm(true)
        }}
        onHome={() => {
          setExitTarget('/')
          setShowExitConfirm(true)
        }}
        showSpeed={true}
        speed={speechSpeed}
        onSpeedSelect={(val) => {
          setSpeechSpeed(val)
          const lastAssistant = [...form.messages].reverse().find((m) => m.role === 'assistant')
          if (lastAssistant) {
            stopSpeaking()
            setSpeaking(true)
            void speak(lastAssistant.text, i18n.language, val).finally(() => setSpeaking(false))
          }
        }}
        onSpeedToggle={() => setSpeechSpeed(speechSpeed === 0.8 ? 1.0 : 0.8)}
      />

      <h1 className="mt-4 text-2xl font-bold">{t('appName')}</h1>
      <ul className="mt-3 grid gap-1 text-sm text-muted rounded-2xl bg-soft/50 p-3 border border-line">
        {progress.map(([label, value]) => (
          <li key={label} className="flex justify-between">
            <span className="font-medium text-muted">{label}:</span>
            <span className="font-semibold text-ink">{value}</span>
          </li>
        ))}
      </ul>
      {phase === 'denied' ? <p className="mt-2 text-danger">{t('denied')}</p> : null}
      {phase === 'network' ? <p className="mt-2 text-danger">{t('network')}</p> : null}
      <div ref={scroller} className="mt-4 flex flex-1 flex-col gap-3.5 overflow-y-auto pb-4">
        {form.messages.map((message, idx) => {
          const isUser = message.role === 'user'
          const isLastAssistant = !isUser && idx === form.messages.length - 1
          return (
            <div
              key={message.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} max-w-[90%] ${isUser ? 'self-end' : 'self-start'}`}
            >
              {!isUser ? (
                <div className="flex items-center gap-1.5 mb-1 px-1 text-xs font-bold text-royal">
                  <Volume2 className="h-3 w-3" />
                  <span>Voice Vedha</span>
                  {speaking && isLastAssistant ? (
                    <span className="inline-flex items-center gap-0.5 ml-1">
                      <span className="h-2 w-0.5 bg-royal rounded-full animate-pulse" />
                      <span className="h-3 w-0.5 bg-royal rounded-full animate-pulse" style={{ animationDelay: '120ms' }} />
                      <span className="h-2 w-0.5 bg-royal rounded-full animate-pulse" style={{ animationDelay: '240ms' }} />
                    </span>
                  ) : null}
                </div>
              ) : null}
              <div
                className={`rounded-2xl px-4 py-3 text-base ${
                  isUser
                    ? 'bg-blue-50 border border-blue-200/60 text-royal font-medium shadow-xs'
                    : 'bg-slate-100/90 border border-slate-200/80 text-ink leading-relaxed'
                }`}
              >
                {/* Neat one-by-one breakdown of collected details when ready */}
                {message.summaryItems && message.summaryItems.length > 0 ? (
                  <div className="mb-3 rounded-xl bg-white p-3.5 border border-slate-200/90 shadow-xs">
                    <p className="text-xs font-bold text-royal uppercase tracking-wider mb-2.5 border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                      <span>📋</span>
                      <span>
                        {currentLang === 'ta'
                          ? 'சேகரிக்கப்பட்ட விவரங்கள்'
                          : currentLang === 'hi'
                            ? 'एकत्र किए गए विवरण'
                            : currentLang === 'mr'
                              ? 'गोळा केलेले तपशील'
                              : currentLang === 'te'
                                ? 'సేకరించిన వివరాలు'
                                : 'Collected Details'}
                      </span>
                    </p>
                    <div className="grid gap-2">
                      {message.summaryItems.map((item, i) => (
                        <div
                          key={i}
                          className="flex justify-between items-baseline gap-2 text-xs border-b border-slate-50 pb-1.5 last:border-0 last:pb-0"
                        >
                          <span className="font-semibold text-slate-500 shrink-0">{item.label}:</span>
                          <span className="font-bold text-slate-800 text-right break-all">{item.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <p className="whitespace-pre-line">{message.text}</p>
              </div>
            </div>
          )
        })}

        {/* Live typing / processing indicator while waiting for Voice Vedha */}
        {submitting ? (
          <div className="self-start max-w-[85%] rounded-2xl bg-slate-100 border border-slate-200/80 px-4 py-3 text-slate-600 flex items-center gap-2.5 shadow-xs animate-in fade-in duration-200">
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-royal animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="h-2 w-2 rounded-full bg-royal animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="h-2 w-2 rounded-full bg-royal animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            <span className="text-xs font-semibold text-slate-600">
              {currentLang === 'ta'
                ? 'குரல் வேதா செயலாக்குகிறது...'
                : currentLang === 'hi'
                  ? 'वॉयस वेदा सोच रहा है...'
                  : 'Voice Vedha is thinking...'}
            </span>
          </div>
        ) : null}

        <div ref={bottomRef} className="h-4 shrink-0" />
      </div>

      {showExitConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-line text-ink animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-50 border border-amber-200 shrink-0">
                <AlertCircle className="h-6 w-6 text-amber-600" />
              </div>
              <h3 className="font-extrabold text-lg text-ink">
                {(UI_STRINGS.exitTitle as Record<string, string>)[currentLang] ?? UI_STRINGS.exitTitle.en}
              </h3>
            </div>
            <p className="text-sm font-medium text-slate-600 leading-relaxed mb-6">
              {(UI_STRINGS.exitMessage as Record<string, string>)[currentLang] ?? UI_STRINGS.exitMessage.en}
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 h-12 rounded-2xl border border-line bg-slate-100 font-bold text-sm text-slate-700 hover:bg-slate-200 active:scale-98 transition-all"
              >
                {(UI_STRINGS.exitCancel as Record<string, string>)[currentLang] ?? UI_STRINGS.exitCancel.en}
              </button>
              <button
                type="button"
                onClick={confirmExit}
                className="flex-1 h-12 rounded-2xl bg-danger font-bold text-sm text-white shadow-md active:scale-98 hover:bg-red-700 transition-all"
              >
                {(UI_STRINGS.exitConfirm as Record<string, string>)[currentLang] ?? UI_STRINGS.exitConfirm.en}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Screen>
  )
}
