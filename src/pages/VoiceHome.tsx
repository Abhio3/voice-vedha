import { Mic } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { Bars, Screen } from '../components/Ui'
import { useSession } from '../context/Session'
import { ensureMicrophone, listen, speechInputSupported, type ListenPhase } from '../services/speech'

export function VoiceHome() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedIds, setPending } = useSession()
  const [phase, setPhase] = useState<ListenPhase>('idle')
  const [live, setLive] = useState('')
  const [manual, setManual] = useState('')
  const [showManual, setShowManual] = useState(false)
  const stopRef = useRef<{ stop: () => void } | null>(null)

  if (!selectedIds.length) return <Navigate to="/banks" replace />

  async function onMic() {
    if (phase === 'listening') {
      stopRef.current?.stop()
      setPhase('stopped')
      return
    }
    if (!speechInputSupported()) {
      setPhase('unavailable')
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
    setLive('')
    setPhase('listening')
    stopRef.current = listen({
      onPartial: setLive,
      onFinal: (text, uncertain) => {
        setPhase('processing')
        setPending({ id: crypto.randomUUID(), text, uncertain })
        navigate('/talk')
      },
      onError: (next) => {
        setPhase(next)
        setShowManual(true)
      },
      onEnd: () => setPhase((current) => (current === 'listening' ? 'stopped' : current)),
    })
  }

  function sendManual() {
    const text = manual.trim()
    if (!text) return
    setPending({ id: crypto.randomUUID(), text, uncertain: false })
    navigate('/talk')
  }

  const status =
    phase === 'listening' ? t('listening') : phase === 'processing' ? t('processing') : phase === 'denied' ? t('denied') : phase === 'network' ? t('network') : phase === 'unavailable' ? t('unavailable') : phase === 'stopped' ? t('stopped') : ''
  const help = phase === 'denied' ? t('deniedHelp') : phase === 'network' ? t('networkHelp') : phase === 'unavailable' ? t('unavailableHelp') : ''

  return (
    <Screen
      footer={
        <button className="h-14 w-full text-lg font-semibold text-royal" onClick={() => navigate('/history')}>
          {t('voice.past')}
        </button>
      }
    >
      <div className="flex items-center gap-3 pt-6">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-soft text-royal">
          <Mic className="h-5 w-5" aria-hidden />
        </span>
        <p className="text-lg font-semibold">{t('appName')}</p>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <button
          aria-label={t('tap')}
          onClick={() => void onMic()}
          className={`grid h-40 w-40 place-items-center rounded-full text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-royal ${phase === 'listening' ? 'bg-[#142e70]' : 'bg-royal'}`}
        >
          <Mic className="h-16 w-16" strokeWidth={1.75} />
        </button>
        <p className="text-lg">{status || t('tap')}</p>
        {phase === 'listening' ? <Bars /> : null}
        {live ? <p className="max-w-xs text-muted">{live}</p> : null}
        {help ? <p className="max-w-xs text-muted">{help}</p> : null}
        {phase === 'denied' || phase === 'network' ? (
          <button className="font-semibold text-royal" onClick={() => void onMic()}>
            {t('retry')}
          </button>
        ) : null}
        <button className="text-base text-muted underline" onClick={() => setShowManual((open) => !open)}>
          {t('typeInstead')}
        </button>
        {showManual ? (
          <form
            className="flex w-full gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              sendManual()
            }}
          >
            <input
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              placeholder={t('manualPlaceholder')}
              className="h-14 min-w-0 flex-1 rounded-full bg-soft px-4 outline-none focus:outline focus:outline-2 focus:outline-royal"
            />
            <button className="h-14 rounded-full bg-royal px-5 font-semibold text-white">{t('send')}</button>
          </form>
        ) : null}
      </div>
    </Screen>
  )
}
