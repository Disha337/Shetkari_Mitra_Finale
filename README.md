# Shetkari Mitra (शेतकरी मित्र)

*तुमच्या भाषेत, तुमच्या शेतीसाठी.* A Marathi-first farming companion built with React, Vite, plain JavaScript/CSS, localStorage, Open-Meteo and optional server-side Gemini API functions.

## Run on Windows

1. Install Node.js 20 or newer.
2. Open PowerShell in this folder.
3. Install dependencies: `npm ci`
4. (Optional) For Gemini, copy the sample environment file and add your own key:
   `Copy-Item .env.example .env.local`
   Edit `.env.local` and set `GEMINI_API_KEY`. Never put the key in a `VITE_` variable or share it.
5. Start the app: `npm run dev`
6. Open `http://localhost:5173`.

Without a Gemini key, the app still supports local diary, known local farm guidance, ledger, recall, schemes and weather. AI-only questions show a service-unavailable message or safe local fallback. The live check `npm run check:gemini` sends a real request and is optional; do not run it during routine tests.

## Main features

- Home: typed and browser speech-recognized questions, editable transcript, deterministic local diary/ledger recall, Gemini answers as structured cards, up to six in-memory question/answer exchanges for crop-related follow-ups, speech controls, cancellation and retry. General questions do not send diary, finance or chat history. Time-sensitive market/scheme questions state that live verification is unavailable instead of inventing current facts or citations.
- Diary: voice transcript and typed activity entry with a review/edit/confirm step, local history, search, filters, edit and delete.
- Finance: typed and speech-recognized entry with local Marathi/Hindi amount parsing and optional server-side structured extraction when type, crop, or amount is unclear. Every entry stays editable and requires confirmation before save. Income can include quantity, unit, and price per unit; an explicit total from quantity × unit price is calculated locally. Includes period/crop filters, expense/income/recorded-difference summaries, paired crop bars with separate top-five controls, expandable per-crop numbered expenses and sales, spoken crop summaries, recorded-entry observations, and editable/deletable transactions. Totals use confirmed records only and remain separate from actual farm profit/loss.
- Demo mode: current-month, clearly marked onion, sugarcane, and cotton diary/finance examples in separate local storage keys. Each crop has seed, fertilizer, labour, two spraying-cost entries, and two sale records. Controls exit or reset only demo data without changing real records.
- Schemes: localized scheme cards and a rule-based preliminary questionnaire with official source links. It does not determine final eligibility.
- Photo: image preview/validation, optional question, Gemini analysis when configured, uncertainty and safety restrictions. Images are not saved.
- Weather: GPS or manual place lookup, current conditions, two-hourly view and seven-day forecast, cache age label and spoken summary.
- Language: Marathi default, Hindi and English.

## Tests and build

`npm test` runs automated tests with mocked services where applicable (latest Open Ask result: 494 tests across 26 files).
`npm run build` creates the production bundle.
`npm run check:bundle` scans the built client for key-like strings and server-only code.

These checks do not verify real Gemini calls, device speech recognition/TTS, camera hardware, or physical phone layouts. See [HANDOVER.md](HANDOVER.md) for verified and unverified items.

## Deployment notes

Gemini keys are server-only in `api/`. Local Vite has matching `/api` middleware. Docker/Nginx serves the static client only, so Gemini endpoints are unavailable in that container setup. No deployment or production change is part of this project work.
