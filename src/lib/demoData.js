import { totals } from './ledger.js';

export const DEMO_DIARY = [
  { crop: 'sugarcane', activity: 'irrigation', date: '2026-12-09' },
  { crop: 'cotton', activity: 'inspection', date: '2026-12-08' },
  { crop: 'maize', activity: 'inspection', date: '2026-12-07' },
  { crop: 'jowar', activity: 'weeding', date: '2026-12-06' },
  { crop: 'wheat', activity: 'sowing', date: '2026-12-05' },
  { crop: 'vegetable', activity: 'irrigation', date: '2026-12-04' },
];

export const DEMO_LEDGER = [
  { type: 'expense', crop: 'sugarcane', category: 'fertilizer', amount: 2000, date: '2026-12-09', note: 'खत' },
  { type: 'expense', crop: 'cotton', category: 'labour', amount: 1500, date: '2026-12-08', note: 'मजुरी' },
  { type: 'expense', crop: 'maize', category: 'seeds', amount: 1200, date: '2026-12-07', note: 'बियाणे' },
  { type: 'expense', crop: 'onion', category: 'irrigation', amount: 800, date: '2026-12-06', note: 'पाणीपट्टी' },
  { type: 'expense', crop: 'cotton', category: 'transport', amount: 500, date: '2026-12-05', note: 'वाहतूक' },
  { type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 25000, date: '2026-12-09', note: 'पीक विक्री' },
  { type: 'income', crop: 'cotton', category: 'crop_sale', amount: 18000, date: '2026-12-08', note: 'पीक विक्री' },
  { type: 'income', crop: 'maize', category: 'crop_sale', amount: 12000, date: '2026-12-07', note: 'पीक विक्री' },
  { type: 'income', crop: 'onion', category: 'crop_sale', amount: 3000, date: '2026-12-05', note: 'कांदा विक्री' },
];

export function loadDemoData(store, ledger) {
  const existingDiarySamples = store.list().filter((e) => e.sample);
  const existingLedgerSamples = ledger.list().filter((r) => r.sample);
  if (existingDiarySamples.length >= DEMO_DIARY.length && existingLedgerSamples.length >= DEMO_LEDGER.length) return false;
  // Upgrade incomplete sample data from an earlier demo version. This storage is isolated from farmer records.
  if (existingDiarySamples.length || existingLedgerSamples.length) resetDemoData(store, ledger);
  DEMO_DIARY.forEach((entry) => store.add({ ...entry, sample: true }));
  DEMO_LEDGER.forEach((record) => ledger.add({ ...record, confirmed: true, sample: true }));
  return true;
}

export function resetDemoData(store, ledger) {
  store.clear(); ledger.clear();
}

export function demoTotals(records) {
  const source = records ? records.filter((record) => record.sample === true) : DEMO_LEDGER;
  return totals(source.filter((record) => record.confirmed !== false && record.status !== 'pending' && record.status !== 'cancelled'));
}
