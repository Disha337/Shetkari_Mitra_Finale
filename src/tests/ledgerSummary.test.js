import { describe, it, expect } from 'vitest';
import { filterLedger, ledgerByCrop, largestExpenseCategory, ledgerObservations, periodBounds } from '../lib/ledgerSummary.js';

const rows = [
  { type: 'expense', crop: 'cotton', category: 'fertilizer', amount: 100, date: '2026-12-08' },
  { type: 'expense', crop: 'cotton', category: 'labour', amount: 50, date: '2026-12-02' },
  { type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 500, date: '2026-11-20' },
  { type: 'income', crop: 'maize', category: 'crop_sale', amount: 900, date: '2025-12-01' },
  { type: 'expense', crop: 'cotton', category: 'pesticide', amount: 800, date: '2026-12-09', confirmed: false },
];
describe('ledger summary filters and crop totals', () => {
  it('uses the last seven calendar dates for weekly view', () => { expect(periodBounds('week', '2026-12-09')).toEqual({ start: '2026-12-03', end: '2026-12-09' }); expect(filterLedger(rows, { period: 'week', today: '2026-12-09' })).toHaveLength(1); });
  it('filters current month, current year and crop', () => {
    expect(filterLedger(rows, { period: 'month', today: '2026-12-09' })).toHaveLength(2);
    expect(filterLedger(rows, { period: 'year', today: '2026-12-09' })).toHaveLength(3);
    expect(filterLedger(rows, { period: 'year', crop: 'cotton', today: '2026-12-09' })).toHaveLength(2);
  });
  it('creates per-crop text summary rows and finds largest confirmed expense category', () => {
    const current = filterLedger(rows, { period: 'year', today: '2026-12-09' });
    expect(ledgerByCrop(current, 'expense', { cotton: 'कापूस' })).toContainEqual({ crop: 'cotton', label: 'कापूस', value: 150 });
    expect(largestExpenseCategory(current)).toEqual(['fertilizer', 100]);
  });
  it('reports code-computed crop and category observations from confirmed entries only', () => {
    const sample = [
      { type: 'expense', crop: 'cotton', category: 'fertilizer', amount: 300, confirmed: true },
      { type: 'expense', crop: 'onion', category: 'seeds', amount: 100, confirmed: true },
      { type: 'income', crop: 'cotton', category: 'crop_sale', amount: 200, confirmed: true },
      { type: 'expense', crop: 'maize', category: 'fertilizer', amount: 50, confirmed: false },
    ];
    expect(ledgerObservations(sample, ['cotton', 'onion', 'maize', 'wheat'], { cotton: 'Cotton', onion: 'Onion', maize: 'Maize', wheat: 'Wheat' })).toMatchObject({
      hasRecords: true, highestExpenseCrop: { crop: 'cotton', amount: 300 }, largestCategory: { category: 'fertilizer', amount: 300, share: 75 },
      recordedLossCrops: [{ crop: 'cotton' }, { crop: 'onion' }], expenseWithoutIncomeCrops: [{ crop: 'onion' }], noRecordsCrops: [{ crop: 'maize' }, { crop: 'wheat' }],
    });
  });
  it('returns empty observations for an empty ledger without invented totals', () => {
    expect(ledgerObservations([], ['cotton'])).toEqual({ hasRecords: false, highestExpenseCrop: null, largestCategory: null, recordedLossCrops: [], expenseWithoutIncomeCrops: [], noRecordsCrops: [{ crop: 'cotton', label: 'cotton' }] });
  });
});
