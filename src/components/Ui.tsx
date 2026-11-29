import { ArrowLeft, Check, Delete, Globe, Home, Mic, Volume2, X } from 'lucide-react'
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { UI_STRINGS } from '../features/conversation/uiTranslations'
import { formatSpeed, SPEED_OPTIONS } from '../services/speech'

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md md:max-w-3xl flex-col bg-white px-3.5 sm:px-5 md:px-8 text-ink md:my-6 md:rounded-3xl md:border md:border-line md:shadow-xl">
      <div className="flex flex-1 flex-col">{children}</div>
      {footer ? <div className="sticky bottom-0 bg-white/95 backdrop-blur-sm pt-3 pb-5 shrink-0">{footer}</div> : null}
    </main>
  )
}

const LANG_MAP: Record<string, { native: string; label: string }> = {
  ta: { native: 'தமிழ்', label: 'Tamil' },
  en: { native: 'English', label: 'English' },
  hi: { native: 'हिन्दी', label: 'Hindi' },
  mr: { native: 'मराठी', label: 'Marathi' },
  te: { native: 'తెలుగు', label: 'Telugu' },
}

export function AppHeader({
  onBack,
  backTo,
  showHome = true,
  onHome,
  showLanguage = true,
  showSpeed = false,
  speed = 1.0,
  onSpeedToggle,
  onSpeedSelect,
  title = 'Voice Vedha',
}: {
  onBack?: () => void
  backTo?: string
  showHome?: boolean
  onHome?: () => void
  showLanguage?: boolean
  showSpeed?: boolean
  speed?: number
  onSpeedToggle?: () => void
  onSpeedSelect?: (speed: number) => void
  title?: string
}) {
  const { i18n } = useTranslation()
  const navigate = useNavigate()
  const [openLang, setOpenLang] = useState(false)
  const [openSpeed, setOpenSpeed] = useState(false)
  const currentLang = i18n.language.slice(0, 2)
  const currentObj = LANG_MAP[currentLang] || LANG_MAP.en

  function handleBack() {
    if (onBack) onBack()
    else if (backTo) navigate(backTo)
    else navigate(-1)
  }

  function handleHome() {
    if (onHome) onHome()
    else navigate('/')
  }

  return (
    <>
      <header className="flex items-center justify-between py-2.5 sm:py-3 border-b border-line/60 bg-white sticky top-0 z-20 gap-1.5 flex-nowrap">
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 min-w-0">
          {onBack || backTo ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full hover:bg-soft text-ink active:scale-95 transition-all shrink-0"
            >
              <ArrowLeft className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => (showHome ? handleHome() : undefined)}
            className="flex items-center gap-1.5 sm:gap-2 text-left shrink-0"
          >
            <span className="grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full bg-soft text-royal shrink-0">
              <Mic className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
            <span className="font-bold text-sm sm:text-base text-ink tracking-tight whitespace-nowrap">
              {title}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {showSpeed && (onSpeedSelect || onSpeedToggle) ? (
            <button
              type="button"
              onClick={() => setOpenSpeed(true)}
              aria-label="Change Playback Speed"
              className={`flex items-center gap-1 text-xs font-semibold rounded-full px-2 py-1 transition-all active:scale-95 shrink-0 whitespace-nowrap ${
                speed !== 1.0 ? 'bg-royal text-white shadow-2xs' : 'bg-soft text-muted hover:text-ink'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
              <span>{formatSpeed(speed)}</span>
            </button>
          ) : null}

          {showLanguage ? (
            <button
              type="button"
              onClick={() => setOpenLang(true)}
              aria-label="Change Language"
              className="flex items-center gap-1 rounded-full bg-soft border border-line px-2 py-1 text-xs font-bold text-royal hover:bg-blue-50 transition-all active:scale-95 shadow-2xs shrink-0 whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>{currentObj.native}</span>
            </button>
          ) : null}

          {showHome ? (
            <button
              type="button"
              onClick={handleHome}
              title="Home / Landing Page"
              className="grid h-8 w-8 place-items-center rounded-full hover:bg-soft text-muted hover:text-ink transition-all active:scale-95 shrink-0"
            >
              <Home className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Language Switcher Modal */}
      {openLang ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-line animate-in slide-in-from-bottom-6 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-royal" />
                <h3 className="font-bold text-lg text-ink">Change Language</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpenLang(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-soft text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-muted mt-2 mb-3">
              Switch interface and voice assistance language anytime:
            </p>

            <div className="grid gap-2">
              {Object.entries(LANG_MAP).map(([code, item]) => {
                const isSelected = currentLang === code
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      void i18n.changeLanguage(code)
                      setOpenLang(false)
                    }}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left transition-all border ${
                      isSelected
                        ? 'bg-blue-50/80 border-royal text-royal font-bold ring-1 ring-royal'
                        : 'bg-soft/40 border-line/60 text-ink hover:bg-soft'
                    }`}
                  >
                    <div>
                      <span className="text-base font-bold block">{item.native}</span>
                      <span className="text-xs text-muted block">{item.label}</span>
                    </div>
                    {isSelected ? <Check className="h-5 w-5 text-royal" /> : null}
                  </button>
                )
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-line flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpenLang(false)
                  navigate('/')
                }}
                className="w-full py-2.5 rounded-xl bg-soft text-sm font-semibold text-royal hover:bg-blue-50 transition-all text-center"
              >
                Go to Welcome / Landing Page
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Playback Speed Switcher Modal */}
      <SpeedModal
        isOpen={openSpeed}
        onClose={() => setOpenSpeed(false)}
        currentSpeed={speed}
        onSelect={(val) => {
          if (onSpeedSelect) onSpeedSelect(val)
          else if (onSpeedToggle) onSpeedToggle()
        }}
        currentLang={currentLang}
      />
    </>
  )
}

