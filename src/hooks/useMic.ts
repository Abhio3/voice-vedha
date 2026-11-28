import { useRef, useState } from 'react'
import { ensureMicrophone, listen, speechCloud, speechInputSupported, startRecording, transcribeClip, type ListenPhase } from '../services/speech'

export function useMic(onText: (text: string, uncertain: boolean) => void | Promise<void>) {
  const [phase, setPhase] = useState<ListenPhase>('idle')
  const [live, setLive] = useState('')
  const [showManual, setShowManual] = useState(false)
  const mode = useRef<'idle' | 'clip' | 'web'>('idle')
  const stopClip = useRef<(() => Promise<Blob>) | null>(null)
  const stopWeb = useRef<{ stop: () => void } | null>(null)
  const timer = useRef(0)
  const busy = useRef(false)

  async function finishClip() {
    if (mode.current !== 'clip' || busy.current) return
    busy.current = true
    mode.current = 'idle'
    window.clearTimeout(timer.current)
    const stop = stopClip.current
    stopClip.current = null
    setPhase('processing')
    setLive('')
    try {
      const blob = stop ? await stop() : new Blob()
      const text = await transcribeClip(blob)
      if (!text) {
        setPhase('stopped')
        setShowManual(true)
        return
      }
      setLive(text)
      await onText(text, false)
      setPhase('idle')
    } catch {
      setPhase('network')
      setShowManual(true)
    } finally {
      busy.current = false
    }
  }

  async function toggle() {
    if (busy.current) return
    if (mode.current === 'clip') {
      await finishClip()
      return
    }
    if (mode.current === 'web') {
      stopWeb.current?.stop()
      return
    }
    setLive('')
    if (await speechCloud()) {
      try {
        const recording = startRecording()
        stopClip.current = () => recording.stop()
        mode.current = 'clip'
        setPhase('listening')
        timer.current = window.setTimeout(() => void finishClip(), 12000)
      } catch {
        mode.current = 'idle'
        setPhase('denied')
        setShowManual(true)
      }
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
    mode.current = 'web'
    setPhase('listening')
    stopWeb.current = listen({
      onPartial: setLive,
      onFinal: (text, uncertain) => {
        mode.current = 'idle'
        setPhase('processing')
        void Promise.resolve(onText(text, uncertain)).then(() => setPhase('idle'))
      },
      onError: (next) => {
        mode.current = 'idle'
        setPhase(next)
        setShowManual(true)
      },
      onEnd: () => {
        if (mode.current !== 'web') return
        mode.current = 'idle'
        setPhase('stopped')
      },
    })
  }

  return { phase, live, showManual, setShowManual, toggle }
}
