import { describe, it, expect } from 'vitest';
import { cropBreakdown, filterLedger, ledgerByCrop, largestExpenseCategory, ledgerObservations, periodBounds, topCropRows } from '../lib/ledgerSummary.js';

const rows = [
  { type: 'expense', crop: 'cotton', category: 'fertilizer', amount: 100, date: '2026-12-08' },
  { type: 'expense', crop: 'cotton', category: 'labour', amount: 50, date: '2026-12-02' },
  { type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 500, date: '2026-11-20' },
  { type: 'income', crop: 'maize', category: 'crop_sale', amount: 900, date: '2025-12-01' },
  { type: 'expense', crop: 'cotton', category: 'pesticide', amount: 800, date: '2026-12-09', confirmed: false },
];
describe('ledger summary filters and crop totals', () => {
  it('builds isolated confirmed-only crop items with chronological category and sale numbering', () => {
    const records = [
      { id: 'spray-2', type: 'expense', crop: 'sugarcane', category: 'pesticide', amount: 4000, date: '2026-12-08', confirmed: true, note: 'Second spray' },
      { id: 'seed', type: 'expense', crop: 'onion', category: 'seeds', amount: 40000, date: '2026-12-01', confirmed: true },
      { id: 'spray-1', type: 'expense', crop: 'sugarcane', category: 'pesticide', amount: 2500, date: '2026-12-02', confirmed: true, note: 'First spray' },
      { id: 'fertilizer', type: 'expense', crop: 'sugarcane', category: 'fertilizer', amount: 1500, date: '2026-12-03', confirmed: true },
      { id: 'sale-2', type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 45000, date: '2026-12-09', confirmed: true, quantity: 10, unit: 'tonnes', pricePerUnit: 4500 },
      { id: 'sale-1', type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 5000, date: '2026-12-05', confirmed: true },
      { id: 'pending', type: 'expense', crop: 'sugarcane', category: 'pesticide', amount: 999999, date: '2026-12-06', confirmed: false },
      { id: 'cancelled', type: 'income', crop: 'sugarcane', amount: 999999, date: '2026-12-06', confirmed: true, status: 'cancelled' },
    ];
    const labels = { sale: 'Sale', crops: { sugarcane: 'Sugarcane', onion: 'Onion' }, categories: { pesticide: 'Spraying', fertilizer: 'Fertilizer', seeds: 'Seeds' } };
    const breakdown = cropBreakdown(records, labels); const cane = breakdown.find((crop) => crop.crop === 'sugarcane'); const onion = breakdown.find((crop) => crop.crop === 'onion');
    expect(cane).toMatchObject({ crop: 'sugarcane', expenseTotal: 8000, incomeTotal: 50000, difference: 42000, largestCategory: { category: 'pesticide', amount: 6500, percentage: 81 } });
    expect(cane.expenseItems.map((item) => [item.category, item.order, item.date])).toEqual([['pesticide', 1, '2026-12-02'], ['fertilizer', 1, '2026-12-03'], ['pesticide', 2, '2026-12-08']]);
    expect(cane.expenseItems[0].label).toBe('Spraying 1');
    expect(cane.incomeItems.map((item) => [item.label, item.date])).toEqual([['Sale 1', '2026-12-05'], ['Sale 2', '2026-12-09']]);
    expect(cane.incomeItems[1]).toMatchObject({ quantity: 10, unit: 'tonnes', pricePerUnit: 4500 });
    expect(onion).toMatchObject({ crop: 'onion', expenseTotal: 40000, incomeTotal: 0, difference: -40000 });
    expect(breakdown.some((crop) => crop.crop === 'cotton')).toBe(false);
  });
  it('keeps records without a crop under other and honors the already-selected period/crop records', () => {
    const selected = filterLedger([
      { id: 'in-period', type: 'expense', amount: 20, category: 'labour', date: '2026-12-08', confirmed: true },
      { id: 'old', type: 'expense', crop: 'onion', amount: 999, category: 'seeds', date: '2026-10-01', confirmed: true },
    ], { period: 'month', crop: '', today: '2026-12-09' });
    expect(cropBreakdown(selected, { crops: { other: 'Other / unassigned' } })).toMatchObject([{ crop: 'other', cropLabel: 'Other / unassigned', expenseTotal: 20, difference: -20 }]);
  });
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
    expect(ledgerObservations([], ['cotton'])).toEqual({ hasRecords: false, highestExpenseCrop: null, largestCategory: null, recordedLossCrops: [], expenseWithoutIncomeCrops: [], noRecordsCrops: [{ crop: 'cotton', label: 'cotton' }], remainingNoRecordCropCount: 0 });
  });
  it('caps unrecorded crop names at three and reports the remainder count', () => {
    const result = ledgerObservations([], ['onion', 'cotton', 'maize', 'wheat', 'jowar', 'soybean'], { onion: 'Onion', cotton: 'Cotton', maize: 'Maize', wheat: 'Wheat', jowar: 'Jowar', soybean: 'Soybean' });
    expect(result.noRecordsCrops).toEqual([{ crop: 'onion', label: 'Onion' }, { crop: 'cotton', label: 'Cotton' }, { crop: 'maize', label: 'Maize' }]);
    expect(result.remainingNoRecordCropCount).toBe(3);
  });
  it('shows five highest crops by selected amount, expands to all, and leaves complete totals intact', () => {
    const crops = Array.from({ length: 7 }, (_, index) => ({ crop: `crop-${index}`, expenseTotal: (index + 1) * 100, incomeTotal: (7 - index) * 50 }));
    const expensesTop = topCropRows(crops, 'expense'); const incomeTop = topCropRows(crops, 'income'); const overviewTop = topCropRows(crops, 'combined');
    expect(expensesTop).toHaveLength(5); expect(expensesTop[0].crop).toBe('crop-6');
    expect(incomeTop).toHaveLength(5); expect(incomeTop[0].crop).toBe('crop-0');
    expect(overviewTop).toHaveLength(5); expect(topCropRows(crops, 'expense', true)).toHaveLength(7);
    expect(crops.reduce((sum, crop) => sum + crop.expenseTotal, 0)).toBe(2800);
    expect(crops.reduce((sum, crop) => sum + crop.incomeTotal, 0)).toBe(1400);
    expect(topCropRows(crops.slice(0, 5), 'expense')).toHaveLength(5);
  });
});
