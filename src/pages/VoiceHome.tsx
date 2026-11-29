import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Check,
  Globe,
  Mic,
  Volume2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { WaveformVisualizer, SpeedModal } from '../components/Ui'
import { useSession } from '../context/Session'
import { bankName } from '../features/banking/banks'
import {
  LANG_MAP,
  UI_STRINGS,
} from '../features/conversation/uiTranslations'
import {
  isDepositMatch,
  isWithdrawalMatch,
  VOICE_PROMPTS,
} from '../features/conversation/voicePrompts'
import { useMic } from '../hooks/useMic'
import { formatSpeed, speak, stopSpeaking } from '../services/speech'

type TxType = 'cash_deposit' | 'cash_withdrawal'

const OP_DATA: Record<
  TxType,
  {
    icon: typeof ArrowDownToLine
    native: Record<string, string>
    desc: Record<string, string>
  }
> = {
  cash_deposit: {
    icon: ArrowDownToLine,
    native: {
      ta: 'பணம் செலுத்துதல் (Deposit)',
      en: 'Cash Deposit',
      hi: 'नकद जमा (Deposit)',
      mr: 'पैसे भरणे (Deposit)',
      te: 'నగదు డిపాజిట్ (Deposit)',
    },
    desc: {
      ta: 'வங்கி கணக்கில் பணம் செலுத்த',
      en: 'Pay cash into an account',
      hi: 'खाते में नकद जमा करें',
      mr: 'खात्यात रोख रक्कम भरा',
      te: 'ఖాతాలో నగదు జమ చేయండి',
    },
  },
  cash_withdrawal: {
    icon: ArrowUpFromLine,
    native: {
      ta: 'பணம் எடுப்பு (Withdrawal)',
      en: 'Cash Withdrawal',
      hi: 'नकद निकासी (Withdrawal)',
      mr: 'पैसे काढणे (Withdrawal)',
      te: 'నగదు విత్‌డ్రా (Withdrawal)',
    },
    desc: {
      ta: 'கிளையிலிருந்து பணம் எடுக்க',
      en: 'Withdraw cash from branch',
      hi: 'शाखा से नकद निकालें',
      mr: 'शाखेतून पैसे काढा',
      te: 'శాఖ నుండి నగదు విత్‌డ్రా చేయండి',
    },
  },
}

