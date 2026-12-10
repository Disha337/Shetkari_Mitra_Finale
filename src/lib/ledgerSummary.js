import { addDays } from './dateUtils.js';

export function periodBounds(period, today) {
  if (period === 'week') return { start: addDays(today, -6), end: today };
  if (period === 'year') return { start: `${today.slice(0, 4)}-01-01`, end: today };
  return { start: `${today.slice(0, 7)}-01`, end: today };
}
const confirmed = (r) => r?.confirmed !== false && r?.status !== 'pending' && r?.status !== 'cancelled';
export function filterLedger(records = [], { period = 'month', crop = '', today } = {}) {
  const { start, end } = periodBounds(period, today);
  return records.filter((r) => confirmed(r) && typeof r.date === 'string' && r.date >= start && r.date <= end && (!crop || (r.crop || 'other') === crop));
}
export function ledgerByCrop(records = [], type, cropLabels = {}) {
  const ids = [...new Set(records.filter(confirmed).map((r) => r.crop || 'other'))];
  return ids.map((id) => ({ crop: id, label: cropLabels[id] || id, value: records.filter((r) => confirmed(r) && (r.crop || 'other') === id && r.type === type).reduce((s, r) => s + (Number(r.amount) || 0), 0) }));
}
export function largestExpenseCategory(records = []) {
  const sums = new Map();
  for (const r of records) if (confirmed(r) && r.type === 'expense') sums.set(r.category || 'other', (sums.get(r.category || 'other') || 0) + (Number(r.amount) || 0));
  return [...sums.entries()].sort((a, b) => b[1] - a[1])[0] || null;
}

/** Code-only observations over confirmed records in the already selected period. */
export function ledgerObservations(records = [], cropIds = [], cropLabels = {}, categoryLabels = {}) {
  const saved = records.filter(confirmed);
  const expenses = saved.filter((r) => r.type === 'expense');
  const byCrop = new Map();
  for (const r of saved) {
    const id = r.crop || 'other'; const sums = byCrop.get(id) || { income: 0, expense: 0 };
    if (r.type === 'expense') sums.expense += Number(r.amount) || 0;
    if (r.type === 'income') sums.income += Number(r.amount) || 0;
    byCrop.set(id, sums);
  }
  const highest = [...byCrop.entries()].filter(([, sums]) => sums.expense > 0).sort((a, b) => b[1].expense - a[1].expense)[0];
  const topCategory = largestExpenseCategory(saved); const allExpense = expenses.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const labelCrop = (id) => cropLabels[id] || id;
  const configuredCrops = [...new Set(cropIds.map((c) => typeof c === 'string' ? c : c.id))];
  return {
    hasRecords: saved.length > 0,
    highestExpenseCrop: highest ? { crop: highest[0], label: labelCrop(highest[0]), amount: highest[1].expense } : null,
    largestCategory: topCategory && allExpense > 0 ? { category: topCategory[0], label: categoryLabels[topCategory[0]] || topCategory[0], amount: topCategory[1], share: Math.round((topCategory[1] / allExpense) * 100) } : null,
    recordedLossCrops: [...byCrop.entries()].filter(([, sums]) => sums.expense > sums.income).map(([crop]) => ({ crop, label: labelCrop(crop) })),
    expenseWithoutIncomeCrops: [...byCrop.entries()].filter(([, sums]) => sums.expense > 0 && sums.income === 0).map(([crop]) => ({ crop, label: labelCrop(crop) })),
    noRecordsCrops: configuredCrops.filter((crop) => !byCrop.has(crop)).map((crop) => ({ crop, label: labelCrop(crop) })),
  };
}
