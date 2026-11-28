# Voice Vedha

Voice Vedha prepares simple banking forms from everyday speech. A person can speak Tamil, English, Tanglish, Hindi, Hinglish, Marathi, Telugu, or a mix. The on-screen language does not limit the spoken language.

This is a demo. It does not connect to a bank, and the PDF is not an official bank document.

## Features

- Welcome screen with Tamil, English, Marathi, Hindi, and Telugu interface text
- Multi-select bank list, search, and a way to add another bank
- One-screen microphone
- Follow-up questions, one at a time, with skip for non-essential fields
- Localized placeholders when a field is missing
- Downloadable A4 PDF, including one PDF per bank when the person asks for every selected bank
- Past recordings with delete and clear
- Works without an AI API key

## Tech stack

React, Vite, TypeScript, Tailwind CSS, Lucide, i18next, pdf-lib. A small Node server keeps an optional OpenAI key off the browser and serves the built app.

## Languages

Interface: `en`, `ta`, `hi`, `mr`, `te`.

Speech understanding: English, Tamil, Tanglish, Hindi, Hinglish, Marathi, Telugu, and mixed sentences. `uiLanguage` is separate from the detected spoken language and from `VITE_SPEECH_LANG`.

## Run locally

```bash
npm install
npm test
npm run dev
```

Open http://localhost:5173.

```bash
npm run build
npm start
```

Serves the production build on port 8080.

## Docker

```bash
docker compose up --build
```

Open http://localhost:8080. No API key is required.

## Environment

See `.env.example`.

| Name | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Server-only cloud extraction. Never prefix with `VITE_`. |
| `OPENAI_MODEL` | No | Defaults to `gpt-4o-mini`. |
| `PORT` | No | Defaults to `8080` for `npm start`. |
| `VITE_SPEECH_LANG` | No | Browser speech hint, default `en-IN`. Not the interface language. |

## What works without a key

The built-in parser, the full seven-screen flow, manual typing, PDF download, and history. The ready screen says when cloud AI is not configured.

## What needs credentials

`OPENAI_API_KEY` improves messy sentences the built-in parser misses. Browser speech recognition uses the browser’s own service and may send audio to that vendor. There is no external transcription provider configured (`/api/transcribe` returns 501).

## Testing

```bash
npm test
```

Covers the Tanglish withdrawal sentence, Hindi, Marathi, Telugu, skips, amount correction, PIN refusal, and history scrubbing.

## Limitations

- The PDF is a demo template, not a bank form and not submitted anywhere.
- Browser speech recognition accepts one language hint. Mixed speech that the browser cannot transcribe can be typed.
- Amounts in words are exact for common amounts such as 500, 1,000, and 2,000. Other amounts use a simpler spelling.
- Cash withdrawal and cash deposit only.
- No PIN, OTP, password, or CVV. Full account numbers and PAN stay in memory for the open form and are masked in saved history.
- Voice recordings are not stored.

## Privacy

Saved history keeps the bank, the service, the amount, names, branch, a masked account or PAN, and a scrubbed transcript. Deleting one entry or clearing history removes it from this browser.
