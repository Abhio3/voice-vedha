// Recognizer language is intentionally not the UI language.
// A browser can only hint one BCP-47 tag. VITE_SPEECH_LANG overrides it.
// UI speech (the assistant reading a question) uses the interface language.

export type ListenPhase = 'idle' | 'listening' | 'processing' | 'denied' | 'network' | 'unavailable' | 'stopped'

type ResultEvent = {
  resultIndex?: number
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

export function getRecognitionLanguage(lang?: string) {
  if (import.meta.env.VITE_SPEECH_LANG) return import.meta.env.VITE_SPEECH_LANG
  const prefix = lang ? lang.slice(0, 2).toLowerCase() : 'en'
  const map: Record<string, string> = {
    ta: 'ta-IN',
    hi: 'hi-IN',
    mr: 'mr-IN',
    te: 'te-IN',
    en: 'en-IN',
  }
  return map[prefix] || 'en-IN'
}

export const recognitionLanguage = import.meta.env.VITE_SPEECH_LANG || 'en-IN'

const SPOKEN_UI: Record<string, string> = {
  en: 'en-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  te: 'te-IN',
}

let cachedVoices: SpeechSynthesisVoice[] = []

export function getLoadedVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return []
  if (cachedVoices.length === 0) {
    cachedVoices = window.speechSynthesis.getVoices() || []
  }
  return cachedVoices
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  cachedVoices = window.speechSynthesis.getVoices() || []
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoices = window.speechSynthesis.getVoices() || []
  }
}


function findBestVoice(voices: SpeechSynthesisVoice[], langKey: string): SpeechSynthesisVoice | undefined {
  const normKey = langKey.toLowerCase()

  if (normKey === 'hi') {
    // Look for voice explicitly marked hi-IN, hi, or named Lekha / Hindi
    return (
      voices.find((v) => {
        const vl = v.lang.toLowerCase().replace('_', '-')
        return vl.startsWith('hi') || v.name.toLowerCase().includes('hindi') || v.name.toLowerCase().includes('lekha')
      }) ||
      voices.find((v) => v.lang.toLowerCase().includes('hi'))
    )
  }

  if (normKey === 'mr') {
    // 1. Check for native Marathi voice if installed
    const nativeMarathi = voices.find((v) => {
      const vl = v.lang.toLowerCase().replace('_', '-')
      return vl.startsWith('mr') || v.name.toLowerCase().includes('marathi')
    })
    if (nativeMarathi) return nativeMarathi

    // 2. macOS and standard Chrome do not bundle mr-IN. Fall back to Indian Devanagari voice (hi-IN / Lekha / Google हिन्दी)
    // Devanagari script is shared, and Lekha pronounces Devanagari clearly whereas English voices fail.
    const indianDevanagari = voices.find((v) => {
      const vl = v.lang.toLowerCase().replace('_', '-')
      return vl.startsWith('hi') || v.name.toLowerCase().includes('lekha') || v.name.toLowerCase().includes('hindi')
    })
    return indianDevanagari
  }

  if (normKey === 'ta') {
    return voices.find((v) => {
      const vl = v.lang.toLowerCase().replace('_', '-')
      return vl.startsWith('ta') || v.name.toLowerCase().includes('tamil') || v.name.toLowerCase().includes('vani')
    })
  }

  if (normKey === 'te') {
    return voices.find((v) => {
      const vl = v.lang.toLowerCase().replace('_', '-')
      return vl.startsWith('te') || v.name.toLowerCase().includes('telugu') || v.name.toLowerCase().includes('geeta')
    })
  }

  // en / Indian English fallback
  return (
    voices.find((v) => {
      const vl = v.lang.toLowerCase().replace('_', '-')
      return vl === 'en-in' || vl.startsWith('en-in') || v.name.toLowerCase().includes('rishi') || v.name.toLowerCase().includes('india')
    }) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  )
}

