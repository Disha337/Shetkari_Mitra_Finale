import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString as rts } from 'react-dom/server';
import App from '../App.jsx';
import { PhotoScreen } from '../components/PhotoScreen.jsx';
import { SettingsScreen } from '../components/SettingsScreen.jsx';
import { DiaryScreen, FinanceBarGraph } from '../components/DiaryScreen.jsx';
import { WeatherPanel } from '../components/WeatherPanel.jsx';
import { ConfirmCard } from '../components/ConfirmCard.jsx';
import { SchemesScreen } from '../components/SchemesScreen.jsx';
import { ReminderCard } from '../components/common.jsx';
import { t } from '../i18n/index.js';
import { createStore } from '../lib/storage.js';
import { createLedger } from '../lib/ledger.js';

const renderToString = (el) => rts(el).replace(/<!-- -->/g, '');
const setLS = (lang) => { const m = lang ? { 'shetkari.lang.v1': lang } : {}; globalThis.localStorage = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => delete m[k] }; };
beforeEach(() => setLS());
describe('Home screen content (server-render smoke test, no browser)', () => {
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
  it('settings has language, demo, reset, samples, voice controls', () => { const h = renderToString(<SettingsScreen tr={tr} lang="mr" setLang={noop} onSample={noop} onDemo={noop} onReset={noop} reminderOn setReminderOn={noop} />); for (const k of ['settings.language', 'settings.demo', 'settings.reset', 'sample.1', 'speech.mute', 'speech.replay', 'speech.stop']) expect(h, k).toContain(tr(k)); });
  it('demo settings identify the sample dataset and provide exit/reset controls', () => {
    const h = renderToString(<SettingsScreen tr={tr} lang="mr" setLang={noop} onSample={noop} onDemo={noop} onReset={noop} onResetDemo={noop} onExitDemo={noop} demoMode reminderOn setReminderOn={noop} />);
    expect(h).toContain(tr('demo.sampleData')); expect(h).toContain(tr('settings.demoExit')); expect(h).toContain(tr('settings.demoReset'));
  });
  it('diary has the second tab and the ledger/Khata sits behind it', () => {
    const store = createStore({ getItem: () => null, setItem() {}, removeItem() {} }); const ledger = createLedger({ getItem: () => null, setItem() {}, removeItem() {} });
    const p = { entries: [], store, ledger, ledgerRecs: [{ id: '1', type: 'income', amount: 500, date: '2026-12-01', createdAt: 1 }], refresh: noop, refreshLedger: noop, tr, lang: 'mr', setTab: noop };
    const a = renderToString(<DiaryScreen {...p} tab="entries" />); expect(a).toContain(tr('diary.tabLedger')); expect(a).not.toContain(tr('ledger.khata'));
    const b = renderToString(<DiaryScreen {...p} tab="ledger" />); expect(b).toContain(tr('ledger.khata')); expect(b).toContain('₹500');
  });
  it('finance screen shows one summary, both labelled graphs and a collapsed manual form', () => {
    const store = createStore({ getItem: () => null, setItem() {}, removeItem() {} }); const ledger = createLedger({ getItem: () => null, setItem() {}, removeItem() {} });
    const p = { entries: [], store, ledger, ledgerRecs: [{ id: '1', type: 'expense', amount: 2000, crop: 'sugarcane', category: 'fertilizer', date: '2026-12-09', confirmed: true }, { id: '2', type: 'income', amount: 3000, crop: 'sugarcane', category: 'crop_sale', date: '2026-12-09', confirmed: true }], refresh: noop, refreshLedger: noop, tr, lang: 'mr', setTab: noop };
    const h = renderToString(<DiaryScreen {...p} tab="ledger" />); expect(h).not.toContain(tr('ledger.periodSummaries')); expect(h).toContain(tr('ledger.incomeByCrop')); expect(h).toContain(tr('ledger.expenseByCrop')); expect((h.match(/<svg/g) || [])).toHaveLength(2);
    expect(h).toContain('id="expense-graph"'); expect(h).toContain('id="income-graph"'); expect(h).toContain(tr('ledger.addRecord')); expect(h).toContain('<details'); expect(h).toContain(tr('ledger.manualEntry'));
    expect(h).toContain(tr('ledger.farmSummary'));
  });
  it('renders a labelled standalone financial graph with a text alternative', () => {
    const h = renderToString(<FinanceBarGraph title="Expenses" rows={[{ crop: 'sugarcane', label: 'Sugarcane', value: 2000 }]} color="#b71c1c" />);
    expect(h).toContain('<svg'); expect(h).toContain('Expenses: Sugarcane ₹2,000'); expect(h).toContain('Sugarcane'); expect(h).toContain('₹2,000');
  });
  it('weather panel: fresh, stale, unavailable, loading', () => {
    const w = { temp: 30, wind: 8, rain: 40, code: 61, days: [{ code: 1, max: 33, min: 22, rain: 20 }, { code: 61, max: 30, min: 21, rain: 70 }] };
    const fresh = renderToString(<WeatherPanel compact view={{ state: 'fresh', w }} tr={tr} lang="mr" onOpen={noop} />); expect(fresh).toContain('30°C'); expect(fresh).toContain(tr('weather.today')); expect(fresh).toContain(tr('weather.tomorrow')); expect(fresh).toContain(tr('home.weatherBtn'));
    const en = (k, v) => t('en', k, v); const stale = renderToString(<WeatherPanel view={{ state: 'stale', w, at: 1 }} tr={en} lang="en" onRefresh={noop} />); expect(stale).toContain('Old information (last updated:'); expect(stale).toContain('30°C');
    expect(renderToString(<WeatherPanel view={{ state: 'unavailable' }} tr={tr} lang="mr" onRefresh={noop} />)).toContain(tr('weather.unavailable'));
    expect(renderToString(<WeatherPanel view={{ loading: true }} tr={tr} lang="mr" onRefresh={noop} />)).toContain(tr('weather.loading'));
  });
  it('confirm card: save disabled until complete; selects present', () => {
    const h = renderToString(<ConfirmCard pending={{ crop: null, activity: 'spraying', date: '2026-12-07' }} ready={false} saving={false} tr={tr} lang="mr" onEdit={noop} onSave={noop} onCancel={noop} />); expect(h).toMatch(/disabled=""[^>]*>[^<]*✅/); expect(h).toContain('<select');
    expect(renderToString(<ConfirmCard pending={{ crop: 'cotton', activity: 'spraying', date: '2026-12-07' }} ready saving tr={tr} lang="mr" onEdit={noop} onSave={noop} onCancel={noop} />)).toContain(tr('diary.saving'));
  });
  it('reminder card has add, later and opt-out', () => { const h = renderToString(<ReminderCard tr={tr} onAdd={noop} onLater={noop} onOptOut={noop} />); for (const k of ['reminder.text', 'reminder.add', 'reminder.later', 'reminder.optout']) expect(h).toContain(tr(k)); });
  it('schemes page starts with a privacy note and renders all verified official cards', () => { const h = renderToString(<SchemesScreen tr={tr} lang="mr" onBack={noop} />); expect(h).toContain(tr('schemes.privateNote')); expect(h).toContain(tr('schemes.start')); expect(h).toContain('https://pmkisan.gov.in/'); expect(h).toContain('https://pmfby.gov.in/'); expect(h).toContain('https://enam.gov.in/web/'); });
});
