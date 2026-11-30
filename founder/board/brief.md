# Voice Vedha — board brief

Voice Vedha is a mobile-first web app for people in India who struggle with banking forms: elderly people, people with limited literacy, migrant workers, and people who speak one language at a bank that uses another.

The person speaks naturally, including mixed languages. Example: "Enak vandhatta SBI account ₹500 withdraw pannanum." The app should read that as a ₹500 cash withdrawal from SBI even if the on-screen language is English. It asks one follow-up at a time, lets the person skip non-essential details, and generates a demo PDF with localized placeholders for anything skipped. The amount is required. The PDF is not an official bank document. There is no bank integration.

Interface languages: Tamil, English, Marathi, Hindi, Telugu. The on-screen language does not limit the spoken language.

Live demo: https://voice-vedha.onrender.com/ (Render free web service). Gemini is configured on that host, not in the git repo. Anyone can clone the app and run Docker without GitHub secrets; they use a local `.env` with their own `GEMINI_API_KEY` or run with no key.

Price: not stated (demo form-preparation utility).
Budget: not stated.
Market size: not stated.
Customer acquisition cost: not stated.
Competitors: not researched in this brief. Do not invent them.
Team: not stated.

Known product decisions: no PIN, OTP, password, or CVV; no raw audio storage; no full account number or PAN in history; works without a paid API key via a deterministic fallback; optional `GEMINI_API_KEY` on the server; per-IP Gemini rate limits (10 transcribe, 30 speak, 20 extract per 10 minutes; 40 Gemini calls per hour). Render free instances spin down after 15 minutes idle (~1 minute wake) and get 750 running hours per workspace per calendar month; spun-down time does not consume hours. There is no stated calendar end date for the free web service itself.

This brief is the whole source for the memo. Do not add facts that are not written here.