function browserSpeak(text: string, uiLanguage: string, rate = 1.0) {
  return new Promise<void>((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return resolve()

    const key = uiLanguage ? uiLanguage.slice(0, 2).toLowerCase() : 'en'
    const targetLang = SPOKEN_UI[key] ?? 'en-IN'

    // Cancel pending utterances
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = targetLang
    utterance.rate = Math.max(0.6, Math.min(2.0, rate))

    const voices = getLoadedVoices()
    const matchingVoice = findBestVoice(voices, key)
    if (matchingVoice) {
      utterance.voice = matchingVoice
    }

    let completed = false
    const done = () => {
      if (completed) return
      completed = true
      resolve()
    }

    utterance.onend = done
    utterance.onerror = (e) => {
      // An interrupted or canceled event occurs when user switches languages or navigates.
      // NEVER retry on interrupted/canceled to prevent old audio from mixing with new audio!
      if (e.error === 'interrupted' || e.error === 'canceled') {
        done()
        return
      }
      console.warn('SpeechSynthesis error on utterance:', e.error)
      done()
    }

    // Safety timeout in case browser never fires onend
    const maxMs = Math.max(3000, (text.length / 8) * 1000 + 2000)
    setTimeout(done, maxMs)

    // Synchronous execution ensures user-activation (click gesture) is preserved
    try {
      window.speechSynthesis.speak(utterance)
    } catch (err) {
      console.warn('Failed to call speechSynthesis.speak:', err)
      done()
    }
  })
}

let activeAudio: HTMLAudioElement | null = null
let activeAbortController: AbortController | null = null
let activeAudioUrl: string | null = null

export async function speak(text: string, uiLanguage: string, rate = 1.0) {
  stopSpeaking()

  const controller = new AbortController()
  activeAbortController = controller

  // 1. If backend has cloud/indic audio configured, play high-fidelity studio voice (fast 1200ms timeout prevents lag)
  try {
    const timeoutSignal = AbortSignal.timeout(1200)
    const signal = typeof AbortSignal.any === 'function'
      ? AbortSignal.any([controller.signal, timeoutSignal])
      : controller.signal

    const res = await fetch('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: uiLanguage, lang: uiLanguage, rate }),
      signal,
    })
    if (res.ok) {
      const blob = await res.blob()
      if (blob.size > 200 && !controller.signal.aborted) {
        const audioUrl = URL.createObjectURL(blob)
        activeAudioUrl = audioUrl
        return new Promise<void>((resolve) => {
          const audio = new Audio(audioUrl)
          activeAudio = audio
          audio.playbackRate = Math.max(0.7, Math.min(2.0, rate))
          audio.onended = () => {
            if (activeAudioUrl === audioUrl) {
              URL.revokeObjectURL(audioUrl)
              activeAudioUrl = null
            }
            activeAudio = null
            resolve()
          }
          audio.onerror = () => {
            if (activeAudioUrl === audioUrl) {
              URL.revokeObjectURL(audioUrl)
              activeAudioUrl = null
            }
            activeAudio = null
            if (!controller.signal.aborted) {
              void browserSpeak(text, uiLanguage, rate).then(resolve)
            } else {
              resolve()
            }
          }
          audio.play().catch(() => {
            if (activeAudioUrl === audioUrl) {
              URL.revokeObjectURL(audioUrl)
              activeAudioUrl = null
            }
            activeAudio = null
            if (!controller.signal.aborted) {
              void browserSpeak(text, uiLanguage, rate).then(resolve)
            } else {
              resolve()
            }
          })
        })
      }
    }
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      return
    }
  }

  if (controller.signal.aborted) return

  // 2. Default fallback: on-device zero-key browser Web Speech API
  await browserSpeak(text, uiLanguage, rate)
}

export function stopSpeaking() {
  if (activeAbortController) {
    try {
      activeAbortController.abort()
    } catch {}
    activeAbortController = null
  }
  if (activeAudio) {
    try {
      activeAudio.pause()
      activeAudio.currentTime = 0
      activeAudio.src = ''
    } catch {}
    activeAudio = null
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl)
    } catch {}
    activeAudioUrl = null
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
}

export async function ensureMicrophone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  stream.getTracks().forEach((track) => track.stop())
}

let activeRecognitionInstance: { stop: () => void } | null = null

export function stopListening() {
  if (activeRecognitionInstance) {
    try {
      activeRecognitionInstance.stop()
    } catch {}
    activeRecognitionInstance = null
  }
}

