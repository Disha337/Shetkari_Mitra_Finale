import { M, describeEntry } from './messages.js';
import { addDays } from './dateUtils.js';
import { totals } from './ledger.js';
import { t } from '../i18n/index.js';
/** Answers ONLY from saved entries. Never invents history. */
export function answerRecall(p, entries, today, lang = 'mr') {
  if (!entries.length) return M.emptyDiary;
  const f = entries.filter((e) => (!p.crop || e.crop === p.crop) && (!p.activity || e.activity === p.activity)
    && (!p.dateFound || e.date === p.date)
    && (!p.rangeDays || (e.date >= addDays(today, -p.rangeDays) && e.date <= today)));
  if (!f.length) return M.notFound;
  const s = [...f].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const tag = (e) => describeEntry(e, today) + ((e.demo || e.sample) ? ` (${t(lang, 'demo.tag')})` : '');
  if (p.rangeDays && !p.activity) return `गेल्या ${p.rangeDays} दिवसांतील नोंदी: ` + s.slice(0, 8).map(tag).join('. ') + '.';
  if (p.activity) return `शेवटची नोंद: ${tag(s[0])}.`;
  return s.slice(0, 5).map(tag).join('. ') + '.';
}

const hasAny = (text, words) => words.some((w) => text.includes(w));
export const isLedgerRecall = (text) => hasAny(String(text || '').toLowerCase(), ['खर्च', 'उत्पन्न', 'आमदनी', 'income', 'expense', 'spend', 'spent', 'cost', 'पैसे', 'रक्कम', 'लेन-देन', 'लेनदेन', 'transaction']);
export function answerLedgerRecall(text, records, today, lang = 'mr', crop = null) {
  const q = String(text || '').toLowerCase();
  const expenseOnly = hasAny(q, ['खर्च', 'expense', 'expenses', 'spend', 'spent', 'cost', 'खर्चा']);
  const incomeOnly = hasAny(q, ['उत्पन्न', 'आमदनी', 'income', 'कमाई', 'मिळाले']);
  const last = hasAny(q, ['शेवट', 'last ', 'latest', 'आखिरी']);
  const d = new Date(`${today}T00:00:00`); let start = `${today.slice(0, 7)}-01`; let end = today;
  if (hasAny(q, ['मागच्या आठवड', 'गेल्या आठवड', 'last week', 'पिछले हफ्ते', 'इस हफ्ते', 'this week'])) start = addDays(today, -6);
  else if (hasAny(q, ['मागच्या महिन', 'मागील महिन', 'last month', 'पिछले महीने'])) { d.setDate(1); d.setMonth(d.getMonth() - 1); const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const last = new Date(y, d.getMonth() + 1, 0).getDate(); start = `${y}-${m}-01`; end = `${y}-${m}-${String(last).padStart(2, '0')}`; }
  else if (hasAny(q, ['या वर्ष', 'this year', 'इस साल', 'मागच्या वर्ष'])) start = `${today.slice(0, 4)}-01-01`;
  const scopedRows = records.filter((r) => r.confirmed !== false && r.status !== 'pending' && r.status !== 'cancelled' && (last || (r.date >= start && r.date <= end)) && (!crop || (r.crop || 'other') === crop));
  const rows = scopedRows.filter((r) => (!expenseOnly || r.type === 'expense') && (!incomeOnly || r.type === 'income'));
  if (!rows.length) return t(lang, 'recall.financeEmpty');
  const demoNote = rows.some((record) => record.demo || record.sample) ? ` ${t(lang, 'demo.includedInTotals')}` : '';
  if (last) { const r = [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0]; return `${t(lang, expenseOnly ? 'recall.lastExpense' : 'recall.lastIncome', { date: r.date, amount: `₹${Number(r.amount).toLocaleString('en-IN')}`, crop: t(lang, `crop.${r.crop || 'other'}`), category: t(lang, `ledger.category.${r.category || 'other'}`) })}${(r.demo || r.sample) ? ` (${t(lang, 'demo.tag')})` : ''}${demoNote}`; }
  const sum = totals(scopedRows); const selectedTotal = expenseOnly ? sum.expense : incomeOnly ? sum.income : sum.balance;
  const key = expenseOnly ? 'recall.expenseTotal' : incomeOnly ? 'recall.incomeTotal' : 'recall.financeTotal';
  const summary = t(lang, key, { amount: `₹${selectedTotal.toLocaleString('en-IN')}`, count: rows.length, start, end });
  return `${summary} ${t(lang, 'recall.recordedDifference', { amount: `₹${sum.balance.toLocaleString('en-IN')}` })}${demoNote}`;
}