export function VoiceHome() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { selectedIds, banks, form, setForm, setPending, speechSpeed, setSpeechSpeed } =
    useSession()
  const [manual, setManual] = useState('')
  const [openLang, setOpenLang] = useState(false)
  const [openSpeed, setOpenSpeed] = useState(false)
  const [isSpeakingPrompt, setIsSpeakingPrompt] = useState(false)
  const [selectedOp, setSelectedOp] = useState<TxType | null>(
    form.engine.draft.transactionType ?? null,
  )

  const currentLang = i18n.language.slice(0, 2)

  function handleSelectSpeed(newSpeed: number) {
    stopSpeaking()
    setIsSpeakingPrompt(false)
    setSpeechSpeed(newSpeed)
    setOpenSpeed(false)
    // Immediately speak prompt at the newly chosen speed
    const ask =
      (VOICE_PROMPTS.askOperation as Record<string, string>)[currentLang] ??
      VOICE_PROMPTS.askOperation.en
    setIsSpeakingPrompt(true)
    void speak(ask, currentLang, newSpeed).finally(() => {
      setIsSpeakingPrompt(false)
    })
  }

  const mic = useMic((text, uncertain) => {
    stopSpeaking()
    if (isDepositMatch(text)) {
      chooseOp('cash_deposit')
      return
    }
    if (isWithdrawalMatch(text)) {
      chooseOp('cash_withdrawal')
      return
    }
    // Forward dictation to conversation engine
    setPending({ id: crypto.randomUUID(), text, uncertain })
    navigate('/talk')
  }, i18n.language)

  const { phase, live, showManual, setShowManual } = mic

  // Spoken prompt on mount / language change asking for operation
  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      if (!active) return
      setIsSpeakingPrompt(true)
      const ask =
        (VOICE_PROMPTS.askOperation as Record<string, string>)[currentLang] ??
        VOICE_PROMPTS.askOperation.en
      await speak(ask, currentLang, speechSpeed)
      if (active) setIsSpeakingPrompt(false)
    }, 450)
    return () => {
      active = false
      clearTimeout(timer)
      stopSpeaking()
      setIsSpeakingPrompt(false)
    }
  }, [currentLang])

  if (!selectedIds.length) return <Navigate to="/banks" replace />

  function chooseOp(op: TxType) {
    stopSpeaking()
    setIsSpeakingPrompt(false)
    setSelectedOp(op)
    setForm({
      ...form,
      engine: {
        ...form.engine,
        question: 'service',
        draft: {
          ...form.engine.draft,
          transactionType: op,
        },
      },
    })
    const text =
      (OP_DATA[op]?.native as Record<string, string>)[currentLang] ??
      (op === 'cash_deposit' ? 'Cash Deposit' : 'Cash Withdrawal')
    setPending({ id: crypto.randomUUID(), text, uncertain: false })
    navigate('/talk')
  }

  async function onMic() {
    stopSpeaking()
    setIsSpeakingPrompt(false)
    await mic.toggle()
  }

  function sendManual() {
    const text = manual.trim()
    if (!text) return
    setPending({ id: crypto.randomUUID(), text, uncertain: false })
    navigate('/talk')
  }

  const bankTitle = selectedIds.length ? bankName(banks, selectedIds[0]) : t('appName')

  const status =
    isSpeakingPrompt
      ? t('speaking')
      : phase === 'listening'
        ? t('listening')
        : phase === 'processing'
          ? t('processing')
        : phase === 'denied'
          ? t('denied')
          : phase === 'network'
            ? t('network')
            : phase === 'unavailable'
              ? t('unavailable')
              : phase === 'stopped'
                ? t('stopped')
                : ''
  const help =
    phase === 'denied'
      ? t('deniedHelp')
      : phase === 'network'
        ? t('networkHelp')
        : phase === 'unavailable'
          ? t('unavailableHelp')
          : ''

  return (
    <>
      {/* Mobile View (< md) */}
      <div className="md:hidden">
        <main className="mx-auto flex min-h-dvh w-full flex-col bg-royal text-ink select-none">
          {/* Top Royal Blue Section (Step 2 of 3) */}
          <div className="pt-3 pb-2 px-4 sm:px-5 text-white">
            <div className="flex items-center justify-between gap-1.5 flex-nowrap">
              <button
                type="button"
                onClick={() => navigate('/banks')}
                aria-label="Back to banks"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 border border-white/20 text-white active:scale-95 transition-all shadow-xs shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <span className="text-sm font-extrabold tracking-wide text-white whitespace-nowrap">
                {(UI_STRINGS.step2of3 as Record<string, string>)[currentLang] ?? 'Step 2 of 3'}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Language Switcher Pill */}
                <button
                  type="button"
                  onClick={() => setOpenLang(true)}
                  className="flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all shrink-0"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{LANG_MAP[currentLang]?.native ?? 'English'}</span>
                </button>

                {/* Voice Speed Selector */}
                <button
                  type="button"
                  onClick={() => setOpenSpeed(true)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition-all border active:scale-95 shrink-0 ${
                    speechSpeed !== 1.0
                      ? 'bg-white text-royal border-white shadow-xs'
                      : 'bg-white/15 border-white/25 text-white'
                  }`}
                  title="Playback speed"
                  aria-label="Playback speed"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{formatSpeed(speechSpeed)}</span>
                </button>
              </div>
            </div>

            {/* 3-Step Progress Bar */}
            <div className="flex items-center gap-2 mt-3" aria-label="Step progress">
              <span className="h-1 flex-1 rounded-full bg-white" />
              <span className="h-1 flex-1 rounded-full bg-white" />
              <span className="h-1 flex-1 rounded-full bg-white/30" />
            </div>

            <h1 className="text-2xl font-extrabold text-white mt-3 tracking-tight truncate">
              {bankTitle}
            </h1>
            <p className="text-xs font-medium text-white/80 mt-0.5">
              {(UI_STRINGS.chooseOpSub as Record<string, string>)[currentLang] ?? 'Choose Deposit or Withdrawal'}
            </p>
          </div>

          {/* Bottom Sheet Card */}
          <div className="flex-1 rounded-t-[34px] bg-white px-5 pt-5 pb-5 shadow-2xl flex flex-col justify-between">
            {/* The 2 Operation Options */}
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2.5">
                {currentLang === 'ta'
                  ? 'தேவைப்படும் சேவை'
                  : currentLang === 'hi'
                    ? 'आवश्यक सेवा'
                    : currentLang === 'mr'
                      ? 'आवश्यक सेवा'
                      : currentLang === 'te'
                        ? 'అవసరమైన సేవ'
                        : 'Select Operation'}
              </span>

              <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label="Select operation">
                {(['cash_deposit', 'cash_withdrawal'] as const).map((op) => {
                  const data = OP_DATA[op]
                  const isSelected = selectedOp === op
                  const Icon = data.icon
                  return (
                    <button
                      key={op}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => chooseOp(op)}
                      className={`flex items-center justify-between rounded-2xl p-3.5 transition-all text-left border ${
                        isSelected
                          ? 'border-2 border-royal bg-blue-50/50 text-royal shadow-sm ring-1 ring-royal'
                          : 'border border-slate-200 bg-white text-ink hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all ${
                            isSelected
                              ? 'bg-royal text-white shadow-xs'
                              : 'bg-blue-100/70 text-royal'
                          }`}
                        >
                          <Icon className="h-5 w-5" strokeWidth={2.2} />
                        </div>
                        <div>
                          <p className="text-base font-bold text-ink leading-tight">
                            {data.native[currentLang] ?? data.native.en}
                          </p>
                          <p className="text-xs text-muted font-medium mt-0.5">
                            {data.desc[currentLang] ?? data.desc.en}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                          isSelected ? 'border-royal' : 'border-slate-300'
                        }`}
                      >
                        {isSelected ? <Check className="h-3.5 w-3.5 text-royal" strokeWidth={3} /> : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Voice Dictation Area */}
            <div className="my-auto py-3 flex flex-col items-center text-center">
              {/* Guidance Badge */}
              {isSpeakingPrompt ? (
                <div className="mb-3 flex items-center gap-1.5 rounded-full bg-blue-100 text-royal px-3.5 py-1 text-xs font-bold border border-blue-200 animate-pulse">
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>
                    {currentLang === 'ta'
                      ? 'வழிகாட்டுதலைக் கேளுங்கள்...'
                      : currentLang === 'hi'
                        ? 'निर्देश सुनें...'
                        : 'Listening to instruction...'}
                  </span>
                </div>
              ) : phase !== 'listening' ? (
                <div className="mb-3 flex items-center gap-1.5 rounded-full bg-royal text-white px-3.5 py-1 text-xs font-bold shadow-md animate-bounce border border-white/30">
                  <span className="inline-block h-2 w-2 rounded-full bg-amber-300 animate-ping" />
                  <span>
                    {(UI_STRINGS.pressToSpeak as Record<string, string>)[currentLang] ??
                      'Press mic to speak'}
                  </span>
                </div>
              ) : null}

              {/* Mic Button with Heartbeat + Booming Rings */}
              <div className="relative flex items-center justify-center p-4">
                {/* Booming concentric ripple rings (when ready to speak) */}
                {!isSpeakingPrompt && phase !== 'listening' ? (
                  <>
                    <span className="absolute h-28 w-28 rounded-full bg-royal/20 mic-boom-ring-1 pointer-events-none" />
                    <span className="absolute h-28 w-28 rounded-full bg-royal/15 mic-boom-ring-2 pointer-events-none" />
                    <span className="absolute h-28 w-28 rounded-full bg-royal/10 mic-boom-ring-3 pointer-events-none" />
                  </>
                ) : null}

                {/* Active listening ping rings */}
                {phase === 'listening' ? (
                  <>
                    <span className="absolute h-28 w-28 rounded-full bg-blue-400 animate-ping opacity-40 pointer-events-none" />
                    <span className="absolute h-32 w-32 rounded-full bg-blue-200 animate-pulse opacity-40 pointer-events-none" />
                  </>
                ) : null}

                <button
                  aria-label={t('tap')}
                  onClick={() => void onMic()}
                  className={`relative grid h-28 w-28 place-items-center rounded-full text-white shadow-xl transition-all active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-royal z-10 ${
                    phase === 'listening'
                      ? 'bg-[#142e70] ring-8 ring-blue-300/70 scale-105'
                      : !isSpeakingPrompt
                        ? 'bg-royal hover:bg-[#142e70] mic-heartbeat'
                        : 'bg-royal/90'
                  }`}
                >
                  <Mic
                    className={`h-12 w-12 relative z-10 transition-transform ${
                      !isSpeakingPrompt && phase !== 'listening' ? 'mic-icon-beat' : ''
                    }`}
                    strokeWidth={2}
                  />
                </button>
              </div>

              <p className="text-base font-extrabold mt-2 text-ink max-w-[280px]">
                {status ||
                  ((UI_STRINGS.tapOrSpeakOp as Record<string, string>)[currentLang] ??
                    'Tap an option above or press mic to speak')}
              </p>

              {phase === 'listening' ? (
                <div className="w-full max-w-xs mt-1">
                  <WaveformVisualizer active={true} label={t('finish')} />
                </div>
              ) : null}

              {live ? (
                <div className="max-w-xs rounded-2xl bg-blue-50 px-4 py-2 border border-blue-200/50 text-royal font-medium text-xs mt-2">
                  "{live}"
                </div>
              ) : null}

              {help ? <p className="max-w-xs text-xs text-muted mt-1.5">{help}</p> : null}
            </div>

            <button
              className="text-xs font-bold text-royal hover:underline pt-1"
              onClick={() => navigate('/history')}
            >
              {t('voice.past')}
            </button>
          </div>
        </main>
      </div>

      {/* Desktop View (md+) - Centered Clean Canvas */}
      <div className="hidden md:flex flex-col min-h-screen w-full bg-slate-50 text-ink">
        {/* Desktop Top Header Bar */}
        <div className="bg-royal text-white py-6 px-10 shadow-md">
          <div className="max-w-4xl mx-auto w-full">
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => navigate('/banks')}
                className="flex items-center gap-2 text-sm font-bold text-white/90 hover:text-white bg-white/10 px-3.5 py-1.5 rounded-full border border-white/20 transition-all"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Banks</span>
              </button>

              <div className="flex items-center gap-4">
                <span className="text-sm font-bold tracking-wider uppercase text-white/90 bg-white/15 px-3 py-1 rounded-full">
                  {(UI_STRINGS.step2of3 as Record<string, string>)[currentLang] ?? 'Step 2 of 3'} • {(UI_STRINGS.chooseOpSub as Record<string, string>)[currentLang] ?? 'Select Operation'}
                </span>

                <button
                  type="button"
                  onClick={() => setOpenLang(true)}
                  className="flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs"
                >
                  <Globe className="h-4 w-4" />
                  <span>{LANG_MAP[currentLang]?.native ?? 'English'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenSpeed(true)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all border active:scale-95 ${
                    speechSpeed !== 1.0
                      ? 'bg-white text-royal border-white shadow-xs'
                      : 'bg-white/15 border-white/25 text-white'
                  }`}
                  title="Playback speed"
                  aria-label="Playback speed"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{formatSpeed(speechSpeed)}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 mb-4" aria-label="Step progress">
              <span className="h-1.5 flex-1 rounded-full bg-white" />
              <span className="h-1.5 flex-1 rounded-full bg-white" />
              <span className="h-1.5 flex-1 rounded-full bg-white/30" />
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight">{bankTitle}</h1>
            <p className="text-sm text-white/80 mt-1">
              {(UI_STRINGS.chooseOpSub as Record<string, string>)[currentLang] ?? 'Choose Deposit or Withdrawal'}
            </p>
          </div>
        </div>

        {/* Desktop Content Area */}
        <div className="max-w-3xl mx-auto w-full my-auto p-8 flex flex-col gap-6">
          {/* Two Operation Option Cards */}
          <div className="grid grid-cols-2 gap-4">
            {(['cash_deposit', 'cash_withdrawal'] as const).map((op) => {
              const data = OP_DATA[op]
              const isSelected = selectedOp === op
              const Icon = data.icon
              return (
                <button
                  key={op}
                  type="button"
                  onClick={() => chooseOp(op)}
                  className={`flex items-center justify-between rounded-2xl p-5 transition-all text-left border ${
                    isSelected
                      ? 'border-2 border-royal bg-blue-50/70 text-royal shadow-md ring-1 ring-royal'
                      : 'border border-slate-200 bg-white text-ink hover:bg-slate-100/60 shadow-xs'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl transition-all ${
                        isSelected
                          ? 'bg-royal text-white shadow-xs'
                          : 'bg-blue-100/80 text-royal'
                      }`}
                    >
                      <Icon className="h-6 w-6" strokeWidth={2.2} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-ink leading-tight">
                        {data.native[currentLang] ?? data.native.en}
                      </h3>
                      <p className="text-xs text-muted font-medium mt-1">
                        {data.desc[currentLang] ?? data.desc.en}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                      isSelected ? 'border-royal bg-royal text-white' : 'border-slate-300'
                    }`}
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} /> : null}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Desktop Voice Control Card */}
          <div className="p-8 bg-white rounded-3xl shadow-xl border border-slate-200/80 flex flex-col items-center text-center">
            {/* Guidance Badge */}
            {isSpeakingPrompt ? (
              <div className="mb-4 flex items-center gap-2 rounded-full bg-blue-100 text-royal px-4 py-1.5 text-xs font-bold border border-blue-200 animate-pulse">
                <Volume2 className="h-4 w-4" />
                <span>
                  {currentLang === 'ta'
                    ? 'வழிகாட்டுதலைக் கேளுங்கள்...'
                    : currentLang === 'hi'
                      ? 'निर्देश सुनें...'
                      : 'Listening to instruction...'}
                </span>
              </div>
            ) : phase !== 'listening' ? (
              <div className="mb-4 flex items-center gap-2 rounded-full bg-royal text-white px-4 py-1.5 text-xs font-bold shadow-md animate-bounce border border-white/30">
                <span className="inline-block h-2 w-2 rounded-full bg-amber-300 animate-ping" />
                <span>
                  {(UI_STRINGS.pressToSpeak as Record<string, string>)[currentLang] ??
                    'Press mic to speak'}
                </span>
              </div>
            ) : null}

            {/* Desktop Mic Button with Heartbeat + Booming Rings */}
            <div className="relative flex items-center justify-center p-6">
              {!isSpeakingPrompt && phase !== 'listening' ? (
                <>
                  <span className="absolute h-36 w-36 rounded-full bg-royal/20 mic-boom-ring-1 pointer-events-none" />
                  <span className="absolute h-36 w-36 rounded-full bg-royal/15 mic-boom-ring-2 pointer-events-none" />
                  <span className="absolute h-36 w-36 rounded-full bg-royal/10 mic-boom-ring-3 pointer-events-none" />
                </>
              ) : null}

              {phase === 'listening' ? (
                <>
                  <span className="absolute h-36 w-36 rounded-full bg-blue-400 animate-ping opacity-40 pointer-events-none" />
                  <span className="absolute h-40 w-40 rounded-full bg-blue-200 animate-pulse opacity-40 pointer-events-none" />
                </>
              ) : null}

              <button
                aria-label={t('tap')}
                onClick={() => void onMic()}
                className={`relative grid h-36 w-36 place-items-center rounded-full text-white shadow-2xl transition-all active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-royal z-10 ${
                  phase === 'listening'
                    ? 'bg-[#142e70] ring-8 ring-blue-300/70 scale-105'
                    : !isSpeakingPrompt
                      ? 'bg-royal hover:bg-[#142e70] mic-heartbeat'
                      : 'bg-royal/90'
                }`}
              >
                <Mic
                  className={`h-16 w-16 relative z-10 transition-transform ${
                    !isSpeakingPrompt && phase !== 'listening' ? 'mic-icon-beat' : ''
                  }`}
                  strokeWidth={2}
                />
              </button>
            </div>

            <p className="text-xl font-extrabold mt-3 text-ink">
              {status ||
                (selectedOp
                  ? currentLang === 'ta'
                    ? 'தொகை மற்றும் கணக்கு எண்ணைப் பேசவும்'
                    : 'Speak amount and account number'
                  : ((UI_STRINGS.tapOrSpeakOp as Record<string, string>)[currentLang] ??
                    'Tap an option above or press mic to speak'))}
            </p>

            {phase === 'listening' ? (
              <div className="w-full max-w-sm mt-3">
                <WaveformVisualizer active={true} label={t('finish')} />
              </div>
            ) : null}

            {live ? (
              <div className="max-w-md w-full rounded-2xl bg-blue-50 px-5 py-3 border border-blue-200/60 text-royal font-medium text-sm mt-3 shadow-xs">
                "{live}"
              </div>
            ) : null}

            {help ? <p className="max-w-sm text-sm text-muted mt-2">{help}</p> : null}

            <button
              className="text-sm font-semibold text-muted hover:text-royal underline mt-4"
              onClick={() => setShowManual((open) => !open)}
            >
              {t('typeInstead')}
            </button>

            {showManual ? (
              <form
                className="flex w-full max-w-md gap-2 mt-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  sendManual()
                }}
              >
                <input
                  value={manual}
                  onChange={(event) => setManual(event.target.value)}
                  placeholder={
                    selectedOp
                      ? currentLang === 'ta'
                        ? 'எ.கா: ₹5000, கணக்கு 123456789'
                        : 'e.g. ₹5000, account 123456789'
                      : t('manualPlaceholder')
                  }
                  className="h-12 min-w-0 flex-1 rounded-xl bg-soft px-4 outline-none border border-line focus:outline focus:outline-2 focus:outline-royal text-sm"
                />
                <button className="h-12 rounded-xl bg-royal px-5 font-bold text-white shadow-xs text-sm">
                  {t('send')}
                </button>
              </form>
            ) : null}

            <button
              className="text-xs font-bold text-royal hover:underline mt-6"
              onClick={() => navigate('/history')}
            >
              {t('voice.past')}
            </button>
          </div>
        </div>
      </div>

      {/* Language Modal */}
      {openLang ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200"
          onClick={() => setOpenLang(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-royal" />
                <h3 className="text-lg font-bold text-ink">Change Language</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpenLang(false)}
                className="rounded-full p-1.5 text-muted hover:bg-slate-100 active:scale-95 transition-all"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-2">
              {Object.entries(LANG_MAP).map(([code, obj]) => {
                const isSelected = currentLang === code
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      stopSpeaking()
                      void i18n.changeLanguage(code)
                      setOpenLang(false)
                      const ask =
                        (VOICE_PROMPTS.askOperation as Record<string, string>)[code] ??
                        VOICE_PROMPTS.askOperation.en
                      void speak(ask, code, speechSpeed)
                    }}
                    className={`flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all active:scale-98 ${
                      isSelected
                        ? 'border-2 border-royal bg-blue-50 text-royal font-bold ring-1 ring-royal'
                        : 'border-slate-200 hover:bg-slate-50 text-ink'
                    }`}
                  >
                    <div>
                      <span className="text-base font-bold block">{obj.native}</span>
                      <span className="text-xs text-muted block">{obj.label}</span>
                    </div>
                    {isSelected ? <Check className="h-5 w-5 text-royal" /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Playback Speed Modal */}
      <SpeedModal
        isOpen={openSpeed}
        onClose={() => setOpenSpeed(false)}
        currentSpeed={speechSpeed}
        onSelect={handleSelectSpeed}
        currentLang={currentLang}
      />
    </>
  )
}
