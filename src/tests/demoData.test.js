import { describe, it, expect } from 'vitest';
import { createStore, DEMO_DIARY_KEY } from '../lib/storage.js';
import { createLedger, DEMO_LEDGER_KEY } from '../lib/ledger.js';
import { DEMO_DIARY, DEMO_LEDGER, demoTotals, loadDemoData, resetDemoData } from '../lib/demoData.js';
import { todayISO } from '../lib/dateUtils.js';

const memory = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => delete m[k] }; };
describe('separate offline demo dataset', () => {
  it('ships current-month onion, sugarcane and cotton examples with varied costs and two sales per crop', () => {
    expect(DEMO_DIARY).toHaveLength(6); expect(DEMO_LEDGER).toHaveLength(21);
    expect(DEMO_DIARY[0]).toMatchObject({ crop: 'onion', activity: 'irrigation', date: expect.stringMatching(new RegExp(`^${todayISO().slice(0, 7)}-`)) });
    expect(new Set(DEMO_LEDGER.map((row) => row.crop))).toEqual(new Set(['onion', 'sugarcane', 'cotton']));
    for (const crop of ['onion', 'sugarcane', 'cotton']) {
      const entries = DEMO_LEDGER.filter((row) => row.crop === crop);
      expect(entries.filter((row) => row.type === 'expense' && row.category === 'pesticide')).toHaveLength(2);
      for (const category of ['seeds', 'labour', 'fertilizer']) expect(entries.filter((row) => row.type === 'expense' && row.category === category)).toHaveLength(1);
      expect(entries.filter((row) => row.type === 'income' && row.category === 'crop_sale')).toHaveLength(2);
      expect(entries.every((row) => row.note.includes('डेमो'))).toBe(true);
    }
    expect(DEMO_LEDGER.filter((row) => row.type === 'income').every((row) => row.quantity * row.pricePerUnit === row.amount)).toBe(true);
    expect(demoTotals()).toEqual({ income: 138000, expense: 52700, balance: 85300, count: 21 });
  });
  it('loads once into separate storage; reload is idempotent and reset allows reload', () => {
    const ls = memory(); const realStore = createStore(ls); const realLedger = createLedger(ls);
    const demoStore = createStore(ls, DEMO_DIARY_KEY); const demoLedger = createLedger(ls, DEMO_LEDGER_KEY);
    realStore.add({ crop: 'cotton', activity: 'irrigation', date: '2026-12-09' });
    realLedger.add({ type: 'expense', amount: 99, date: '2026-12-09' });
    expect(loadDemoData(demoStore, demoLedger)).toBe(true);
    expect(loadDemoData(demoStore, demoLedger)).toBe(false);
    expect(realStore.list()).toHaveLength(1); expect(realLedger.list()).toHaveLength(1);
    expect(demoStore.list()).toHaveLength(6); expect(demoLedger.list()).toHaveLength(21);
    expect(demoStore.list().every((r) => r.sample)).toBe(true); expect(demoLedger.list().every((r) => r.sample && r.confirmed)).toBe(true);
    expect(demoTotals(demoLedger.list())).toEqual({ income: 138000, expense: 52700, balance: 85300, count: 21 });
    resetDemoData(demoStore, demoLedger);
    expect(demoStore.list()).toHaveLength(0); expect(demoLedger.list()).toHaveLength(0);
    expect(realStore.list()).toHaveLength(1); expect(realLedger.list()).toHaveLength(1);
    expect(loadDemoData(demoStore, demoLedger)).toBe(true);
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
