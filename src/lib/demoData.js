import { totals } from './ledger.js';
import { addDays, todayISO } from './dateUtils.js';

const demoDiary = (today) => [
  { crop: 'onion', activity: 'irrigation', daysAgo: 3, note: 'डेमो: कांद्याला पाणी दिले.' },
  { crop: 'onion', activity: 'spraying', daysAgo: 6, note: 'डेमो: कांद्यावर फवारणी केली.' },
  { crop: 'sugarcane', activity: 'irrigation', daysAgo: 2, note: 'डेमो: उसाला पाणी दिले.' },
  { crop: 'sugarcane', activity: 'fertilizer', daysAgo: 9, note: 'डेमो: उसाला खत दिले.' },
  { crop: 'maize', activity: 'sowing', daysAgo: 12, note: 'डेमो: मक्याची पेरणी केली.' },
  { crop: 'cotton', activity: 'spraying', daysAgo: 5, note: 'डेमो: कापसावर फवारणी केली.' },
].map(({ daysAgo, ...record }) => ({ ...record, date: addDays(today, -daysAgo), demo: true, sample: true }));

const ledgerDate = (slot, today) => {
  const dayOfMonth = Number(today.slice(8, 10));
  if (dayOfMonth < 6) return addDays(today, slot - 25); // Spread across the previous 25 days.
  const day = 1 + Math.floor(((slot - 1) * (dayOfMonth - 1)) / 19);
  return `${today.slice(0, 7)}-${String(day).padStart(2, '0')}`;
};

const demoLedger = (today) => {
  const add = (type, crop, category, amount, slot, note, sale = null) => ({
    type, crop, category, amount, date: ledgerDate(slot, today), note: `डेमो — ${note}`,
    confirmed: true, demo: true, sample: true,
    ...(sale ? { quantity: sale.quantity, unit: sale.unit, pricePerUnit: amount / sale.quantity } : {}),
  });
  return [
    add('expense', 'onion', 'seeds', 12000, 1, 'बियाणे'),
    add('expense', 'onion', 'labour', 8000, 3, 'मजुरी'),
    add('expense', 'onion', 'fertilizer', 6500, 5, 'खत'),
    add('expense', 'onion', 'pesticide', 4000, 7, 'फवारणी 1'),
    add('expense', 'onion', 'pesticide', 6000, 10, 'फवारणी 2'),
    add('income', 'onion', 'crop_sale', 30000, 13, 'विक्री 1', { quantity: 10, unit: 'quintal' }),
    add('income', 'onion', 'crop_sale', 45000, 17, 'विक्री 2', { quantity: 15, unit: 'quintal' }),

    add('expense', 'sugarcane', 'seeds', 40000, 2, 'बेणे'),
    add('expense', 'sugarcane', 'labour', 15000, 4, 'मजुरी'),
    add('expense', 'sugarcane', 'fertilizer', 12000, 6, 'खत'),
    add('expense', 'sugarcane', 'pesticide', 5000, 8, 'फवारणी 1'),
    add('expense', 'sugarcane', 'pesticide', 3500, 11, 'फवारणी 2'),
    add('expense', 'sugarcane', 'irrigation', 4000, 12, 'सिंचन'),
    add('income', 'sugarcane', 'crop_sale', 50000, 14, 'विक्री 1', { quantity: 10, unit: 'tonne' }),
    add('income', 'sugarcane', 'crop_sale', 20000, 18, 'विक्री 2', { quantity: 4, unit: 'tonne' }),

    add('expense', 'maize', 'seeds', 5000, 2, 'बियाणे'),
    add('expense', 'maize', 'labour', 6000, 5, 'मजुरी'),
    add('expense', 'maize', 'fertilizer', 4500, 9, 'खत'),
    add('expense', 'maize', 'pesticide', 2000, 12, 'फवारणी'),
    add('income', 'maize', 'crop_sale', 22000, 15, 'विक्री', { quantity: 11, unit: 'quintal' }),
  ];
};

export function createDemoData(today = todayISO()) { return { diary: demoDiary(today), ledger: demoLedger(today) }; }
// Convenient current-date snapshots for display and existing consumers. Loading always rebuilds dates.
export const DEMO_DIARY = createDemoData().diary;
export const DEMO_LEDGER = createDemoData().ledger;

export function shouldAutoLoadDemo(search = '', alreadyHandled = false, alreadyLoaded = false) {
  return !alreadyHandled && !alreadyLoaded && new URLSearchParams(String(search || '')).get('demo') === '1';
}

export function loadDemoData(store, ledger, today = todayISO()) {
  if (store.list().some((row) => row.demo === true || row.sample === true) || ledger.list().some((row) => row.demo === true || row.sample === true)) return false;
  const data = createDemoData(today);
  data.diary.forEach((entry) => store.add(entry));
  data.ledger.forEach((record) => ledger.add(record));
  return true;
}

export function resetDemoData(store, ledger) {
  store.replaceAll(store.list().filter((row) => row.demo !== true && row.sample !== true));
  ledger.replaceAll(ledger.list().filter((row) => row.demo !== true && row.sample !== true));
}

export function demoTotals(records) {
  const source = (records || DEMO_LEDGER).filter((record) => record.demo === true || record.sample === true);
  return totals(source.filter((record) => record.confirmed !== false && record.status !== 'pending' && record.status !== 'cancelled'));
}
