# Shetkari Mitra (शेतकरी मित्र)

*तुमच्या भाषेत, तुमच्या शेतीसाठी.* A Marathi-first, voice-first farming companion built by a farmer's daughter for the Scaler x Wispr "India Runs on Voice" hackathon. Built with React, Vite, plain JavaScript/CSS, localStorage, Open-Meteo and optional server-side Gemini API functions.

**Live demo:** (https://shetkari-mitra-finale-mu.vercel.app/) [update if the final link differs]
**Sample data for a quick look:** add `?demo=1` to the link. It loads clearly marked sample records (onion, sugarcane, cotton) and can be removed from Settings.

## Main features

- **Home:** typed or speech-recognized questions with an editable transcript. Record questions ("when did I water the onion?", "how much did I spend on onion?") are answered from saved records only. Other farming questions get structured Gemini answers with follow-ups, using up to six in-memory exchanges. Speech controls, cancel and retry are included. Time-sensitive market or scheme questions say that live verification is unavailable.
- **Diary:** voice or typed activity entry with a review, edit and confirm step, local history, search, filters, edit and delete.
- **Finance (खर्च / उत्पन्न):** typed or spoken entries, Marathi and Hindi amount parsing, and optional server-side extraction when the sentence is unclear. Every entry needs confirmation before saving. Income can include quantity, unit and price. Crop-wise expense and sale bars, numbered sprays and sales, spoken summaries, filters, and editable transactions. Totals come from confirmed records only and are labelled "recorded balance", never actual profit.
- **Photo:** image preview and validation, an optional question, and Gemini analysis when configured, with uncertainty and safety limits. Images are not saved.
- **Weather:** GPS or a typed place, current conditions, a two-hourly view and a seven-day forecast, with data age shown. Source: Open-Meteo.
- **Schemes:** localized scheme cards and a rule-based preliminary questionnaire with official links. These are not final eligibility decisions; confirm on the official site. [Add "links last checked on DD Mon 2026" only if you actually checked them.]
- **Languages:** Marathi (default), Hindi and English.

## Run on Windows

1. Install Node.js 22 (LTS), or Node.js 20.19 or newer.
2. Open PowerShell in this folder.
3. Install dependencies: `npm ci`
4. Optional, for Gemini: `Copy-Item .env.example .env.local`, then edit `.env.local` and set `GEMINI_API_KEY`. Never put the key in a `VITE_` variable, commit it or share it.
5. Start the app: `npm run dev`, then open `http://localhost:5173`.

Without a Gemini key the diary, local farm guidance, ledger, recall, schemes and weather still work. AI-only features (open questions, photo analysis, crop planning) show a "service unavailable" message or a safe local fallback.

## Environment variables (server-side only)

- `GEMINI_API_KEY`: your key.
- `GEMINI_MODEL`: default `gemini-3.5-flash-lite`.
- `GEMINI_FALLBACK_MODEL`: default `gemini-3.5-flash`. It is tried once if the main model is overloaded or times out.

## Tests and build

- `npm test` runs the automated tests (mocked services where applicable).
- `npm run build` creates the production bundle.
- `npm run check:bundle` scans the built client for key-like strings and server-only code.
- `npm run check:gemini` sends one real request and needs your key. It is optional.

These checks do not verify real Gemini answers, device speech recognition and voice output, camera hardware, or layout on physical phones. See `HANDOVER.md`.

## Docker

```
docker compose up --build
```
Then open `http://localhost:8080`. The container serves the static app only, so the Gemini features are unavailable and the rule-based mode runs. **Docker status: [tested on DD Mon / not yet tested].**

## Deploying on Vercel

Import the repo as a Vercel project. The `/api` functions run as serverless functions (time limits are set in `vercel.json`). Add the three environment variables above for Production and Preview, then redeploy. Turn off Deployment Protection if you want others to open the link.

## Browsers and devices

Chrome on Android works best. Speech recognition needs internet and HTTPS or localhost, and accuracy depends on the phone, accent and noise. A Marathi text-to-speech voice may not be installed, so the app falls back to Hindi or the default voice, and the text is always shown. Safari and Firefox may have limited or no speech recognition; typing always works.

## Privacy

Diary and finance records stay in the browser's local storage on that device. If a user clears browser data or changes phones, the records are lost. When AI features are used, the question text, context sent with it, and any photo are sent to Google's Gemini API through the app's server functions. No Aadhaar, bank or phone details are requested.

## Safety and limitations

- AI answers are not expert-verified and are labelled as such. The app is not a replacement for a Krishi Vigyan Kendra (KVK) or agriculture officer.
- Product doses are shown only from rows in `src/data/advisories.js` marked verified with a named source. **No rows are verified yet**, so the app does not state doses. The blocklist in `src/data/blocklist.js` is empty until filled from an official list.
- Weather cautions are general and never a guarantee that spraying is safe.
- Records on the dashboard are "recorded balance", not actual farm profit or loss.
- The rule-based parser handles common phrases only; unclear sentences ask for confirmation or fall back to typing.
- Early field testing was small [replace with your real numbers or delete: "tested with N farmers"].

## Project status

Hackathon prototype for the Scaler x Wispr "India Runs on Voice" finale. Not a validated agricultural advisory service.
