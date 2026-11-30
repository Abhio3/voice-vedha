import { ArrowLeft, ArrowRight, Globe, Mic, Search, Volume2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { SpeedModal } from '../components/Ui'
import { useSession } from '../context/Session'
import {
  bankCode,
  bankShortName,
  matchBankFromSpeech,
  type Bank,
} from '../features/banking/banks'
import { UI_STRINGS } from '../features/conversation/uiTranslations'
import { VOICE_PROMPTS } from '../features/conversation/voicePrompts'
import { formatSpeed, listen, speak, stopListening, stopSpeaking } from '../services/speech'

const LANG_MAP: Record<string, { native: string; label: string }> = {
  ta: { native: 'தமிழ்', label: 'Tamil' },
  en: { native: 'English', label: 'English' },
  hi: { native: 'हिन्दी', label: 'Hindi' },
  mr: { native: 'मराठी', label: 'Marathi' },
  te: { native: 'తెలుగు', label: 'Telugu' },
}

export function BankSelection() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { banks, selectedIds, setSelected, addCustom, speechSpeed, setSpeechSpeed } = useSession()
  const [query, setQuery] = useState('')
  const [other, setOther] = useState('')
  const [showOther, setShowOther] = useState(false)
  const [hint, setHint] = useState('')
  const [listeningBank, setListeningBank] = useState(false)
  const [isSpeakingPrompt, setIsSpeakingPrompt] = useState(false)
  const [openLang, setOpenLang] = useState(false)
  const [openSpeed, setOpenSpeed] = useState(false)
  const initialPromptActiveRef = useRef(true)
  const isSpeakingGuidanceRef = useRef(false)

  const currentLang = i18n.language.slice(0, 2)
  const currentLangObj = LANG_MAP[currentLang] || LANG_MAP.en

  function handleSelectSpeed(newSpeed: number) {
    initialPromptActiveRef.current = false
    stopSpeaking()
    setIsSpeakingPrompt(false)
    setSpeechSpeed(newSpeed)
    setOpenSpeed(false)
    const ask =
      (VOICE_PROMPTS.askBank as Record<string, string>)[currentLang] ??
      VOICE_PROMPTS.askBank.en
    setIsSpeakingPrompt(true)
    void speak(ask, currentLang, newSpeed).finally(() => {
      setIsSpeakingPrompt(false)
    })
  }

  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const recRef = useRef<{ stop: () => void } | null>(null)

  function handleTouchStart(e: React.TouchEvent) {
    const touch = e.touches[0]
    if (touch.clientX < 60) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY }
    } else {
      touchStartRef.current = null
    }
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (!touchStartRef.current) return
    const touch = e.changedTouches[0]
    const deltaX = touch.clientX - touchStartRef.current.x
    const deltaY = Math.abs(touch.clientY - touchStartRef.current.y)
    if (deltaX > 60 && deltaY < 80) {
      navigate('/language')
    }
    touchStartRef.current = null
  }

  // Speak prompt first with speaking waves, THEN start listening (prevents microphone from capturing its own audio)
  useEffect(() => {
    let unmounted = false
    initialPromptActiveRef.current = true
    const timer = setTimeout(async () => {
      if (unmounted || !initialPromptActiveRef.current) return
      setIsSpeakingPrompt(true)
      const ask =
        (VOICE_PROMPTS.askBank as Record<string, string>)[currentLang] ??
        VOICE_PROMPTS.askBank.en
      await speak(ask, currentLang, speechSpeed)
      if (unmounted || !initialPromptActiveRef.current) return
      setIsSpeakingPrompt(false)
      toggleVoiceListening()
    }, 450)
    return () => {
      unmounted = true
      initialPromptActiveRef.current = false
      clearTimeout(timer)
      recRef.current?.stop()
      recRef.current = null
      stopSpeaking()
    }
  }, [currentLang, speechSpeed])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return banks
    const matched = matchBankFromSpeech(q, banks)
    if (matched) return banks
    const filtered = banks.filter(
      (bank) =>
        bank.name.toLowerCase().includes(q) ||
        bank.match.some((m) => m.toLowerCase().includes(q)),
    )
    return filtered.length > 0 ? filtered : banks
  }, [banks, query])

  function selectBank(id: string, speakGuidance = false) {
    initialPromptActiveRef.current = false
    setSelected([id])
    setHint('')
    if (speakGuidance) {
      if (recRef.current) {
        try {
          recRef.current.stop()
        } catch {}
        recRef.current = null
      }
      stopListening()
      setListeningBank(false)
      stopSpeaking()
      setIsSpeakingPrompt(true)
      isSpeakingGuidanceRef.current = true

      const bank = banks.find((b) => b.id === id)
      const bName = bank ? (bank.short || bank.name) : ''
      const promptTemplate =
        (VOICE_PROMPTS.bankSelectedGuidance as Record<string, string>)[currentLang] ??
        VOICE_PROMPTS.bankSelectedGuidance.en
      const promptText = promptTemplate.replace('{bank}', bName)
      void speak(promptText, currentLang, speechSpeed).finally(() => {
        setIsSpeakingPrompt(false)
        isSpeakingGuidanceRef.current = false
      })
    }
  }

  function go() {
    stopSpeaking()
    setIsSpeakingPrompt(false)
    if (!selectedIds.length && !other.trim()) {
      if (banks.length > 0) {
        setSelected([banks[0].id])
        navigate('/speak')
        return
      }
      setHint(t('banks.needOne'))
      return
    }
    if (other.trim()) {
      const addedId = addCustom(other.trim())
      setSelected([addedId])
    }
    navigate('/speak')
  }

  function toggleVoiceListening() {
    if (isSpeakingGuidanceRef.current) return
    stopSpeaking()
    setIsSpeakingPrompt(false)
    stopListening()
    if (listeningBank) {
      recRef.current?.stop()
      recRef.current = null
      setListeningBank(false)
      return
    }
    setListeningBank(true)
    const rec = listen(
      {
        onPartial: (text) => {
          const matched = matchBankFromSpeech(text, banks)
          if (matched) {
            setQuery(bankShortName(matched))
            selectBank(matched.id, true)
          } else {
            setQuery(text)
          }
        },
        onFinal: (text) => {
          setListeningBank(false)
          recRef.current = null
          const matched = matchBankFromSpeech(text, banks)
          if (matched) {
            selectBank(matched.id, true)
            setQuery(bankShortName(matched))
          } else {
            setQuery(text)
          }
        },
        onError: () => {
          setListeningBank(false)
          recRef.current = null
        },
        onEnd: () => {
          setListeningBank(false)
          recRef.current = null
        },
      },
      i18n.language,
    )
    recRef.current = rec
  }

  function startVoiceSearch() {
    stopSpeaking()
    setIsSpeakingPrompt(false)
    stopListening()
    if (recRef.current) {
      try {
        recRef.current.stop()
      } catch {}
      recRef.current = null
    }
    setQuery('')
    setListeningBank(true)
    const rec = listen(
      {
        onPartial: (text) => {
          const matched = matchBankFromSpeech(text, banks)
          if (matched) {
            setQuery(bankShortName(matched))
            selectBank(matched.id, true)
          } else {
            setQuery(text)
          }
        },
        onFinal: (text) => {
          setListeningBank(false)
          recRef.current = null
          const matched = matchBankFromSpeech(text, banks)
          if (matched) {
            selectBank(matched.id, true)
            setQuery(bankShortName(matched))
          } else {
            setQuery(text)
          }
        },
        onError: () => {
          setListeningBank(false)
          recRef.current = null
        },
        onEnd: () => {
          setListeningBank(false)
          recRef.current = null
        },
      },
      i18n.language,
    )
    recRef.current = rec
  }

  const selectedBankObj = selectedIds.length
    ? banks.find((b) => b.id === selectedIds[0])
    : null

  const wavesActive = isSpeakingPrompt || listeningBank

  return (
    <>
      {/* Mobile View (< md) - Perfectly Fitted 100dvh Non-Scrollable View */}
      <div className="md:hidden">
        <main
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="mx-auto flex h-dvh max-h-dvh w-full flex-col bg-royal text-ink select-none overflow-hidden"
        >
          {/* Top Royal Blue Section */}
          <div className="pt-3 pb-2 px-4 sm:px-5 text-white flex flex-col shrink-0">
            {/* Header bar */}
            <div className="flex items-center justify-between gap-1.5 flex-nowrap">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => navigate('/language')}
                  aria-label="Back"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 border border-white/20 text-white active:scale-95 transition-all shadow-xs shrink-0"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>

                <span className="text-sm font-extrabold tracking-wide text-white whitespace-nowrap">
                  {(UI_STRINGS.step1of3 as Record<string, string>)[currentLang] ?? UI_STRINGS.step1of3.en}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setOpenLang(true)}
                  className="flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{currentLangObj.native}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenSpeed(true)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition-all border active:scale-95 ${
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
            <div className="flex items-center gap-2 mt-2" aria-label="Step progress">
              <span className="h-1 flex-1 rounded-full bg-white" />
              <span className="h-1 flex-1 rounded-full bg-white/30" />
              <span className="h-1 flex-1 rounded-full bg-white/30" />
            </div>

            {/* Title & Subtitle (Localized) */}
            {/* Title & Subtitle (Localized) */}
            <div className="mt-2 mb-0.5 text-center sm:text-left">
              <h1 className="text-2xl font-extrabold text-white tracking-tight leading-tight">
                {(UI_STRINGS.whichBank as Record<string, string>)[currentLang] ?? UI_STRINGS.whichBank.en}
              </h1>
              <p className="text-xs font-medium text-white/80 mt-0.5">
                {(UI_STRINGS.whichBankSub as Record<string, string>)[currentLang] ?? UI_STRINGS.whichBankSub.en}
              </p>
            </div>

            {/* Microphone Circle & Below Waves (Voice speaking/listening effect) */}
            <div className="flex flex-col items-center text-center mt-2.5 mb-2 shrink-0">
              <button
                type="button"
                onClick={toggleVoiceListening}
                aria-label="Speak your bank"
                className={`relative flex h-16 w-16 items-center justify-center rounded-full bg-white text-royal shadow-xl transition-all active:scale-95 ${
                  wavesActive ? 'ring-6 ring-blue-300/40 animate-pulse' : ''
                }`}
              >
                {listeningBank ? (
                  <span className="absolute inset-0 rounded-full bg-royal animate-ping opacity-25" />
                ) : null}
                <Mic className="h-8 w-8 text-royal" strokeWidth={2.2} />
              </button>

              {/* Dynamic Soundwaves with breathing room */}
              <div className="flex items-center justify-center gap-1.5 h-4.5 mt-2.5 mb-1.5" aria-hidden>
                {[8, 16, 22, 14, 26, 18, 20, 14, 8].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full bg-white/80 transition-all ${
                      wavesActive ? 'animate-pulse' : 'opacity-50'
                    }`}
                    style={{
                      height: `${wavesActive ? h : 4}px`,
                      animationDelay: `${i * 0.08}s`,
                      animationDuration: '0.8s',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Search Box - Lively speech capture or user typing */}
            <div className="relative flex h-11 w-full items-center rounded-2xl bg-white px-3.5 shadow-md shrink-0 mb-1">
              <button
                type="button"
                onClick={startVoiceSearch}
                aria-label="Toggle voice search"
                className={`flex h-7 w-7 items-center justify-center rounded-full text-white mr-2.5 shrink-0 transition-all ${
                  listeningBank ? 'bg-red-600 animate-pulse' : 'bg-royal active:scale-95'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  const matched = matchBankFromSpeech(e.target.value, banks)
                  if (matched) selectBank(matched.id, true)
                }}
                placeholder={
                  listeningBank
                    ? 'Listening...'
                    : (UI_STRINGS.searchPlaceholder as Record<string, string>)[currentLang] ??
                      UI_STRINGS.searchPlaceholder.en
                }
                className="h-full flex-1 bg-transparent text-xs font-semibold text-ink outline-none placeholder:text-muted/60"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs font-bold text-muted hover:text-ink ml-1"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {/* Bottom White Sheet Card */}
          <div className="flex-1 rounded-t-[32px] bg-white px-5 pt-3.5 pb-4 shadow-2xl flex flex-col justify-between overflow-hidden min-h-0">
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted block mb-1.5 shrink-0">
                {(UI_STRINGS.orTapToChoose as Record<string, string>)[currentLang] ?? UI_STRINGS.orTapToChoose.en}
              </span>

              {/* 3-Column Bank Grid (All 11 Banks Available) */}
              <div className="overflow-y-auto flex-1 min-h-0 pr-1">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Available banks">
                  {visible.map((bank) => {
                    const isSelected = selectedIds.includes(bank.id)
                    return (
                      <button
                        key={bank.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => selectBank(bank.id, true)}
                        className={`flex flex-col items-center justify-center p-2 rounded-2xl border transition-all text-center min-h-[64px] ${
                          isSelected
                            ? 'border-2 border-royal bg-blue-50/70 text-royal shadow-sm ring-1 ring-royal'
                            : 'border border-slate-200 bg-white text-ink hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`flex h-7 w-10 items-center justify-center rounded-xl font-extrabold text-xs mb-1 transition-all ${
                            isSelected
                              ? 'bg-royal text-white shadow-xs'
                              : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                          }`}
                        >
                          {bankCode(bank)}
                        </div>
                        <span className={`text-[11px] font-bold truncate max-w-full leading-tight ${isSelected ? 'text-royal font-extrabold' : 'text-slate-700'}`}>
                          {bankShortName(bank)}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* + Add another bank link */}
                <div className="mt-2">
                  {!showOther ? (
                    <button
                      type="button"
                      onClick={() => setShowOther(true)}
                      className="text-xs font-bold text-royal hover:underline py-0.5"
                    >
                      {(UI_STRINGS.addAnotherBank as Record<string, string>)[currentLang] ?? UI_STRINGS.addAnotherBank.en}
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-line bg-soft/50 p-2.5 mt-1">
                      <span className="text-xs font-bold text-ink block mb-1">Add another bank</span>
                      <div className="flex gap-2">
                        <input
                          value={other}
                          onChange={(e) => setOther(e.target.value)}
                          placeholder="Enter bank name"
                          className="h-8 min-w-0 flex-1 rounded-xl bg-white px-3 text-xs border border-line outline-none focus:outline-royal"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!other.trim()) return
                            const newId = addCustom(other.trim())
                            setSelected([newId])
                            setOther('')
                            setShowOther(false)
                          }}
                          className="h-8 rounded-xl bg-royal px-3 text-xs font-bold text-white shadow-xs"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {hint ? <p className="mt-2 text-xs font-bold text-danger">{hint}</p> : null}
              </div>
            </div>

            {/* Selected Bank Display & Action Button */}
            <div className="pt-2 flex flex-col shrink-0">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5 px-1">
                <span className="text-muted">
                  {(UI_STRINGS.selectedBank as Record<string, string>)[currentLang] ?? UI_STRINGS.selectedBank.en}
                </span>
                <span className="text-royal font-extrabold truncate max-w-[200px]">
                  {selectedBankObj ? selectedBankObj.name : '—'}
                </span>
              </div>

              <button
                type="button"
                disabled={!selectedIds.length && !other.trim()}
                onClick={go}
                className={`flex h-12 w-full items-center justify-center gap-2 rounded-full text-base font-bold transition-all ${
                  selectedIds.length || other.trim()
                    ? 'bg-royal text-white shadow-md active:scale-[0.99] hover:bg-[#142e70]'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                <span>{(UI_STRINGS.continueToSpeak as Record<string, string>)[currentLang] ?? UI_STRINGS.continueToSpeak.en}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </main>
      </div>

      {/* Desktop View (md+) - Full Width Dashboard Experience */}
      <div className="hidden md:flex flex-col min-h-screen w-full bg-slate-50 text-ink">
        {/* Top Royal Blue Desktop Bar */}
        <div className="bg-royal text-white py-8 px-10 shadow-md">
          <div className="max-w-5xl mx-auto w-full">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/language')}
                  className="flex items-center gap-2 text-sm font-bold text-white/90 hover:text-white bg-white/10 px-3.5 py-1.5 rounded-full border border-white/20 transition-all"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Language</span>
                </button>

                <span className="text-sm font-bold tracking-wider uppercase text-white/90 bg-white/15 px-3 py-1 rounded-full">
                  {(UI_STRINGS.step1of3 as Record<string, string>)[currentLang] ?? UI_STRINGS.step1of3.en} • {(UI_STRINGS.whichBank as Record<string, string>)[currentLang] ?? UI_STRINGS.whichBank.en}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setOpenLang(true)}
                  className="flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs active:scale-95"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{currentLangObj.native}</span>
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

            <div className="flex items-center gap-2 mb-6" aria-label="Step progress">
              <span className="h-1.5 flex-1 rounded-full bg-white" />
              <span className="h-1.5 flex-1 rounded-full bg-white/30" />
              <span className="h-1.5 flex-1 rounded-full bg-white/30" />
            </div>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-extrabold tracking-tight">
                  {(UI_STRINGS.whichBank as Record<string, string>)[currentLang] ?? UI_STRINGS.whichBank.en}
                </h1>
                <p className="text-base text-white/80 mt-1">
                  {(UI_STRINGS.whichBankSub as Record<string, string>)[currentLang] ?? UI_STRINGS.whichBankSub.en}
                </p>
              </div>

              {/* Desktop Voice Search & Type Input */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggleVoiceListening}
                  className={`flex items-center gap-2.5 px-4 py-2.5 rounded-full text-white font-bold transition-all shadow-md ${
                    listeningBank ? 'bg-red-600 animate-pulse' : 'bg-white/20 hover:bg-white/30 border border-white/30'
                  }`}
                >
                  <Mic className="h-4 w-4" />
                  <span className="text-xs">{listeningBank ? 'Listening...' : 'Speak Bank'}</span>
                </button>

                <div className="relative flex h-11 w-64 items-center rounded-xl bg-white px-3 shadow-md">
                  <Search className="h-4 w-4 text-muted mr-2" />
                  <input
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      const matched = matchBankFromSpeech(e.target.value, banks)
                      if (matched) selectBank(matched.id, true)
                    }}
                    placeholder="Search bank name..."
                    className="h-full flex-1 bg-transparent text-xs font-semibold text-ink outline-none placeholder:text-muted/60"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Bank Grid Cards */}
        <div className="max-w-5xl mx-auto w-full p-8 flex-1 flex flex-col justify-between">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-muted block mb-4">
              {(UI_STRINGS.orTapToChoose as Record<string, string>)[currentLang] ?? UI_STRINGS.orTapToChoose.en}
            </span>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" role="radiogroup" aria-label="Banks">
              {visible.map((bank: Bank) => {
                const isSelected = selectedIds.includes(bank.id)
                return (
                  <button
                    key={bank.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => selectBank(bank.id, true)}
                    className={`flex items-center justify-between rounded-2xl p-4 transition-all text-left border ${
                      isSelected
                        ? 'border-2 border-royal bg-blue-50/70 text-royal shadow-sm ring-1 ring-royal'
                        : 'border border-slate-200 bg-white text-ink hover:bg-slate-100/60 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-10 w-11 shrink-0 items-center justify-center rounded-xl font-extrabold text-xs tracking-wider transition-all ${
                          isSelected
                            ? 'bg-royal text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                        }`}
                      >
                        {bankCode(bank)}
                      </div>
                      <span className={`text-sm font-bold truncate ${isSelected ? 'text-royal font-extrabold' : 'text-ink'}`}>
                        {bank.name}
                      </span>
                    </div>

                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all ml-2 ${
                        isSelected ? 'border-royal' : 'border-slate-300'
                      }`}
                    >
                      {isSelected ? <span className="h-2.5 w-2.5 rounded-full bg-royal" /> : null}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="pt-8 flex items-center justify-between border-t border-slate-200 mt-8">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-muted">
                {(UI_STRINGS.selectedBank as Record<string, string>)[currentLang] ?? UI_STRINGS.selectedBank.en}:
              </span>
              <span className="text-base font-bold text-royal">
                {selectedBankObj ? selectedBankObj.name : '—'}
              </span>
            </div>

            <button
              type="button"
              disabled={!selectedIds.length && !other.trim()}
              onClick={go}
              className={`flex items-center gap-2 rounded-full px-8 py-3.5 text-base font-bold transition-all ${
                selectedIds.length || other.trim()
                  ? 'bg-royal text-white shadow-md active:scale-95 hover:bg-[#142e70]'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
              }`}
            >
              <span>{(UI_STRINGS.continueToSpeak as Record<string, string>)[currentLang] ?? UI_STRINGS.continueToSpeak.en}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Language Modal */}
      {openLang ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-ink">Change Language</h3>
              <button
                type="button"
                onClick={() => setOpenLang(false)}
                className="rounded-full p-1.5 text-muted hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-2">
              {Object.entries(LANG_MAP).map(([code, obj]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    void i18n.changeLanguage(code)
                    setOpenLang(false)
                  }}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border text-left ${
                    currentLang === code
                      ? 'border-2 border-royal bg-blue-50 text-royal font-bold'
                      : 'border-slate-200 hover:bg-slate-50 text-ink'
                  }`}
                >
                  <span>{obj.native}</span>
                  <span className="text-xs text-muted">({obj.label})</span>
                </button>
              ))}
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
