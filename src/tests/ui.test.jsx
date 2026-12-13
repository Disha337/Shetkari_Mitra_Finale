import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString as rts } from 'react-dom/server';
import App from '../App.jsx';
import { PhotoScreen, PhotoResultCard } from '../components/PhotoScreen.jsx';
import { SettingsScreen } from '../components/SettingsScreen.jsx';
import { DiaryScreen, selectTransactionRows } from '../components/DiaryScreen.jsx';
import { CropPlanCard } from '../components/CropPlanCard.jsx';
import { WeatherPanel } from '../components/WeatherPanel.jsx';
import { ConfirmCard } from '../components/ConfirmCard.jsx';
import { SchemesScreen } from '../components/SchemesScreen.jsx';
import { AnswerCard, ReminderCard } from '../components/common.jsx';
import { t } from '../i18n/index.js';
import { createStore } from '../lib/storage.js';
import { createLedger } from '../lib/ledger.js';

const renderToString = (el) => rts(el).replace(/<!-- -->/g, '');
const setLS = (lang) => { const m = lang ? { 'shetkari.lang.v1': lang } : {}; globalThis.localStorage = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => delete m[k] }; };
beforeEach(() => setLS());
describe('Home screen content (server-render smoke test, no browser)', () => {
  it('renders structured sections, follow-up question buttons, the full-answer control and speech controls', () => {
    const tr = (k) => t('en', k);
    const h = renderToString(<AnswerCard answer={{ kind: 'ai', text: 'Observe the crop.', sections: [{ heading: 'Field checks', points: ['Inspect several plants.'] }], fullText: 'Full answer here.', followUps: ['What stage is it?'], spokenText: 'Short spoken answer.' }} question="Cotton leaves are curling" tr={tr} lang="en" onFollowUp={() => {}} onFullAnswer={() => {}} />);
    for (const phrase of ['Cotton leaves are curling', 'Field checks', 'Inspect several plants.', 'What stage is it?', t('en', 'home.fullAnswerListen'), t('en', 'speech.replay'), t('en', 'speech.stop'), t('en', 'speech.mute')]) expect(h).toContain(phrase);
  });
  it('Marathi by default with the required elements', () => {
    const h = renderToString(<App />);
    for (const k of ['home.heading', 'home.sub', 'home.photoBtn', 'home.photoSub', 'home.diaryBtn', 'home.weatherBtn', 'home.send', 'nav.home', 'nav.diary', 'nav.weather', 'nav.settings']) expect(h, k).toContain(t('mr', k).replace(/&/g, '&amp;'));
    expect(h).toContain('<textarea'); expect(h).toContain('<nav');
  });
  it('removed clutter is NOT on Home: demo, reset, sample chips, summary cards, voice banner', () => {
    const h = renderToString(<App />);
    for (const k of ['settings.demo', 'settings.reset', 'sample.1', 'sample.2', 'speech.noVoice', 'ledger.khata']) expect(h, k).not.toContain(t('mr', k));
    expect(h).not.toContain('पीक सल्ला'); expect(h).not.toContain('अलीकडील नोंदी');
  });
  it('renders in Hindi and English when chosen (language remembered)', () => {
    setLS('hi'); expect(renderToString(<App />)).toContain(t('hi', 'home.heading')); setLS('en'); const h = renderToString(<App />); expect(h).toContain(t('en', 'home.heading')); expect(h).toContain(t('en', 'home.photoBtn')); expect(h).not.toContain(t('mr', 'home.photoBtn'));
  });
  it('language switch is in the header with all three languages', () => { const h = renderToString(<App />); for (const l of ['mr', 'hi', 'en']) expect(h).toContain(`aria-label="${t('mr', `lang.${l}`)}"`); });
  it('reminder is not shown for a brand-new user', () => { expect(renderToString(<App />)).not.toContain(t('mr', 'reminder.text')); });
  it('reminder shows when the first open was more than 48 h ago', () => {
    globalThis.localStorage.setItem('shetkari.reminder.v1', JSON.stringify({ firstOpen: Date.now() - 50 * 3600e3 })); expect(renderToString(<App />)).toContain(t('mr', 'reminder.text'));
  });
  it('reminder stays hidden after opt-out or when already shown today', () => {
    globalThis.localStorage.setItem('shetkari.reminder.v1', JSON.stringify({ firstOpen: 0, optOut: true })); expect(renderToString(<App />)).not.toContain(t('mr', 'reminder.text'));
    const d = new Date(); globalThis.localStorage.setItem('shetkari.reminder.v1', JSON.stringify({ firstOpen: 0, lastShown: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` })); expect(renderToString(<App />)).not.toContain(t('mr', 'reminder.text'));
  });
});
describe('other screens render', () => {
  const tr = (k, v) => t('mr', k, v); const noop = () => {};
  it('photo screen: camera + gallery, privacy note, no image until picked', () => { const h = renderToString(<PhotoScreen tr={tr} lang="mr" ai={{}} onBack={noop} />); expect(h).toContain('capture="environment"'); expect(h).toContain(tr('photo.gallery')); expect(h).toContain(tr('photo.privacy')); expect(h).not.toContain('<img'); });
  it('photo answer renders four localized parts and uncertainty details below 70%', () => {
    const result = { notAPlantPhoto: false, likelyCrop: 'कांदा', cropConfidence: 0.5, likelyProblem: 'पानांवर डाग', problemConfidence: 0.4, otherPossibilities: [{ name: 'पाण्याचा ताण', reason: 'पाने वाकली आहेत' }], visibleEvidence: 'पानांवर तपकिरी डाग', whyItHappened: ['ओलावा'], doNow: ['प्रभावित पाने तपासा'], prevention: ['शेत स्वच्छ ठेवा'], monitor: ['पुढील दिवसांत बदल नोंदवा'], questionsToConfirm: ['पेरणीला किती दिवस झाले?'], expertReferral: 'कृषी अधिकारी/KVK कडून खात्री करा' };
    const h = renderToString(<PhotoResultCard result={result} tr={tr} lang="mr" />);
    for (const key of ['photo.cardCrop', 'photo.cardProblem', 'photo.cardWhy', 'photo.cardSolution', 'photo.possibleLabel', 'photo.alternatives', 'photo.questions']) expect(h).toContain(tr(key));
    expect((h.match(/class="photo-part"/g) || [])).toHaveLength(4); expect(h).toContain(tr('ai.label'));
    expect(h).toContain(tr('photo.medicineAsk')); expect(h).not.toContain('STORED-DOSE');
    const medicated = renderToString(<PhotoResultCard result={{ ...result, verifiedAdvisory: { actives: [{ name: 'Generic active', dose: 'STORED-DOSE', doseUnit: 'STORED-UNIT' }], preHarvestInterval: 'STORED-PHI', safetyNotes: ['STORED-SAFETY'], source: { name: 'Official source', year: 2026 } } }} tr={(k) => t('en', k)} lang="en" />);
    expect(medicated).toContain(t('en', 'photo.medicineAsk')); expect(medicated).not.toMatch(/Generic active|STORED-DOSE|STORED-PHI|STORED-SAFETY|Official source/);
  });
  it('settings has language, demo, reset, samples, voice controls', () => { const h = renderToString(<SettingsScreen tr={tr} lang="mr" setLang={noop} onSample={noop} onDemo={noop} onReset={noop} reminderOn setReminderOn={noop} />); for (const k of ['settings.language', 'settings.demo', 'settings.reset', 'sample.1', 'speech.mute', 'speech.replay', 'speech.stop']) expect(h, k).toContain(tr(k)); });
  it('settings explains local-only storage and offers backup export and import', () => {
    const h = renderToString(<SettingsScreen tr={tr} lang="mr" setLang={noop} onSample={noop} onDemo={noop} onReset={noop} onExportBackup={() => true} onRestoreBackup={noop} reminderOn setReminderOn={noop} />);
    expect(h).toContain(tr('settings.privacyStorage')); expect(h).toContain(tr('settings.backupExport')); expect(h).toContain(tr('settings.backupImport')); expect(h).toContain('accept="application/json,.json"');
  });
  it('demo settings identify the sample dataset and provide exit/reset controls', () => {
    const h = renderToString(<SettingsScreen tr={tr} lang="mr" setLang={noop} onSample={noop} onDemo={noop} onReset={noop} onResetDemo={noop} onExitDemo={noop} demoMode hasDemoData reminderOn setReminderOn={noop} />);
    expect(h).toContain(tr('demo.notice')); expect(h).toContain(tr('settings.demoExit')); expect(h).toContain(tr('settings.demoRemove'));
  });
  it('diary has the second tab and the ledger/Khata sits behind it', () => {
    const store = createStore({ getItem: () => null, setItem() {}, removeItem() {} }); const ledger = createLedger({ getItem: () => null, setItem() {}, removeItem() {} });
    const p = { entries: [], store, ledger, ledgerRecs: [{ id: '1', type: 'income', amount: 500, date: '2026-12-01', createdAt: 1 }], refresh: noop, refreshLedger: noop, tr, lang: 'mr', setTab: noop };
    const a = renderToString(<DiaryScreen {...p} tab="entries" />); expect(a).toContain(tr('diary.tabLedger')); expect(a).not.toContain(tr('ledger.khata')); expect(a).toContain('<details class="card diary-filters">'); expect(a).toContain(tr('diary.filters'));
    const b = renderToString(<DiaryScreen {...p} tab="ledger" />); expect(b).toContain(tr('ledger.khata')); expect(b).toContain('₹500');
  });
  it('finance screen shows recorded crop comparisons, chart text alternatives, and a collapsed manual form', () => {
    const store = createStore({ getItem: () => null, setItem() {}, removeItem() {} }); const ledger = createLedger({ getItem: () => null, setItem() {}, removeItem() {} });
    const p = { entries: [], store, ledger, ledgerRecs: [{ id: '1', type: 'expense', amount: 2000, crop: 'sugarcane', category: 'fertilizer', date: '2026-12-09', confirmed: true }, { id: '2', type: 'income', amount: 3000, crop: 'sugarcane', category: 'crop_sale', date: '2026-12-09', confirmed: true }], refresh: noop, refreshLedger: noop, tr, lang: 'mr', setTab: noop };
    const h = renderToString(<DiaryScreen {...p} tab="ledger" />); expect(h).not.toContain(tr('ledger.periodSummaries')); expect(h).toContain(tr('ledger.cropBreakdown')); expect(h).toContain('role="list"'); expect(h).toContain(tr('ledger.chartAlt')); expect(h).toContain(tr('ledger.cropDetails')); expect(h).toContain('aria-expanded="false"'); expect(h).not.toContain('<svg');
    expect(h).toContain('₹2,000'); expect(h).toContain('₹3,000'); expect(h).toContain(tr('ledger.addRecord')); expect(h).toContain('<details'); expect(h).toContain(tr('ledger.manualEntry'));
    expect(h).toContain(tr('ledger.farmSummary'));
  });
  it('continues a Home financial transcript in the Finance review form without saving it', () => {
    const store = createStore({ getItem: () => null, setItem() {}, removeItem() {} }); const ledger = createLedger({ getItem: () => null, setItem() {}, removeItem() {} });
    const transcript = 'आज खतासाठी 25,000 रुपये खर्च झाले';
    const h = renderToString(<DiaryScreen entries={[]} store={store} ledger={ledger} ledgerRecs={[]} refresh={noop} refreshLedger={noop} tr={tr} lang="mr" tab="ledger" setTab={noop} initialLedgerText={transcript} />);
    expect(h).toContain(transcript); expect(h).toContain(tr('ledger.review')); expect(h).not.toContain(tr('ledger.confirmTitle')); expect(store.list()).toHaveLength(0); expect(ledger.list()).toHaveLength(0);
  });
  it('renders no more than four plan cards, labelled estimates, and only matching farmer records', () => {
    const crop = { cropId: 'maize', name: 'Maize', suitability: 'May suit local conditions.', cost: { min: 8000, max: 10000 }, marketPrice: null, grossRevenue: null, risks: ['Rain may vary.'] };
    const plan = { crops: Array.from({ length: 5 }, (_, i) => ({ ...crop, cropId: `crop${i}`, name: `Crop ${i}` })), recordedFinanceByCrop: { crop0: { income: 2500, expense: 900, count: 2 } }, caveats: 'Approximate.' };
    const h = renderToString(<CropPlanCard plan={plan} summary="Options to discuss." tr={tr} lang="en" />);
    expect((h.match(/class="crop-plan-card"/g) || [])).toHaveLength(4); expect(h).toContain(tr('plan.costLabel')); expect(h).toContain('₹8,000–₹10,000'); expect(h).toContain('₹2,500'); expect(h).toContain(tr('plan.ownRecords')); expect(h).toContain(tr('plan.recordedExpense')); expect(h).toContain(tr('plan.recordedIncome'));
    const noCost = renderToString(<CropPlanCard plan={{ ...plan, crops: [{ ...crop, cost: null, marketPrice: null, grossRevenue: null }] }} summary="Options." tr={tr} lang="en" />);
    expect(noCost).toContain(tr('plan.costLabel')); expect(noCost).toContain(tr('plan.costUnavailable')); expect(noCost).toContain(tr('plan.revenueUnavailable'));
  });
  it('renders explicit unavailable estimates instead of empty expected-income claims', () => {
    const h = renderToString(<CropPlanCard plan={{ crops: [], caveats: 'No verified district data.' }} summary={tr('plan.noOptionsSpoken')} tr={tr} lang="mr" />);
    expect(h).toContain(tr('plan.noOptions')); expect(h).toContain('No verified district data.'); expect(h).not.toContain('उत्पन्नाचा अंदाज येईल');
  });
  it('renders dated official onion yield evidence and labels unconnected cost and market inputs unavailable', () => {
    const crop = { cropId: 'onion', name: 'कांदा (भिमा लाल, रब्बी)', suitability: 'ICAR suitability note.', soilNote: 'ICAR soil note.', yield: { tonnesPerHa: { min: 30, max: 32 }, variety: 'भिमा लाल', season: 'रब्बी', source: { name: 'ICAR', year: 2022, url: 'https://icar.gov.in/en/node/18537' } }, cost: null, marketPrice: null, grossRevenue: null, assumptions: ['Benchmark only.'], risks: ['Local conditions vary.'], missing: ['No verified price.'], source: { name: 'ICAR advisory', year: 2022, url: 'https://icar.gov.in/advisory' } };
    const html = renderToString(<CropPlanCard plan={{ crops: [crop], caveats: 'Gross revenue not calculated.' }} summary="Unavailable." tr={tr} lang="mr" />);
    expect(html).toContain('30–32'); expect(html).toContain('ICAR'); expect(html).toContain('2022'); expect(html).toContain(tr('plan.costUnavailable')); expect(html).toContain(tr('plan.marketUnavailable')); expect(html).toContain(tr('plan.revenueUnavailable')); expect(html).toContain('href="https://icar.gov.in/en/node/18537"');
  });
  it('combines transaction type, period and crop filters while totals stay data-based', () => {
    const today = '2026-12-10';
    const rows = [
      { id: '1', type: 'expense', amount: 7000, crop: 'cotton', date: today, createdAt: 1, confirmed: true },
      { id: '2', type: 'income', amount: 6000, crop: 'cotton', date: today, createdAt: 2, confirmed: true },
      { id: '3', type: 'expense', amount: 5000, crop: 'sugarcane', date: today, confirmed: true },
      { id: '4', type: 'expense', amount: 4000, crop: 'maize', date: today, confirmed: true },
      { id: '5', type: 'expense', amount: 3000, crop: 'jowar', date: today, confirmed: true },
      { id: '6', type: 'expense', amount: 2000, crop: 'wheat', date: today, confirmed: true },
      { id: '7', type: 'expense', amount: 1000, crop: 'soybean', date: today, confirmed: true },
      { id: '8', type: 'expense', amount: 9000, crop: 'cotton', date: '2026-11-30', confirmed: true },
      { id: '9', type: 'expense', amount: 8000, crop: 'onion', date: today, confirmed: true },
    ];
    expect(selectTransactionRows(rows, { period: 'month', crop: 'cotton', type: 'expense', today }).map((row) => row.id)).toEqual(['1']);
    expect(selectTransactionRows(rows, { period: 'month', crop: 'cotton', type: 'all', today }).map((row) => row.id)).toEqual(['2', '1']);
    const store = createStore({ getItem: () => null, setItem() {}, removeItem() {} }); const ledger = createLedger({ getItem: () => null, setItem() {}, removeItem() {} });
    const p = { entries: [], store, ledger, ledgerRecs: rows.slice(0, 7), refresh: noop, refreshLedger: noop, tr, lang: 'mr', setTab: noop };
    const h = renderToString(<DiaryScreen {...p} tab="ledger" />);
    expect(h).toContain('₹22,000'); expect(h).toContain(tr('crop.soybean')); expect(h).toContain('₹1,000'); expect(h).not.toContain('<svg');
  });
  it('weather panel: fresh, stale, unavailable, loading', () => {
    const w = { temp: 30, wind: 8, rain: 40, code: 61, days: [{ code: 1, max: 33, min: 22, rain: 20 }, { code: 61, max: 30, min: 21, rain: 70 }] };
    const fresh = renderToString(<WeatherPanel compact view={{ state: 'fresh', w }} tr={tr} lang="mr" onOpen={noop} />); expect(fresh).toContain('30°C'); expect(fresh).toContain(tr('weather.today')); expect(fresh).toContain(tr('weather.tomorrow')); expect(fresh).toContain(tr('home.weatherBtn'));
    const en = (k, v) => t('en', k, v); const stale = renderToString(<WeatherPanel view={{ state: 'stale', w, at: 1 }} tr={en} lang="en" onRefresh={noop} />); expect(stale).toContain('Old information (last updated:'); expect(stale).toContain('30°C');
    expect(renderToString(<WeatherPanel view={{ state: 'unavailable' }} tr={tr} lang="mr" onRefresh={noop} />)).toContain(tr('weather.unavailable'));
    expect(renderToString(<WeatherPanel view={{ loading: true }} tr={tr} lang="mr" onRefresh={noop} />)).toContain(tr('weather.loading'));
  });
  it('confirm card: save disabled until complete; selects present', () => {
    const h = renderToString(<ConfirmCard pending={{ crop: null, activity: 'spraying', date: '2026-12-07' }} ready={false} saving={false} tr={tr} lang="mr" onEdit={noop} onSave={noop} onCancel={noop} />); expect(h).toMatch(/disabled=""[^>]*>[^<]*✅/); expect(h).toContain('<select'); expect(h).toContain(tr('voiceConfirm.answer')); expect(h).toContain('voice-confirm-mic');
    expect(renderToString(<ConfirmCard pending={{ crop: 'cotton', activity: 'spraying', date: '2026-12-07' }} ready saving tr={tr} lang="mr" onEdit={noop} onSave={noop} onCancel={noop} />)).toContain(tr('diary.saving'));
  });
  it('reminder card has add, later and opt-out', () => { const h = renderToString(<ReminderCard tr={tr} onAdd={noop} onLater={noop} onOptOut={noop} />); for (const k of ['reminder.text', 'reminder.add', 'reminder.later', 'reminder.optout']) expect(h).toContain(tr(k)); });
  it('schemes page starts with a privacy note and renders all verified official cards', () => { const h = renderToString(<SchemesScreen tr={tr} lang="mr" onBack={noop} />); expect(h).toContain(tr('schemes.privateNote')); expect(h).toContain(tr('schemes.start')); expect(h).toContain('https://pmkisan.gov.in/'); expect(h).toContain('https://pmfby.gov.in/'); expect(h).toContain('https://enam.gov.in/web/'); });
});
