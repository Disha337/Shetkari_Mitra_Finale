import { describe, it, expect } from 'vitest';
import { createStore, DEMO_DIARY_KEY } from '../lib/storage.js';
import { createLedger, DEMO_LEDGER_KEY } from '../lib/ledger.js';
import { DEMO_DIARY, DEMO_LEDGER, demoTotals, loadDemoData, resetDemoData } from '../lib/demoData.js';
import { createDemoData, shouldAutoLoadDemo } from '../lib/demoData.js';
import { todayISO, addDays } from '../lib/dateUtils.js';
import { createFlow } from '../lib/flow.js';
import { totals } from '../lib/ledger.js';
import { cropBreakdown } from '../lib/ledgerSummary.js';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { DiaryScreen } from '../components/DiaryScreen.jsx';

const memory = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => delete m[k] }; };
describe('separate offline demo dataset', () => {
  it('ships exactly the specified diary and expense/income samples with every demo flag set', () => {
    const today = todayISO(); const data = createDemoData(today);
    expect(data.diary).toHaveLength(6); expect(data.ledger).toHaveLength(20);
    expect(data.diary.map(({ crop, activity, date, note }) => [crop, activity, date, note])).toEqual([
      ['onion', 'irrigation', addDays(today, -3), expect.stringContaining('डेमो')], ['onion', 'spraying', addDays(today, -6), expect.stringContaining('डेमो')],
      ['sugarcane', 'irrigation', addDays(today, -2), expect.stringContaining('डेमो')], ['sugarcane', 'fertilizer', addDays(today, -9), expect.stringContaining('डेमो')],
      ['maize', 'sowing', addDays(today, -12), expect.stringContaining('डेमो')], ['cotton', 'spraying', addDays(today, -5), expect.stringContaining('डेमो')],
    ]);
    expect(data.diary.every((row) => row.demo === true)).toBe(true);
    expect(new Set(data.ledger.map((row) => row.crop))).toEqual(new Set(['onion', 'sugarcane', 'maize']));
    expect(data.ledger.every((row) => row.demo === true && row.confirmed === true)).toBe(true);
    expect(demoTotals(data.ledger)).toEqual({ income: 167000, expense: 133500, balance: 33500, count: 20 });
  });
  it('does not load by default and only auto-loads once for ?demo=1', () => {
    const ls = memory(); const demoStore = createStore(ls, DEMO_DIARY_KEY); const demoLedger = createLedger(ls, DEMO_LEDGER_KEY);
    expect(demoStore.list()).toEqual([]); expect(demoLedger.list()).toEqual([]);
    expect(shouldAutoLoadDemo('', false, false)).toBe(false); expect(shouldAutoLoadDemo('?demo=0', false, false)).toBe(false);
    expect(shouldAutoLoadDemo('?demo=1', false, false)).toBe(true); expect(shouldAutoLoadDemo('?demo=1', true, false)).toBe(false); expect(shouldAutoLoadDemo('?demo=1', false, true)).toBe(false);
    expect(loadDemoData(demoStore, demoLedger, todayISO())).toBe(true); expect(loadDemoData(demoStore, demoLedger, todayISO())).toBe(false);
    expect(demoStore.list()).toHaveLength(6); expect(demoLedger.list()).toHaveLength(20);
  });
  it('loads once alongside real storage, preserves demo flags and removes only demo rows', () => {
    const ls = memory(); const realStore = createStore(ls); const realLedger = createLedger(ls);
    const demoStore = createStore(ls, DEMO_DIARY_KEY); const demoLedger = createLedger(ls, DEMO_LEDGER_KEY);
    realStore.add({ crop: 'cotton', activity: 'irrigation', date: '2026-12-09' });
    realLedger.add({ type: 'expense', amount: 99, date: '2026-12-09' });
    expect(loadDemoData(demoStore, demoLedger)).toBe(true);
    expect(loadDemoData(demoStore, demoLedger)).toBe(false);
    expect(realStore.list()).toHaveLength(1); expect(realLedger.list()).toHaveLength(1);
    expect(demoStore.list()).toHaveLength(6); expect(demoLedger.list()).toHaveLength(20);
    expect(demoStore.list().every((r) => r.demo === true)).toBe(true); expect(demoLedger.list().every((r) => r.demo === true && r.confirmed)).toBe(true);
    expect(demoTotals(demoLedger.list())).toEqual({ income: 167000, expense: 133500, balance: 33500, count: 20 });
    resetDemoData(demoStore, demoLedger);
    expect(demoStore.list()).toHaveLength(0); expect(demoLedger.list()).toHaveLength(0);
    expect(realStore.list()).toHaveLength(1); expect(realLedger.list()).toHaveLength(1);
    expect(loadDemoData(demoStore, demoLedger)).toBe(true);
  });
  it('calculates exact per-crop totals and chart rows through real ledger functions', () => {
    const ls = memory(); const ledger = createLedger(ls, DEMO_LEDGER_KEY);
    for (const record of DEMO_LEDGER) ledger.add(record);
    const records = ledger.list(); const rows = cropBreakdown(records, { sale: 'विक्री' });
    const totalsByCrop = Object.fromEntries(rows.map((row) => [row.crop, { expense: row.expenseTotal, income: row.incomeTotal, difference: row.difference }]));
    expect(totalsByCrop).toEqual({ onion: { expense: 36500, income: 75000, difference: 38500 }, sugarcane: { expense: 79500, income: 70000, difference: -9500 }, maize: { expense: 17500, income: 22000, difference: 4500 } });
    expect(totals(records)).toEqual({ expense: 133500, income: 167000, balance: 33500, count: 20 });
    expect(rows.find((row) => row.crop === 'sugarcane').difference).toBe(-9500);
    for (const crop of ['onion', 'sugarcane']) {
      const row = rows.find((item) => item.crop === crop);
      expect(row.expenseItems.filter((item) => item.category === 'pesticide').map((item) => item.description)).toEqual(['डेमो — फवारणी 1', 'डेमो — फवारणी 2']);
      expect(row.incomeItems.map((item) => item.description)).toEqual([`डेमो — ${crop === 'onion' ? 'विक्री' : 'विक्री'} 1`, `डेमो — ${crop === 'onion' ? 'विक्री' : 'विक्री'} 2`]);
    }
    const tr = (key) => key.startsWith('crop.') ? key.slice(5) : key;
    const store = createStore(ls, DEMO_DIARY_KEY);
    const html = renderToString(React.createElement(DiaryScreen, { entries: DEMO_DIARY, store, ledger, ledgerRecs: records, refresh: () => {}, refreshLedger: () => {}, tr, lang: 'mr', tab: 'ledger', setTab: () => {}, hasDemoData: true, demoNoticeVisible: true }));
    expect((html.match(/class="crop-chart-row"/g) || [])).toHaveLength(3);
  });
  it('routes sample diary and ledger questions to the exact saved demo values', () => {
    const ls = memory(); const store = createStore(ls, DEMO_DIARY_KEY); const ledger = createLedger(ls, DEMO_LEDGER_KEY); const today = todayISO();
    loadDemoData(store, ledger, today);
    const flow = createFlow({ store, ledger, today: () => today, getLang: () => 'mr' });
    expect(flow.handle('कांद्याला पाणी कधी दिले?').reply).toContain(addDays(today, -3));
    expect(flow.handle('कांद्याला पाणी कधी दिले?').reply).toContain('नमुना');
    expect(flow.handle('कांद्याला किती खर्च झाला?').reply).toContain('₹36,500');
    expect(flow.handle('कांद्याला किती खर्च झाला?').reply).toContain('नमुना डेटा समाविष्ट');
    expect(flow.handle('मी उसाला शेवटचे खत कधी दिले?').reply).toContain(addDays(today, -9));
  });
  it('moves legacy sample diary rows out of real storage without deleting genuine entries', () => {
    const ls = memory();
    ls.setItem('shetkari.diary.v1', JSON.stringify([{ id: 'real', crop: 'cotton', activity: 'sowing', date: '2026-12-01' }, { id: 'sample-old', sample: true, crop: 'maize', activity: 'irrigation', date: '2026-12-02' }]));
    const real = createStore(ls); const demo = createStore(ls, DEMO_DIARY_KEY);
    expect(real.list().map((e) => e.id)).toEqual(['real']); expect(demo.list().map((e) => e.id)).toEqual(['sample-old']);
  });
  it('does not permit the old demo helper to insert samples into the real diary', () => {
    const real = createStore(memory()); expect(real.addDemo('2026-12-09', () => '2026-12-08')).toBe(false); expect(real.list()).toEqual([]);
  });
});
