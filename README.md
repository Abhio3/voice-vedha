# Voice Vedha

Voice Vedha is a voice-first helper that turns everyday speech into a printable **demo** banking form. It is for people in India who find bank slips hard to fill—elderly users, people with limited literacy, migrant workers, and anyone whose spoken language does not match the paper at the counter.

You can speak Tamil, English, Tanglish, Hindi, Hinglish, Marathi, Telugu, or a mix. The on-screen language does not limit what you say. The app asks one follow-up at a time, lets you skip non-essential fields, and downloads a clearly labeled demo PDF. It does not connect to a bank.

**Live:** [https://voice-vedha.onrender.com/](https://voice-vedha.onrender.com/) — already has Gemini on the server. Open it if you only want to try the product.

## How to start

No GitHub secret is copied into a clone or a Docker image. Secrets live in GitHub Actions and on Render only. On your machine the app reads a local `.env` if you create one.

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` only if you want cloud speech and extraction on **your** copy. Leave it empty to use the built-in parser (type if the browser cannot hear mixed speech).

### Docker

```bash
cp .env.example .env   # optional: add GEMINI_API_KEY
docker compose up --build
```

Open http://localhost:8080

### Locally

```bash
npm install
cp .env.example .env   # optional: add GEMINI_API_KEY
npm test
npm run dev
```

Open http://localhost:5173. Production-style: `npm run build && npm start` (port 8080).

## MVP scope

- Welcome in Tamil, English, Marathi, Hindi, and Telugu
- Bank list, search, add another bank
- One microphone screen; type if you prefer
- Follow-ups one at a time; skip optional fields; amount is required
- Demo A4 PDF (one per selected bank)
- History in this browser, with delete and clear
- Cash withdrawal and cash deposit only
- Works with no API key

## Privacy

The app never asks for PIN, OTP, password, or CVV. Voice is sent only for the current request and is not stored. Full account numbers and PAN stay in memory for the open form and are masked in history. Keys stay on the server (`GEMINI_API_KEY` is never prefixed with `VITE_`). Gemini calls use the `x-goog-api-key` header, not a query string. Per-IP rate limits apply when a Gemini key is set (10 transcribe / 30 speak / 20 extract per 10 minutes, 40 Gemini calls per hour).
