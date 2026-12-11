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

const confirmedSaved = (row) => row?.confirmed === true && row?.status !== 'pending' && row?.status !== 'cancelled';
const cents = (value) => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) : 0;
const labelFor = (labels, kind, key) => {
  if (typeof labels?.[kind] === 'function') return labels[kind](key) || key;
  const table = labels?.[kind === 'category' ? 'categories' : 'crops'];
  return table?.[key] || labels?.[kind]?.[key] || key;
};

/** Pure per-crop breakdown over confirmed saved records already limited by the caller's filters. */
export function cropBreakdown(records = [], labels = {}) {
  const saved = records.filter((row) => confirmedSaved(row) && ['expense', 'income'].includes(row.type));
  const grouped = new Map();
  for (const row of saved) {
    const crop = row.crop || 'other';
    if (!grouped.has(crop)) grouped.set(crop, []);
    grouped.get(crop).push(row);
  }
  const chronological = (a, b) => String(a.date || '').localeCompare(String(b.date || ''))
    || Number(a.createdAt || 0) - Number(b.createdAt || 0) || String(a.id || '').localeCompare(String(b.id || ''));
  const breakdowns = [...grouped.entries()].map(([crop, rows]) => {
    const expenses = rows.filter((row) => row.type === 'expense').sort(chronological);
    const income = rows.filter((row) => row.type === 'income').sort(chronological);
    const categoryOrder = new Map();
    const expenseItems = expenses.map((row) => {
      const category = row.category || 'other';
      const order = (categoryOrder.get(category) || 0) + 1;
      categoryOrder.set(category, order);
      return { id: row.id, crop, category, categoryLabel: labelFor(labels, 'category', category), order, amount: Number(row.amount), date: row.date, description: row.note || '', label: `${labelFor(labels, 'category', category)} ${order}` };
    });
    const incomeItems = income.map((row, index) => ({
      id: row.id, crop, order: index + 1, amount: Number(row.amount), date: row.date,
      description: row.note || '', quantity: row.quantity ?? null, unit: row.unit ?? null,
      pricePerUnit: row.pricePerUnit ?? null, label: `${labels.sale || 'Sale'} ${index + 1}`,
    }));
    const expensePaise = expenses.reduce((sum, row) => sum + cents(row.amount), 0);
    const incomePaise = income.reduce((sum, row) => sum + cents(row.amount), 0);
    const categories = new Map();
    for (const row of expenses) {
      const category = row.category || 'other';
      categories.set(category, (categories.get(category) || 0) + cents(row.amount));
    }
    const categoryTotals = [...categories.entries()].map(([category, value]) => ({
      category, label: labelFor(labels, 'category', category), amount: value / 100,
      percentage: expensePaise ? Math.round((value / expensePaise) * 100) : 0,
    })).sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
    return {
      crop, cropLabel: labelFor(labels, 'crop', crop), expenseItems, incomeItems,
      expenseTotal: expensePaise / 100, incomeTotal: incomePaise / 100,
      difference: (incomePaise - expensePaise) / 100,
      categoryTotals, largestCategory: categoryTotals[0] || null,
    };
  });
  return breakdowns.sort((a, b) => b.expenseTotal - a.expenseTotal || a.crop.localeCompare(b.crop));
}

/** Rank crops by the selected recorded amount; truncating presentation never changes totals. */
export function topCropRows(crops = [], type = 'expense', showAll = false) {
  const key = type === 'income' ? 'incomeTotal' : type === 'combined' ? null : 'expenseTotal';
  const ranked = [...crops].sort((a, b) => (key ? b[key] - a[key] : (b.expenseTotal + b.incomeTotal) - (a.expenseTotal + a.incomeTotal)) || a.crop.localeCompare(b.crop));
  return showAll || ranked.length <= 5 ? ranked : ranked.slice(0, 5);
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
  const noRecordsCrops = configuredCrops.filter((crop) => !byCrop.has(crop)).map((crop) => ({ crop, label: labelCrop(crop) }));
  return {
    hasRecords: saved.length > 0,
    highestExpenseCrop: highest ? { crop: highest[0], label: labelCrop(highest[0]), amount: highest[1].expense } : null,
    largestCategory: topCategory && allExpense > 0 ? { category: topCategory[0], label: categoryLabels[topCategory[0]] || topCategory[0], amount: topCategory[1], share: Math.round((topCategory[1] / allExpense) * 100) } : null,
    recordedLossCrops: [...byCrop.entries()].filter(([, sums]) => sums.expense > sums.income).map(([crop]) => ({ crop, label: labelCrop(crop) })),
    expenseWithoutIncomeCrops: [...byCrop.entries()].filter(([, sums]) => sums.expense > 0 && sums.income === 0).map(([crop]) => ({ crop, label: labelCrop(crop) })),
    noRecordsCrops: noRecordsCrops.slice(0, 3), remainingNoRecordCropCount: Math.max(0, noRecordsCrops.length - 3),
  };
}
