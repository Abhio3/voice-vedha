# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-11-28] Voice Vedha is a seven-screen voice form flow**
   Do instead: ship welcome → banks → ready → mic → conversation → PDF → history. Skip dashboards, charts, and extra settings.
2. **[2026-11-28] Demo must run with no API key**
   Do instead: keep the deterministic extractor and manual transcript path working when `/api/extract` is not configured.
3. **[2026-11-28] Verify the Tanglish withdrawal path**
   Do instead: run the extractor test for "Enak vandhatta SBI account ₹500 withdraw pannanum." and click through that flow in the browser.

## Domain Behavior Guardrails
1. **[2026-11-28] UI language is not the spoken language**
   Do instead: do not lock transcription to English or to `i18n.language`. Phrase and speak the reply in the selected interface language.
2. **[2026-11-28] Do not persist full account numbers or PAN**
   Do instead: keep full sensitive values in memory only. Save masks and scrubbed transcripts.
3. **[2026-11-28] Never collect PIN, OTP, password, or CVV**
   Do instead: detect those words, refuse, and continue the form without storing them.
4. **[2026-11-28] Missing optional fields get localized placeholders**
   Do instead: still generate the PDF. Do not placeholder a missing amount.
5. **[2026-11-30] Gemini key never in query strings or the browser**
   Do instead: `x-goog-api-key` header on the server; no `VITE_` prefix; GitHub secrets and Render env are not copied into Docker clones.
6. **[2026-11-28] Product visual brief beats DESIGN.md**
   Do instead: white background, royal blue `#1B3A8C`, Poppins plus Indic fallbacks, large type, circular mic.

## User Directives
1. **[2026-11-28] Ponytail full — shortest diff that meets the written acceptance list**
   Do instead: no backend database, no shadcn, no extra banking features. One Node static server only to keep AI keys off the client.
2. **[2026-11-30] README is product-facing, not a deploy essay**
   Do instead: what it is, live URL, Docker + local start, optional `GEMINI_API_KEY`, MVP scope, privacy. No Render how-to in README.
3. **[2026-11-30] Rate-limit Gemini without logs**
   Do instead: in-memory per-IP caps in `server/rateLimit.mjs` before Gemini calls (10/30/20 per 10 min + 40/hour).
