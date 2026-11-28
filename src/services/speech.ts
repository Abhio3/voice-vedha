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

function browserSpeak(text: string, uiLanguage: string) {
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

export async function speak(text: string, uiLanguage: string) {
  stopSpeaking()
  await browserSpeak(text, uiLanguage)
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

let cloud: boolean | null = null

export async function speechCloud() {
  if (cloud != null) return cloud
  try {
    const res = await fetch('/api/health')
    const body = (await res.json()) as { speechExternal?: boolean }
    cloud = !!body.speechExternal
  } catch {
    cloud = false
  }
  return cloud
}

export function startRecording() {
  let recorder: MediaRecorder
  let stream: MediaStream
  const chunks: Blob[] = []
  const ready = navigator.mediaDevices.getUserMedia({ audio: true }).then((mic) => {
    stream = mic
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : ''
    recorder = mime ? new MediaRecorder(mic, { mimeType: mime }) : new MediaRecorder(mic)
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data)
    }
    recorder.start()
  })
  return {
    async stop() {
      await ready
      return new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop())
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
        }
        if (recorder.state === 'inactive') {
          stream.getTracks().forEach((track) => track.stop())
          resolve(new Blob(chunks, { type: 'audio/webm' }))
          return
        }
        recorder.stop()
      })
    },
  }
}

export async function transcribeClip(audio: Blob) {
  const encoded = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const value = String(reader.result || '')
      resolve(value.slice(value.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(audio)
  })
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: encoded, mime: audio.type || 'audio/webm' }),
  })
  if (!res.ok) throw new Error('transcribe')
  const data = (await res.json()) as { text?: string }
  return (data.text || '').trim()
}
