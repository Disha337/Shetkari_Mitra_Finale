# Shetkari Mitra V8 — Handover

## Project and source
This is the existing V8 project at `D:\2026OCT\Dec26\v8`. The source folder was inspected before editing. No `.env.local` was read or changed. No Git repository was present, so Git was not initialized and no branch, commit, or tag was created. No ZIP was created. No push or deployment was performed.

Stack: React, Vite, plain JavaScript/CSS, localStorage, Vitest, Vercel-style `api/` handlers and Vite development middleware. The source was inspected before reusing its architecture.

## Implemented in this copy

- Home question flow: typed input, browser speech transcription when supported, editable transcript, processing/error/cancel/retry states, local recall routing, Gemini request for general questions when a key is configured, and speech playback controls.
- Diary: deterministic Marathi/Hindi/English parser for supported rules, speech transcript or text input, and optional `/api/entry` fallback when activity/crop details are unclear. Missing crop/activity stays blank for farmer selection; rule-parser details remain the fallback if AI is unavailable. Editable crop/activity/date confirmation is required before save; includes history, filters, edit/delete and local storage migration.
- Ledger: local rule extraction of common Marathi/Hindi/English income/expense phrases, Marathi hundreds compounds and thousand combinations, plus optional `/api/entry` structured extraction only when transaction type, crop, or amount is unclear. API output is validated server-side and remains editable in a pending confirmation form; the app never saves it automatically. Requests have a 60-second timeout, cancel control, and user-triggered retry for retryable errors; quota and missing-key failures do not show a retry button. The finance screen has one period/crop filter, one income/expense/recorded-difference summary and listen button, expense then income bar graphs with text alternatives, selected-period coded observations, an add-record action, a collapsed manual form, and editable/deletable confirmed transactions. Only confirmed rows affect totals. The summary reports the count of contributing records and warns that the recorded balance can be incomplete.
- Demo mode: fixed offline diary and financial samples are isolated under separate storage keys, visibly marked as sample data, seeded once, resettable and reloadable. The sample totals are ₹58,000 income, ₹6,000 expenses and ₹52,000 recorded difference. Genuine records remain in their real stores; legacy diary samples are migrated out of the real diary while retaining genuine rows.
- Home routing: general question-mark questions route to Gemini (when configured), while explicit diary-history, finance and weather intents remain local. Question marks alone no longer mark a request as diary recall.
- Recall: saved diary activity and confirmed-ledger recall routes locally; no history is invented from Gemini.
- Schemes: localized cards, official government source links and a preliminary in-memory eligibility questionnaire. The app warns that government review controls final eligibility and scheme windows/rules can change.
- Photo assistance: image validation/preview, optional prompt, 90-second server timeout, cancellation/retry, uncertainty-oriented prompt and safety filters; image is not stored.
- Weather: GPS and manual geocoding, current/24-hour two-hourly/seven-day data, cache with freshness label and voice summary.
- Marathi default, Hindi and English UI translations; reminder behavior is local and never treats opening the app as farm work.

## Important limitations

- Diary extraction is deterministic for supported phrases. Finance extraction can use the new Gemini-backed route for unclear type/crop/amount, but the route was checked with mocked provider responses only. Live Gemini behavior, account quotas, and real response schema compatibility are not verified in this pass.
- Browser speech recognition, microphone permission, Marathi voice availability, real camera/photo capture, and physical 360/390/430 px device behavior were not tested on a real device.
- Gemini text and finance extraction were exercised with mocked responses only. No real Gemini request or live photo-analysis request was sent in this pass.
- Weather provider behavior is tested with mocked responses; no real GPS or live weather journey was manually verified.
- Scheme links and current scheme information were not manually rechecked in this pass.
- Docker was not tested. The current Docker/Nginx setup is static hosting and does not serve Gemini API functions.
- The manual end-to-end farmer journey checklist (voice question, typed question, irrigation entry, confirmed expense, irrigation recall, numeric summaries, spoken financial summary, photo upload, daily/weekly weather, and schemes) has not been completed. The in-app browser could not open the localhost preview. Automated component and logic tests do not establish real-service/device claims.

## Verification performed

- Baseline automated suite: 294 passed across 19 files. Final automated suite: 306 passed, 0 failed, across 19 files. API provider calls are mocked; UI checks use server-render smoke tests and do not simulate interactive browser or mobile behavior.
- Production build: passed with Vite 8.4.0.
- `check:bundle`: passed (3 files scanned; no key-like or server-only text found).
- `npm ci`: attempted but blocked by Windows `EPERM` errors while unlinking locked native `.node` files. `npm install --include=dev --ignore-scripts` restored development dependencies from the existing lockfile; no dependency upgrade was requested or applied. npm reported six audit findings (3 moderate, 1 high, 2 critical); no audit fix was run.
- Live Gemini Marathi/Hindi/English, live photo analysis, browser speech recognition, device speech playback, camera/mobile behavior, visual layouts at 360/390/430 px, weather journey, current scheme links, and Docker: not tested in this pass.

The irrigation voice example is covered by a deterministic parser/flow test using the exact transcript. That verifies extraction, confirmation-before-save and recall logic only; it does not verify microphone permission or browser speech recognition. Financial spoken amount tests likewise exercise text parsing, not the microphone. The manually requested farmer journey checklist was not completed because the browser helper could not start; automated tests are not manual or real-device testing.

## Local run
See `README.md`. In PowerShell: `npm ci`, optionally create `.env.local` from `.env.example` and add a private Gemini key, then `npm run dev`. Never share `.env.local`.

