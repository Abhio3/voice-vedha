import { ArrowLeft, ArrowRight, Mic, ShieldCheck, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { SpeedModal } from '../components/Ui'
import { useSession } from '../context/Session'
import { UI_STRINGS } from '../features/conversation/uiTranslations'
import { VOICE_PROMPTS } from '../features/conversation/voicePrompts'
import { formatSpeed, speak, stopSpeaking } from '../services/speech'

const LANGS = [
  { code: 'ta', native: 'தமிழ்', label: 'Tamil' },
  { code: 'en', native: 'English', label: 'Indian English' },
  { code: 'hi', native: 'हिन्दी', label: 'Hindi' },
  { code: 'mr', native: 'मराठी', label: 'Marathi' },
  { code: 'te', native: 'తెలుగు', label: 'Telugu' },
] as const

export function Welcome() {
  const { i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const isLanguageRoute = location.pathname === '/language'
  const [slideProgress, setSlideProgress] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [selectedLang, setSelectedLang] = useState<string | null>(null)
  const [openSpeed, setOpenSpeed] = useState(false)

  const activeLang = selectedLang ?? 'en'
  const { speechSpeed, setSpeechSpeed, setSelected } = useSession()

  function handleSelectSpeed(newSpeed: number) {
    stopSpeaking()
    setSpeechSpeed(newSpeed)
    setOpenSpeed(false)
    if (selectedLang) {
      const prompt =
        (VOICE_PROMPTS.langSelect as Record<string, string>)[selectedLang] ??
        VOICE_PROMPTS.langSelect.en
      void speak(prompt, selectedLang, newSpeed)
    }
  }

  function handleSelectLanguage(code: string) {
    stopSpeaking()
    setSelectedLang(code)
    void i18n.changeLanguage(code)
    const prompt =
      (VOICE_PROMPTS.langSelect as Record<string, string>)[code] ??
      VOICE_PROMPTS.langSelect.en
    void speak(prompt, code, speechSpeed)
  }

  function handleContinue() {
    if (!selectedLang) return
    stopSpeaking()
    setSelected([])
    navigate('/banks')
  }

  function onTouchStart() {
    setDragging(true)
  }

  function onTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (!dragging) return
    const rect = e.currentTarget.getBoundingClientRect()
    const touchX = e.touches[0].clientX - rect.left
    const max = rect.width - 56
    const prog = Math.max(0, Math.min(1, touchX / max))
    setSlideProgress(prog)
  }

  function onTouchEnd() {
    setDragging(false)
    if (slideProgress > 0.4) {
      setSlideProgress(1)
      setTimeout(() => navigate('/language'), 150)
    } else {
      setSlideProgress(0)
    }
  }

  function handleDirectSlide() {
    setSlideProgress(1)
    setTimeout(() => navigate('/language'), 180)
  }

  // --- SCREEN 1: SPLASH LANDING PAGE (Image 3 - Mobile) ---
  if (!isLanguageRoute) {
    return (
      <>
        {/* Mobile View (< md) */}
        <div className="md:hidden">
          <main className="mx-auto flex min-h-dvh w-full flex-col justify-between bg-royal text-white px-6 py-6 select-none">
            {/* Top-left 100% private badge */}
            <div className="flex items-center gap-2 self-start rounded-full bg-white/15 px-3.5 py-1.5 backdrop-blur-xs border border-white/25">
              <ShieldCheck className="h-4 w-4 text-white" strokeWidth={2.2} />
              <span className="text-sm font-bold tracking-tight text-white">100% private</span>
            </div>

            {/* Center hero element */}
            <div className="flex flex-col items-center text-center my-auto py-6">
              <div className="flex h-26 w-26 items-center justify-center rounded-full bg-white text-royal shadow-xl mb-5">
                <Mic className="h-13 w-13 text-royal" strokeWidth={2.2} />
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">Voice Vedha</h1>
              <p className="text-base font-medium text-white/90 max-w-[260px] leading-snug">
                Banking forms, just by speaking.
              </p>

              {/* Soundwave Bars */}
              <div className="flex items-center justify-center gap-1.5 h-10 mt-5" aria-hidden>
                {[14, 24, 36, 20, 42, 28, 38, 24, 30, 18, 12].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-white/60 animate-pulse"
                    style={{
                      height: `${h}px`,
                      animationDelay: `${i * 0.09}s`,
                      animationDuration: '1s',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Bottom slider area */}
            <div className="flex flex-col items-center gap-3 pb-2">
              <div
                onClick={handleDirectSlide}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                className="relative flex h-16 w-full items-center justify-between rounded-full bg-white/15 border border-white/20 px-2 cursor-pointer backdrop-blur-sm overflow-hidden"
              >
                <div
                  className="absolute left-0 top-0 bottom-0 bg-white/20 rounded-full transition-all"
                  style={{ width: `${Math.max(16, slideProgress * 100)}%` }}
                />
                <div
                  className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-royal shadow-lg transition-transform duration-100 ease-out"
                  style={{ transform: `translateX(${slideProgress * 260}px)` }}
                >
                  <ArrowRight className="h-5 w-5 text-royal" strokeWidth={2.5} />
                </div>
                <span className="absolute inset-0 flex items-center justify-center text-base font-bold text-white tracking-wide pointer-events-none">
                  Slide to begin
                </span>
              </div>
              <p className="text-xs text-white/80 font-medium tracking-wide">
                தமிழ் • English • हिन्दी • मराठी • తెలుగు
              </p>
            </div>
          </main>
        </div>

        {/* Desktop View (md+) - Full Width 2-Column Experience */}
        <div className="hidden md:flex min-h-screen w-full flex-row">
          {/* Left Hero Column */}
          <div className="w-5/12 lg:w-1/2 bg-royal text-white p-12 lg:p-16 flex flex-col justify-between">
            <div className="flex items-center gap-2 self-start rounded-full bg-white/15 px-4 py-2 backdrop-blur-xs border border-white/25">
              <ShieldCheck className="h-4 w-4 text-white" strokeWidth={2.2} />
              <span className="text-sm font-bold tracking-tight text-white">100% private</span>
            </div>

            <div className="my-auto py-8 flex flex-col items-center text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white text-royal shadow-2xl mb-6">
                <Mic className="h-12 w-12 text-royal" strokeWidth={2.2} />
              </div>

              <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-white mb-3">Voice Vedha</h1>
              <p className="text-xl text-white/90 font-medium max-w-md leading-relaxed mb-6">
                Banking forms, just by speaking.
              </p>

              {/* Desktop Soundwave */}
              <div className="flex items-center justify-center gap-2 h-10 mb-6" aria-hidden>
                {[14, 24, 38, 22, 44, 28, 40, 26, 32, 18, 28, 14].map((h, i) => (
                  <span
                    key={i}
                    className="w-1.5 rounded-full bg-white/60 animate-pulse"
                    style={{
                      height: `${h}px`,
                      animationDelay: `${i * 0.08}s`,
                      animationDuration: '1s',
                    }}
                  />
                ))}
              </div>
            </div>

            <p className="text-sm text-white/80 font-medium text-center">
              தமிழ் • English • हिन्दी • मराठी • తెలుగు
            </p>
          </div>

          {/* Right Language Selection Column */}
          <div className="w-7/12 lg:w-1/2 bg-slate-50 p-12 lg:p-16 flex flex-col justify-center">
            <div className="max-w-md mx-auto w-full">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-royal bg-blue-50 border border-blue-200/60 px-3.5 py-1 rounded-full inline-block">
                  {(UI_STRINGS.gettingStarted as Record<string, string>)[activeLang] ?? 'Getting Started'}
                </span>
                {selectedLang ? (
                  <button
                    type="button"
                    onClick={() => setOpenSpeed(true)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-xs active:scale-95 transition-all animate-in fade-in zoom-in-95 duration-200 ${
                      speechSpeed !== 1.0
                        ? 'bg-royal text-white border border-royal font-extrabold'
                        : 'bg-white border border-slate-200 text-ink hover:bg-slate-50'
                    }`}
                    aria-label="Adjust voice playback speed"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{formatSpeed(speechSpeed)}</span>
                  </button>
                ) : null}
              </div>
              <h2 className="text-3xl font-extrabold text-ink mb-2">
                {(UI_STRINGS.chooseLang as Record<string, string>)[activeLang] ?? 'Choose your language'}
              </h2>
              <p className="text-sm text-muted mb-6">
                {(UI_STRINGS.chooseLangSub as Record<string, string>)[activeLang] ?? 'Select your preferred language for interface and voice assistance:'}
              </p>

              <div className="grid gap-3 mb-6" role="radiogroup" aria-label="Language options">
                {LANGS.map(({ code, native, label }) => {
                  const selected = selectedLang === code
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleSelectLanguage(code)}
                      className={`flex items-center justify-between w-full h-16 rounded-2xl px-5 transition-all text-left border ${
                        selected
                          ? 'border-2 border-royal bg-blue-50/60 text-royal shadow-sm ring-1 ring-royal'
                          : 'border border-slate-200 bg-white text-ink hover:bg-slate-100/60'
                      }`}
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-xl font-bold">{native}</span>
                        <span className="text-sm text-muted font-medium">({label})</span>
                      </div>
                      <div
                        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all ${
                          selected ? 'border-royal' : 'border-slate-300'
                        }`}
                      >
                        {selected ? <span className="h-3 w-3 rounded-full bg-royal" /> : null}
                      </div>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                disabled={!selectedLang}
                onClick={handleContinue}
                className={`flex h-15 w-full items-center justify-center gap-2 rounded-full text-lg font-bold transition-all ${
                  selectedLang
                    ? 'bg-royal text-white shadow-lg active:scale-[0.99] hover:bg-[#142e70]'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                <span>{(UI_STRINGS.continueToSelectBank as Record<string, string>)[activeLang] ?? 'Continue to Select Bank →'}</span>
                <ArrowRight className="h-5 w-5" />
              </button>

              <p className="text-center text-xs text-muted mt-4">
                {(UI_STRINGS.noPinNeeded as Record<string, string>)[activeLang] ?? 'No PIN or password needed • 100% private'}
              </p>
            </div>
          </div>
        </div>

        <SpeedModal
          isOpen={openSpeed}
          onClose={() => setOpenSpeed(false)}
          currentSpeed={speechSpeed}
          onSelect={handleSelectSpeed}
          currentLang={activeLang}
        />
      </>
    )
  }

  // --- SCREEN 2: LANGUAGE SELECTION SCREEN (Image 1 - Mobile) ---
  return (
    <>
      {/* Mobile View (< md) */}
      <div className="md:hidden">
        <main className="mx-auto flex h-dvh max-h-dvh w-full flex-col bg-royal text-ink overflow-hidden select-none">
          {/* Top Royal Blue Header */}
          <div className="flex flex-col items-center pt-4 pb-3 px-5 text-white text-center shrink-0">
            <div className="flex items-center justify-between w-full">
              <button
                type="button"
                onClick={() => navigate('/')}
                aria-label="Back to splash"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 border border-white/20 text-white active:scale-95 transition-all shadow-xs"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              {selectedLang ? (
                <button
                  type="button"
                  onClick={() => setOpenSpeed(true)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-xs active:scale-95 transition-all animate-in fade-in zoom-in-95 duration-200 ${
                    speechSpeed !== 1.0
                      ? 'bg-white text-royal border border-white font-extrabold'
                      : 'bg-white/15 border border-white/25 text-white'
                  }`}
                  aria-label="Adjust voice playback speed"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{formatSpeed(speechSpeed)}</span>
                </button>
              ) : null}
            </div>

            <div className="flex h-18 w-18 items-center justify-center rounded-full bg-white text-royal shadow-lg mt-1 mb-2">
              <Mic className="h-9 w-9 text-royal" strokeWidth={2.2} />
            </div>

            <h2 className="text-lg font-extrabold text-white leading-tight max-w-[260px]">
              Banking forms, just by speaking.
            </h2>
          </div>

          {/* Bottom Sheet Card */}
          <div className="flex-1 rounded-t-[34px] bg-white px-5 pt-5 pb-5 shadow-2xl flex flex-col justify-between overflow-hidden">
            <div className="flex-1 flex flex-col min-h-0">
              <h3 className="text-xl font-extrabold text-ink mb-3 shrink-0">
                {(UI_STRINGS.chooseLang as Record<string, string>)[activeLang] ?? UI_STRINGS.chooseLang.en}
              </h3>

              <div className="flex-1 flex flex-col justify-between gap-2.5 pb-2 min-h-0" role="radiogroup" aria-label="Choose your language">
                {LANGS.map(({ code, native, label }) => {
                  const selected = selectedLang === code
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleSelectLanguage(code)}
                      className={`flex flex-1 min-h-[48px] max-h-[62px] items-center justify-between w-full rounded-2xl px-5 transition-all text-left border ${
                        selected
                          ? 'border-2 border-royal bg-blue-50/40 text-royal'
                          : 'border border-slate-200 bg-white text-ink hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-lg font-bold">{native}</span>
                        <span className="text-xs text-muted font-medium">{label}</span>
                      </div>
                      <div
                        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all shrink-0 ${
                          selected ? 'border-royal' : 'border-slate-300'
                        }`}
                      >
                        {selected ? <span className="h-3 w-3 rounded-full bg-royal" /> : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-col items-center shrink-0">
              <p className="text-xs font-semibold text-muted mb-2.5">
                {(UI_STRINGS.pickSpeakPrint as Record<string, string>)[activeLang] ?? UI_STRINGS.pickSpeakPrint.en}
              </p>

              <button
                type="button"
                disabled={!selectedLang}
                onClick={handleContinue}
                className={`flex h-14 w-full items-center justify-center gap-2 rounded-full text-base font-bold shadow-md transition-all ${
                  selectedLang
                    ? 'bg-royal text-white active:scale-[0.99] hover:bg-[#142e70]'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                <span>{(UI_STRINGS.continue as Record<string, string>)[activeLang] ?? UI_STRINGS.continue.en}</span>
              </button>
            </div>
          </div>
        </main>
      </div>

      {/* Desktop View (md+) - Directly shows the full 2-Column Experience */}
      <div className="hidden md:flex min-h-screen w-full flex-row">
        <div className="w-5/12 lg:w-1/2 bg-royal text-white p-12 lg:p-16 flex flex-col justify-between">
          <div className="flex items-center gap-2 self-start rounded-full bg-white/15 px-4 py-2 backdrop-blur-xs border border-white/25">
            <ShieldCheck className="h-4 w-4 text-white" strokeWidth={2.2} />
            <span className="text-sm font-bold tracking-tight text-white">100% private</span>
          </div>

          <div className="my-auto py-8 flex flex-col items-center text-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white text-royal shadow-2xl mb-6">
              <Mic className="h-12 w-12 text-royal" strokeWidth={2.2} />
            </div>

            <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-white mb-3">Voice Vedha</h1>
            <p className="text-xl text-white/90 font-medium max-w-md leading-relaxed mb-6">
              Banking forms, just by speaking.
            </p>

            {/* Desktop Soundwave */}
            <div className="flex items-center justify-center gap-2 h-10 mb-6" aria-hidden>
              {[14, 24, 38, 22, 44, 28, 40, 26, 32, 18, 28, 14].map((h, i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-white/60 animate-pulse"
                  style={{
                    height: `${h}px`,
                    animationDelay: `${i * 0.08}s`,
                    animationDuration: '1s',
                  }}
                />
              ))}
            </div>
          </div>

          <p className="text-sm text-white/80 font-medium text-center">
            தமிழ் • English • हिन्दी • मराठी • తెలుగు
          </p>
        </div>

        <div className="w-7/12 lg:w-1/2 bg-slate-50 p-12 lg:p-16 flex flex-col justify-center">
          <div className="max-w-md mx-auto w-full">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-royal bg-blue-50 border border-blue-200/60 px-3.5 py-1 rounded-full inline-block">
                {(UI_STRINGS.gettingStarted as Record<string, string>)[activeLang] ?? 'Getting Started'}
              </span>
              {selectedLang ? (
                <button
                  type="button"
                  onClick={() => setOpenSpeed(true)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-xs active:scale-95 transition-all animate-in fade-in zoom-in-95 duration-200 ${
                    speechSpeed !== 1.0
                      ? 'bg-royal text-white border border-royal font-extrabold'
                      : 'bg-white border border-slate-200 text-ink hover:bg-slate-50'
                  }`}
                  aria-label="Adjust voice playback speed"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{formatSpeed(speechSpeed)}</span>
                </button>
              ) : null}
            </div>
            <h2 className="text-3xl font-extrabold text-ink mb-2">
              {(UI_STRINGS.chooseLang as Record<string, string>)[activeLang] ?? UI_STRINGS.chooseLang.en}
            </h2>
            <p className="text-sm text-muted mb-6">
              {(UI_STRINGS.chooseLangSub as Record<string, string>)[activeLang] ?? UI_STRINGS.chooseLangSub.en}
            </p>

            <div className="grid gap-3 mb-6" role="radiogroup" aria-label="Language options">
              {LANGS.map(({ code, native, label }) => {
                const selected = selectedLang === code
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleSelectLanguage(code)}
                    className={`flex items-center justify-between w-full h-16 rounded-2xl px-5 transition-all text-left border ${
                      selected
                        ? 'border-2 border-royal bg-blue-50/60 text-royal shadow-sm ring-1 ring-royal'
                        : 'border border-slate-200 bg-white text-ink hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-xl font-bold">{native}</span>
                      <span className="text-sm text-muted font-medium">({label})</span>
                    </div>
                    <div
                      className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all ${
                        selected ? 'border-royal' : 'border-slate-300'
                      }`}
                    >
                      {selected ? <span className="h-3 w-3 rounded-full bg-royal" /> : null}
                    </div>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              disabled={!selectedLang}
              onClick={handleContinue}
              className={`flex h-15 w-full items-center justify-center gap-2 rounded-full text-lg font-bold transition-all ${
                selectedLang
                  ? 'bg-royal text-white shadow-lg active:scale-[0.99] hover:bg-[#142e70]'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
              }`}
            >
              <span>{(UI_STRINGS.continueToSelectBank as Record<string, string>)[activeLang] ?? 'Continue to Select Bank →'}</span>
              <ArrowRight className="h-5 w-5" />
            </button>

            <p className="text-center text-xs text-muted mt-4">
              {(UI_STRINGS.noPinNeeded as Record<string, string>)[activeLang] ?? 'No PIN or password needed • 100% private'}
            </p>
          </div>
        </div>
      </div>

      <SpeedModal
        isOpen={openSpeed}
        onClose={() => setOpenSpeed(false)}
        currentSpeed={speechSpeed}
        onSelect={handleSelectSpeed}
        currentLang={activeLang}
      />
    </>
  )
}
