# Product lens
Score: 5 | Vote: FUND IF

## What is strong

The Product lens sees a real act of focus. The business is not “an AI bank.” It is one job: a person in India speaks a banking need in mixed language, answers one follow-up at a time, and gets a filled form. Amount is required; the rest can be skipped. That is a product you can say in one sentence.

The experience is designed from the customer’s mouth backward, not from a form schema forward. The on-screen language does not limit the spoken language. Tamil, English, Marathi, Hindi, and Telugu on screen, with speech allowed to mix (the brief’s example is Tamil–English into an English UI). For elderly people, limited literacy, migrant workers, and people facing a bank in the wrong language, that is the moment that matters.

The “nos” are the craft. No PIN, OTP, password, or CVV. No raw audio stored. No full account number or PAN in history. The PDF is not an official bank document. There is no bank integration. Those are not missing features; they are the product refusing to become a credential harvester. The parts the customer cannot see — per-IP Gemini rate limits, no GitHub secrets, a local `.env` for `GEMINI_API_KEY`, a deterministic fallback when there is no key — show the same taste: do not cut corners into a trap.

One question at a time, skip non-essentials, localized placeholders for skipped fields: that is simplicity as an interaction, not as a slogan.

## What would kill it (the top 3, most dangerous first)

1. **The product stops before the job is done.** The customer’s job is to complete a banking action (the brief’s example is a ₹500 SBI cash withdrawal). What they get is a demo PDF that is not an official bank document, with no bank integration. The experience is handed off at the hardest seam: a person who already struggles with forms now holds a PDF and must still deal with a bank, a staff member, or another form. The Product lens owns the whole experience. This one owns the conversation and abandons the outcome. If the PDF does not change what happens at the counter, the first five minutes were theater.

2. **The first five minutes can fail for exactly this customer.** The live demo is a Render free web service. Free instances spin down after 15 minutes idle and take about a minute to wake. A 70-year-old, a migrant worker, or someone with limited literacy does not wait on a blank mobile page for a minute and try again. Gemini is configured on that host, not in the git repo; without a key the app uses a deterministic fallback. The brief does not say that fallback understands mixed-language speech. If the magic moment — “Enak vandhatta SBI account ₹500 withdraw pannanum” becoming a ₹500 SBI withdrawal — only works when Gemini is up and the instance is warm, the product is not the product. It is a demo that sometimes works.

3. **Five interface languages and skipped-field placeholders can hide an unfinished object.** Localized placeholders for anything skipped, plus a required amount, can produce a PDF that looks incomplete or unofficial — which it is. For people who already do not trust forms, an unofficial PDF with gaps is not simpler than the original form. Shipping five on-screen languages before one spoken-to-paper journey is obviously complete is the opposite of saying no. The Product lens would cut languages and transaction types until one path (one language pair, one action, one thing you do with the PDF) is brilliant.

## The questions I would ask the founder

- What is the one thing: understand the sentence, or get the withdrawal done? If it is the second, where does the PDF go in the next five minutes — whose hands, which counter, which next screen?
- Sit with the first five minutes for the actual customer: cheap Android, mixed Tamil–English, cold Render instance, maybe no Gemini. What do they see, how long do they wait, and what do they hold at the end?
- What does the deterministic fallback actually produce on mixed-language speech? If it cannot do the example in the brief, the fallback is not a product; it is a broken promise with the lights still on.
- What would you cut this week — a UI language, a transaction type, or the claim that a demo PDF is the finish line?
- Where is the experience handed between systems (browser → Render wake → Gemini or fallback → PDF → human at a bank), and which of those handoffs have you watched fail?
- If the pitch needs “demo form-preparation utility, not an official bank document, no bank integration,” is the product clear yet, or is that a paragraph because the object is not the outcome?

## If FUND IF: the conditions

- **Close the last mile without pretending the PDF is a bank.** Either the product owns what happens after generate (print, share with a helper, a staff workflow, a checklist the person can walk into a branch with) or it stops calling the PDF the result. Do not add PIN, OTP, password, CVV, raw audio, or full account/PAN in history to “complete” the loop.
- **The first session must work as the customer will actually meet it.** No one-minute wake as the default path for this audience. Mixed-language understanding must be the live path, not an optional Gemini host. If there is a fallback, it has to succeed on the brief’s example, or it must not be offered as the same product.
- **Cut until one journey is complete.** One spoken/UI language pair, one transaction (cash withdrawal is already in the brief), amount required, skipped fields that still leave a usable object. Five languages come after that path is obvious in one sentence and in the first five minutes.
- **Price is still unstated.** A demo with no price is not yet a product the Product lens can fully score. Name what the customer pays, or name that it is free infrastructure for a later product; `/founder-consumer` and `/founder-pricing` should test which. Do not invent a number here.