export function SpeedModal({
  isOpen,
  onClose,
  currentSpeed,
  onSelect,
  currentLang = 'en',
}: {
  isOpen: boolean
  onClose: () => void
  currentSpeed: number
  onSelect: (speed: number) => void
  currentLang?: string
}) {
  if (!isOpen) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-line animate-in slide-in-from-bottom-6 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-royal" />
            <h3 className="font-bold text-lg text-ink">
              {(UI_STRINGS.playbackSpeed as Record<string, string>)[currentLang] ?? 'Playback Speed'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-soft text-muted hover:text-ink active:scale-95"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-muted mt-2 mb-3">
          {(UI_STRINGS.chooseSpeedSub as Record<string, string>)[currentLang] ?? 'Choose preferred voice speaking speed:'}
        </p>

        <div className="grid gap-2">
          {SPEED_OPTIONS.map((opt) => {
            const isSelected = Math.abs(currentSpeed - opt.value) < 0.01
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onSelect(opt.value)
                  onClose()
                }}
                className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left transition-all border active:scale-98 ${
                  isSelected
                    ? 'bg-blue-50/80 border-royal text-royal font-bold ring-1 ring-royal'
                    : 'bg-soft/40 border-line/60 text-ink hover:bg-soft'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-base font-bold">{opt.label}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {opt.tag}
                  </span>
                </div>
                {isSelected ? <Check className="h-5 w-5 text-royal" /> : null}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function Pill({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`h-14 w-full rounded-full bg-royal px-6 text-lg font-semibold text-white shadow-sm transition-all active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    />
  )
}

export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`h-12 rounded-full px-4 text-lg font-semibold text-royal transition-all active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal ${className}`}
    />
  )
}

export function MicMark({ className = '' }: { className?: string }) {
  return (
    <div className={`relative grid place-items-center rounded-full bg-gradient-to-b from-blue-50 to-soft text-royal shadow-sm ${className}`}>
      <span className="absolute inset-0 rounded-full bg-royal/10 animate-ping opacity-25" />
      <Mic className="h-1/2 w-1/2 relative z-10" strokeWidth={1.75} aria-hidden />
    </div>
  )
}

export function Bars() {
  return (
    <div className="flex h-10 items-center gap-1.5" aria-hidden>
      {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
        <span
          key={bar}
          className="vv-bar h-8 w-1.5 rounded-full bg-royal"
          style={{
            animationDelay: `${bar * 0.1}s`,
            height: `${bar % 2 === 0 ? '28px' : '36px'}`,
          }}
        />
      ))}
    </div>
  )
}

export function WaveformVisualizer({ active = false, label }: { active?: boolean; label?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <div className="flex h-12 items-center justify-center gap-1.5 px-4" aria-hidden>
        {[
          '16px', '28px', '40px', '24px', '44px', '32px', '48px', '36px', '24px', '36px', '20px'
        ].map((h, i) => (
          <span
            key={i}
            className={`w-1 rounded-full transition-all duration-300 ${active ? 'bg-royal animate-pulse' : 'bg-slate-300'}`}
            style={{
              height: active ? h : '8px',
              animationDelay: `${i * 0.08}s`,
              animationDuration: '0.8s',
            }}
          />
        ))}
      </div>
      {label ? <span className="text-xs font-medium text-muted tracking-wide">{label}</span> : null}
    </div>
  )
}

export function VisualKeypad({
  value,
  onChange,
  onConfirm,
  placeholder = '0',
  title = 'Enter digits',
  confirmLabel = 'Confirm',
  clearLabel = 'Clear',
  prefix,
}: {
  value: string
  onChange: (val: string) => void
  onConfirm: () => void
  placeholder?: string
  title?: string
  confirmLabel?: string
  clearLabel?: string
  prefix?: string
}) {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

  function handleKey(key: string) {
    if (key === 'clear') onChange('')
    else if (key === 'back') onChange(value.slice(0, -1))
    else if (value.length < 18) onChange(value + key)
  }

  return (
    <div className="rounded-3xl border border-line bg-soft/60 p-4 shadow-sm animate-in fade-in duration-200">
      <div className="flex items-center justify-between pb-2 text-sm text-muted">
        <span>{title}</span>
        <Volume2 className="h-4 w-4 text-royal opacity-70" />
      </div>
      <div className="mb-4 flex h-14 items-center justify-center rounded-2xl bg-white px-4 text-2xl font-bold tracking-wider text-ink border border-line shadow-inner">
        {prefix ? <span className="text-muted mr-1.5 font-semibold text-lg">{prefix}</span> : null}
        <span>{value || <span className="text-muted/40 font-normal text-xl">{placeholder}</span>}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {digits.map((digit) => {
          if (digit === 'clear') {
            return (
              <button
                key={digit}
                type="button"
                onClick={() => handleKey('clear')}
                className="h-14 rounded-2xl bg-white text-sm font-semibold text-muted hover:bg-slate-100 active:scale-95 transition-all"
              >
                {clearLabel}
              </button>
            )
          }
          if (digit === 'back') {
            return (
              <button
                key={digit}
                type="button"
                onClick={() => handleKey('back')}
                aria-label="Delete last digit"
                className="grid h-14 place-items-center rounded-2xl bg-white text-ink hover:bg-slate-100 active:scale-95 transition-all"
              >
                <Delete className="h-5 w-5 text-muted" />
              </button>
            )
          }
          return (
            <button
              key={digit}
              type="button"
              onClick={() => handleKey(digit)}
              className="h-14 rounded-2xl bg-white text-xl font-bold text-ink shadow-xs hover:bg-blue-50 active:scale-95 transition-all focus:outline-royal"
            >
              {digit}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        disabled={!value.trim()}
        onClick={onConfirm}
        className="mt-3 h-13 w-full rounded-2xl bg-royal text-base font-bold text-white shadow-sm transition-all active:scale-[0.99] disabled:opacity-40"
      >
        {confirmLabel}
      </button>
    </div>
  )
}
