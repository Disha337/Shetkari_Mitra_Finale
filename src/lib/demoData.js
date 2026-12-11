import { totals } from './ledger.js';
import { todayISO } from './dateUtils.js';

const DEMO_TODAY = todayISO();
const demoDate = (day) => `${DEMO_TODAY.slice(0, 7)}-${String(Math.min(day, Number(DEMO_TODAY.slice(8, 10)))).padStart(2, '0')}`;

export const DEMO_DIARY = [
  { crop: 'onion', activity: 'irrigation', date: demoDate(10), note: 'डेमो नोंद' },
  { crop: 'onion', activity: 'inspection', date: demoDate(7), note: 'डेमो नोंद' },
  { crop: 'sugarcane', activity: 'irrigation', date: demoDate(9), note: 'डेमो नोंद' },
  { crop: 'sugarcane', activity: 'inspection', date: demoDate(6), note: 'डेमो नोंद' },
  { crop: 'cotton', activity: 'irrigation', date: demoDate(8), note: 'डेमो नोंद' },
  { crop: 'cotton', activity: 'inspection', date: demoDate(5), note: 'डेमो नोंद' },
];

export const DEMO_LEDGER = [
  { type: 'expense', crop: 'onion', category: 'seeds', amount: 1500, date: demoDate(1), note: 'डेमो — बियाणे' },
  { type: 'expense', crop: 'onion', category: 'labour', amount: 5000, date: demoDate(2), note: 'डेमो — मजुरी' },
  { type: 'expense', crop: 'onion', category: 'fertilizer', amount: 3400, date: demoDate(3), note: 'डेमो — खत' },
  { type: 'expense', crop: 'onion', category: 'pesticide', amount: 2200, date: demoDate(4), note: 'डेमो — फवारणी १' },
  { type: 'expense', crop: 'onion', category: 'pesticide', amount: 1800, date: demoDate(8), note: 'डेमो — फवारणी २' },
  { type: 'income', crop: 'onion', category: 'crop_sale', amount: 18000, date: demoDate(9), note: 'डेमो — कांदा विक्री १', quantity: 6, unit: 'quintal', pricePerUnit: 3000 },
  { type: 'income', crop: 'onion', category: 'crop_sale', amount: 22500, date: demoDate(10), note: 'डेमो — कांदा विक्री २', quantity: 9, unit: 'quintal', pricePerUnit: 2500 },
  { type: 'expense', crop: 'sugarcane', category: 'seeds', amount: 2800, date: demoDate(1), note: 'डेमो — बेणे' },
  { type: 'expense', crop: 'sugarcane', category: 'labour', amount: 8000, date: demoDate(2), note: 'डेमो — मजुरी' },
  { type: 'expense', crop: 'sugarcane', category: 'fertilizer', amount: 6500, date: demoDate(3), note: 'डेमो — खत' },
  { type: 'expense', crop: 'sugarcane', category: 'pesticide', amount: 1800, date: demoDate(4), note: 'डेमो — फवारणी १' },
  { type: 'expense', crop: 'sugarcane', category: 'pesticide', amount: 1900, date: demoDate(8), note: 'डेमो — फवारणी २' },
  { type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 30000, date: demoDate(9), note: 'डेमो — ऊस विक्री १', quantity: 10, unit: 'tonne', pricePerUnit: 3000 },
  { type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 22500, date: demoDate(10), note: 'डेमो — ऊस विक्री २', quantity: 7.5, unit: 'tonne', pricePerUnit: 3000 },
  { type: 'expense', crop: 'cotton', category: 'seeds', amount: 2200, date: demoDate(1), note: 'डेमो — बियाणे' },
  { type: 'expense', crop: 'cotton', category: 'labour', amount: 6000, date: demoDate(2), note: 'डेमो — मजुरी' },
  { type: 'expense', crop: 'cotton', category: 'fertilizer', amount: 4600, date: demoDate(3), note: 'डेमो — खत' },
  { type: 'expense', crop: 'cotton', category: 'pesticide', amount: 2400, date: demoDate(4), note: 'डेमो — फवारणी १' },
  { type: 'expense', crop: 'cotton', category: 'pesticide', amount: 2600, date: demoDate(8), note: 'डेमो — फवारणी २' },
  { type: 'income', crop: 'cotton', category: 'crop_sale', amount: 24000, date: demoDate(9), note: 'डेमो — कापूस विक्री १', quantity: 8, unit: 'quintal', pricePerUnit: 3000 },
  { type: 'income', crop: 'cotton', category: 'crop_sale', amount: 21000, date: demoDate(10), note: 'डेमो — कापूस विक्री २', quantity: 7, unit: 'quintal', pricePerUnit: 3000 },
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
