// Recognizer language is intentionally not the UI language.
// A browser can only hint one BCP-47 tag. VITE_SPEECH_LANG overrides it.
// UI speech (the assistant reading a question) uses the interface language.

export type ListenPhase = 'idle' | 'listening' | 'processing' | 'denied' | 'network' | 'unavailable' | 'stopped'

type ResultEvent = {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence: number } }>
}

type Rec = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: ResultEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

type RecCtor = new () => Rec

function recognitionCtor() {
  const w = window as Window & { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition || w.webkitSpeechRecognition
}

export function speechInputSupported() {
  return typeof window !== 'undefined' && !!recognitionCtor()
}

export const recognitionLanguage = import.meta.env.VITE_SPEECH_LANG || 'en-IN'

const SPOKEN_UI: Record<string, string> = {
  en: 'en-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  te: 'te-IN',
}

export function speak(text: string, uiLanguage: string) {
  return new Promise<void>((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return resolve()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = SPOKEN_UI[uiLanguage] ?? 'en-IN'
    utterance.onend = () => resolve()
    utterance.onerror = () => resolve()
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  })
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel()
}

export async function ensureMicrophone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  stream.getTracks().forEach((track) => track.stop())
}

export function listen(handlers: {
  onPartial: (text: string) => void
  onFinal: (text: string, uncertain: boolean) => void
  onError: (phase: 'denied' | 'network' | 'stopped') => void
  onEnd: () => void
}) {
  const Ctor = recognitionCtor()
  if (!Ctor) {
    handlers.onError('stopped')
    return { stop() {} }
  }
  const rec = new Ctor()
  rec.lang = recognitionLanguage
  rec.interimResults = true
  rec.continuous = false
  rec.onresult = (event) => {
    let finalText = ''
    let partial = ''
    let confidence = 1
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i]
      const piece = result[0]
      if (result.isFinal) {
        finalText += piece.transcript
        if (typeof piece.confidence === 'number' && piece.confidence > 0) confidence = piece.confidence
      } else partial += piece.transcript
    }
    handlers.onPartial(finalText || partial)
    if (finalText.trim()) handlers.onFinal(finalText.trim(), confidence < 0.65)
  }
  rec.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') handlers.onError('denied')
    else if (event.error === 'network') handlers.onError('network')
    else handlers.onError('stopped')
  }
  rec.onend = () => handlers.onEnd()
  rec.start()
  return { stop: () => rec.stop() }
}

/** External multilingual transcription. The server returns 501 until a provider is configured. */
export async function transcribeExternal(audio: Blob) {
  const body = new FormData()
  body.append('audio', audio, 'speech.webm')
  const res = await fetch('/api/transcribe', { method: 'POST', body })
  if (!res.ok) throw new Error('speech-provider-unconfigured')
  const data = (await res.json()) as { text?: string }
  return data.text ?? ''
}