export function listen(
  handlers: {
    onPartial: (text: string) => void
    onFinal: (text: string, uncertain: boolean) => void
    onError: (phase: 'denied' | 'network' | 'stopped') => void
    onEnd: () => void
  },
  lang?: string,
) {
  stopListening()
  const Ctor = recognitionCtor()
  if (!Ctor) {
    handlers.onError('stopped')
    return { stop() {} }
  }
  const rec = new Ctor()
  rec.lang = getRecognitionLanguage(lang)
  rec.interimResults = true
  rec.continuous = true // Keep listening across brief speech pauses

  let accumulated = ''
  let latestPartial = ''
  let confidence = 1
  let silenceTimer: number | undefined
  let finalized = false
  let stopped = false

  function finalize() {
    if (finalized) return
    finalized = true
    if (silenceTimer) {
      window.clearTimeout(silenceTimer)
      silenceTimer = undefined
    }
    const full = (accumulated + ' ' + latestPartial).trim()
    if (full) {
      handlers.onFinal(full, confidence < 0.65)
    }
  }

  function resetSilenceTimer() {
    if (silenceTimer) window.clearTimeout(silenceTimer)
    // 2200ms of natural pause time so elderly/vernacular users don't get cut off mid-thought
    silenceTimer = window.setTimeout(() => {
      if (!stopped) {
        finalize()
        try {
          rec.stop()
        } catch {}
      }
    }, 2200)
  }

  rec.onresult = (event) => {
    let interim = ''
    let finalInEvent = ''
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i]
      const piece = result[0]
      if (result.isFinal) {
        finalInEvent = (finalInEvent + ' ' + piece.transcript).trim()
        if (typeof piece.confidence === 'number' && piece.confidence > 0) {
          confidence = piece.confidence
        }
      } else {
        interim = (interim + ' ' + piece.transcript).trim()
      }
    }
    if (finalInEvent) accumulated = finalInEvent
    latestPartial = interim
    const current = (accumulated + ' ' + interim).trim()
    handlers.onPartial(current)
    if (current) {
      resetSilenceTimer()
    }
  }

  rec.onerror = (event) => {
    if (silenceTimer) window.clearTimeout(silenceTimer)
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') handlers.onError('denied')
    else if (event.error === 'network') handlers.onError('network')
    else if (event.error === 'no-speech') {
      const full = (accumulated + ' ' + latestPartial).trim()
      if (full) finalize()
      else handlers.onError('stopped')
    } else handlers.onError('stopped')
  }

  rec.onend = () => {
    if (silenceTimer) window.clearTimeout(silenceTimer)
    finalize()
    if (activeRecognitionInstance === handle) {
      activeRecognitionInstance = null
    }
    handlers.onEnd()
  }

  try {
    rec.start()
  } catch (err) {
    console.warn('SpeechRecognition start failed:', err)
  }

  const handle = {
    stop: () => {
      stopped = true
      if (silenceTimer) window.clearTimeout(silenceTimer)
      finalize()
      try {
        rec.stop()
      } catch {}
      if (activeRecognitionInstance === handle) {
        activeRecognitionInstance = null
      }
    },
  }
  activeRecognitionInstance = handle
  return handle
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

export interface SpeedOption {
  value: number
  label: string
  tag: string
}

export const SPEED_OPTIONS: SpeedOption[] = [
  { value: 0.8, label: '0.8x', tag: 'Slow' },
  { value: 1.0, label: '1.0x', tag: 'Normal' },
  { value: 1.25, label: '1.25x', tag: 'Fast' },
  { value: 1.5, label: '1.50x', tag: 'Faster' },
  { value: 1.75, label: '1.75x', tag: 'Very Fast' },
  { value: 2.0, label: '2x', tag: 'Fastest' },
]

export function formatSpeed(speed: number): string {
  const match = SPEED_OPTIONS.find((s) => Math.abs(s.value - speed) < 0.01)
  if (match) return match.label
  if (speed === 2) return '2x'
  if (speed === 1.5) return '1.50x'
  return `${speed}x`
}

