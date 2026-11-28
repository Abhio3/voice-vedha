# Architecture

Voice Vedha is one Vite React app plus `server.mjs`. There is no database and no microservice.

## Frontend

`src/pages` is the seven-step journey: welcome, banks, ready, microphone, conversation, PDF preview, past recordings. `src/context/Session.tsx` holds the selected banks and the open form in memory. Interface strings live in `src/locales` and go through i18next. The selected interface language is `vv-ui-lang` in localStorage.

Three values stay separate:

- `uiLanguage` — i18next language, buttons and PDF labels
- `spokenLanguage` — detected from the transcript by `detectSpoken`
- recognizer tag — `VITE_SPEECH_LANG` or `en-IN`, read only in `src/services/speech.ts`

## Voice

With an xAI key, `useMic` records a clip and `POST /api/transcribe` sends it to `grok-voice-transcribe-2.0` with no language lock, so Tamil and English can sit in one sentence. Grok 4.7 rewrites the next question into the selected interface language, and `/api/speak` plays it. Without a key, the browser SpeechRecognition API is the fallback and its language hint stays separate from the interface language. Typing still works either way. The key stays on the server.

## AI and intent

`extractLocal` in `src/features/ai/extract.ts` is the deterministic parser. It is what the demo uses with no key. `src/services/ai.ts` calls `POST /api/extract` only when `/api/health` reports a configured key, and only to fill gaps. Local values win. The server in `server/api.mjs` holds `OPENAI_API_KEY` and drops PIN, OTP, password, and CVV.

## Conversation

`step` in `src/features/conversation/engine.ts` is a pure reducer. It keeps the draft, asks one next question, confirms an uncertain amount and any account number, and refuses to invent missing personal data. Skip marks a field skipped. Generate is blocked until the amount is known. Naming a bank that was not selected asks to add it without clearing the draft. “All selected banks” sets `useAllBanks`.

## Form mapping and PDF

`formBankIds` resolves one bank, the single selected bank, or every selected bank. `src/features/pdf/generate.ts` draws one A4 page per bank with pdf-lib, switching among Noto Sans, Noto Sans Tamil, Noto Sans Devanagari, and Noto Sans Telugu. Missing optional fields use the interface-language placeholder and are drawn in blue. A missing amount does not become a placeholder.

## History

`src/features/history/store.ts` writes `vv-history` to localStorage. Transcripts are scrubbed. Account, passbook, and PAN are stored as masks. Reopening a form asks for those numbers again.

## Data flow

Mic or typed text → speech service or the text field → `understand` → `step` → on-screen question → in-memory draft → PDF preview → download. After each turn the scrubbed session is upserted into history.
