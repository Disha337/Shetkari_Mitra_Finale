# Shetkari Mitra V8 — Remaining Fixes Handover

## Scope and local handling

Work was made in place in `D:\2026OCT\Dec26\v8`. No new project/version, source archive, deployment, or push was created. `.env.local` was not read or changed. `api/_gemini.js` and `vercel.json` were not changed. `.env.local`, `node_modules`, and `dist` are ignored and not tracked; `package-lock.json` is retained.

## Changes in this pass

- **Onion planning:** uses ICAR's 2022 Bhima Lal Rabi benchmark for Maharashtra (30–32 tonnes/hectare), with linked source, date, soil guidance, assumptions, and local risks. This is variety/season-specific published evidence, not a farm-specific yield prediction. No verified district-level cost source or current mandi quote is integrated, so cost, price, and gross revenue are explicitly unavailable. The code calculates gross revenue only if supplied a recent, sourced quote and land area; no quote is currently wired into the app. Other crop/season recommendations are marked unavailable instead of reusing onion data. Missing district/area and soil/water questions remain.
- **Pesticide safety:** removed the verified-advisory exception. Both text and photo outputs reject detected active ingredients/products, doses, mixtures, ratios, schedules, guarantees, and positive registration claims; the text route no longer sends advisory active/source/verification fields to Gemini. English, Marathi, and Hindi rejection tests were added. The blocklist remains intentionally empty until the owner/KVK supplies the official current restricted list; the no-chemical policy does not rely on it. Text matching is a heuristic, so this is not a formal guarantee against every unknown proprietary name or spelling variant.
- **Gemini privacy:** assistant requests now scope crop questions to the named crop, limited matching activity metadata and relevant basic farm details. Weather questions send only forecast data. General questions send no diary or finance history. API routes independently whitelist context; photo history is limited to the crop named in the farmer's note and limited cached weather.
- **Voice regressions:** tests cover requested onion planning prompts, Marathi and Roman Marathi pest questions, Hindi whitefly, English cotton growth and pesticide questions, new expense/income voice statements, and local irrigation-date recall. New financial entries continue into a review form; tests confirm they are not saved before confirmation.
- **Backup/privacy:** existing export/import behavior and demo/real separation remain covered by the existing backup tests; no backup logic was changed in this pass.

## Data sources actually used

- ICAR, Directorate of Knowledge Management in Agriculture, 2022, onion varieties release: https://icar.gov.in/en/node/18537
- ICAR Rabi Agro-Advisory for Farmers 2021–22, onion soil guidance, published 2022: https://www.icar.gov.in/sites/default/files/2022-09/Rabi-Agro-Advisory-2021-22_0.pdf#page=162
- No current AGMARKNET/mandi quote or verified district cost dataset is integrated. Therefore no current price or actual gross revenue is displayed.

## Verification

- `npm ci`: **failed** on Windows with `EPERM` unlinking a locked Rolldown native file in `node_modules`. A successful clean installation is not claimed. `npm install --no-audit --no-fund` restored dependencies afterward without manually deleting the environment.
- `npm test`: passed, **447 tests across 24 files** (mocked provider/API/UI tests).
- `npm run build`: passed, Vite transformed 63 modules. Advisory warning: JS chunk is 518.41 kB, above the 500 kB recommendation.
- `npm run check:bundle`: passed, 3 files / 441.3 kB scanned, no key-like or server-only text found.
- `git diff --check`: passed. No `.env.local`, `.git`, `node_modules`, or `dist` archive was created.
- No live Gemini call was made in this pass. No phone, real microphone, photo, live weather, Vercel build/deployment, or responsive manual review was performed.

## Vercel configuration

Required server-side variable: `GEMINI_API_KEY`. Optional server-side variables: `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`. Do not configure `VITE_GEMINI_API_KEY`. The source configuration maps `api/*.js` and route files were inspected; Vercel deployment and live API behavior remain unverified. `api/_gemini.js` is the underscore-prefixed shared helper. No Docker claim was changed.

## Remaining release blockers

- Retry `npm ci` after the Windows native-module file lock is released.
- Add a trusted current mandi feed and verified crop-cost dataset before presenting costs, current prices, or revenue.
- Have the owner/KVK populate and review the official pesticide restriction list; keep the strict no-chemical output policy active.
- Perform manual mobile-size, microphone, photo, real-weather, and Vercel deployment checks before release.
