import { ACTIVITIES, CROPS } from './parser.js';

export const BACKUP_FORMAT = 'shetkari-mitra-backup';
export const MAX_BACKUP_CHARS = 5_000_000;
const DIARY_KEYS = new Set(['id', 'crop', 'activity', 'date', 'ordinal', 'note', 'sample', 'demo', 'createdAt']);
const LEDGER_KEYS = new Set(['id', 'type', 'amount', 'note', 'date', 'crop', 'category', 'confirmed', 'sample', 'demo', 'status', 'createdAt', 'quantity', 'unit', 'pricePerUnit']);
const LEDGER_CROPS = new Set(['cotton', 'sugarcane', 'maize', 'jowar', 'wheat', 'soybean', 'onion', 'tomato', 'brinjal', 'vegetable', 'other']);
const EXPENSE_CATEGORIES = new Set(['seeds', 'fertilizer', 'pesticide', 'labour', 'irrigation', 'transport', 'machinery', 'fuel', 'other']);
const INCOME_CATEGORIES = new Set(['crop_sale', 'other']);
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const onlyKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every((key) => keys.has(key));
const validId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 120;
const validNote = (value, max) => typeof value === 'string' && value.length <= max;

export function createBackupPayload(store, ledger, exportedAt = new Date().toISOString()) {
  const diary = store.list().filter((row) => row && row.status !== 'pending' && row.status !== 'cancelled');
  const finances = ledger.list().filter((row) => row && row.confirmed === true && row.status !== 'pending' && row.status !== 'cancelled');
  return {
    format: BACKUP_FORMAT, version: 1, exportedAt,
    diary: diary.map(({ id, crop, activity, date, ordinal = null, note = '', createdAt, demo, sample }) => ({ id, crop, activity, date, ordinal, note, ...(demo === true || sample === true ? { demo: true } : {}), ...(Number.isFinite(createdAt) ? { createdAt } : {}) })),
    ledger: finances.map(({ id, type, amount, note = '', date, crop = 'other', category = 'other', confirmed, createdAt, quantity, unit, pricePerUnit, demo, sample }) => ({ id, type, amount, note, date, crop, category, confirmed, ...(demo === true || sample === true ? { demo: true } : {}), ...(Number.isFinite(createdAt) ? { createdAt } : {}), ...(Number.isFinite(quantity) ? { quantity } : {}), ...(typeof unit === 'string' ? { unit } : {}), ...(Number.isFinite(pricePerUnit) ? { pricePerUnit } : {}) })),
  };
}

export function validateBackupData(value) {
  if (!onlyKeys(value, new Set(['format', 'version', 'exportedAt', 'diary', 'ledger'])) || value.format !== BACKUP_FORMAT || value.version !== 1 || typeof value.exportedAt !== 'string' || Number.isNaN(Date.parse(value.exportedAt))) return { ok: false, error: 'format' };
  if (!Array.isArray(value.diary) || !Array.isArray(value.ledger) || value.diary.length > 20000 || value.ledger.length > 20000) return { ok: false, error: 'records' };
  const diaryIds = new Set(); const ledgerIds = new Set();
  for (const row of value.diary) {
    if (!onlyKeys(row, DIARY_KEYS) || !validId(row.id) || diaryIds.has(row.id) || row.sample === true || row.demo !== undefined && row.demo !== true || row.status === 'pending' || row.status === 'cancelled' || !CROPS[row.crop] || !Object.hasOwn(ACTIVITIES, row.activity) || !validDate(row.date) || !(row.ordinal === null || (Number.isInteger(row.ordinal) && row.ordinal >= 1 && row.ordinal <= 20)) || !validNote(row.note ?? '', 160) || (row.createdAt !== undefined && (!Number.isFinite(row.createdAt) || row.createdAt < 0))) return { ok: false, error: 'diary_record' };
    diaryIds.add(row.id);
  }
  for (const row of value.ledger) {
    if (!onlyKeys(row, LEDGER_KEYS) || !validId(row.id) || ledgerIds.has(row.id) || row.sample === true || row.demo !== undefined && row.demo !== true || row.confirmed !== true || (row.status !== undefined && row.status !== 'confirmed') || !['expense', 'income'].includes(row.type) || !Number.isFinite(row.amount) || row.amount <= 0 || row.amount > 1_000_000_000_000 || !validDate(row.date) || !LEDGER_CROPS.has(row.crop) || !validNote(row.note ?? '', 80) || (row.createdAt !== undefined && (!Number.isFinite(row.createdAt) || row.createdAt < 0)) || (row.quantity !== undefined && (!Number.isFinite(row.quantity) || row.quantity <= 0 || row.quantity > 1_000_000_000)) || (row.unit !== undefined && (typeof row.unit !== 'string' || row.unit.length > 24)) || (row.pricePerUnit !== undefined && (!Number.isFinite(row.pricePerUnit) || row.pricePerUnit <= 0 || row.pricePerUnit > 1_000_000_000)) || (row.type !== 'income' && (row.quantity !== undefined || row.unit !== undefined || row.pricePerUnit !== undefined))) return { ok: false, error: 'ledger_record' };
    if (!(row.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).has(row.category)) return { ok: false, error: 'ledger_category' };
    ledgerIds.add(row.id);
  }
  return { ok: true, data: { format: BACKUP_FORMAT, version: 1, exportedAt: value.exportedAt, diary: value.diary, ledger: value.ledger } };
}

export function parseBackupText(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_BACKUP_CHARS) return { ok: false, error: 'size' };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: 'json' }; }
  return validateBackupData(parsed);
}

export function restoreBackup(value, { store, ledger, demoStore, demoLedger, confirmed = false } = {}) {
  const validation = validateBackupData(value);
  if (!validation.ok) return validation;
  const data = validation.data; const demoDiary = data.diary.filter((row) => row.demo === true); const demoLedgerRows = data.ledger.filter((row) => row.demo === true);
  const realDiary = data.diary.filter((row) => row.demo !== true); const realLedger = data.ledger.filter((row) => row.demo !== true);
  const counts = { diary: realDiary.length, ledger: realLedger.length, demoDiary: demoDiary.length, demoLedger: demoLedgerRows.length };
  if (!confirmed) return { ok: true, needsConfirmation: true, counts, data };
  if (!store || !ledger || typeof store.replaceAll !== 'function' || typeof ledger.replaceAll !== 'function' || ((demoDiary.length || demoLedgerRows.length) && (!demoStore || !demoLedger))) return { ok: false, error: 'storage' };
  const oldDiary = store.list(); const oldLedger = ledger.list();
  const oldDemoDiary = demoStore?.list?.() || []; const oldDemoLedger = demoLedger?.list?.() || [];
  if (!store.replaceAll(realDiary)) return { ok: false, error: 'storage' };
  if (!ledger.replaceAll(realLedger) || (demoStore && demoLedger && (!demoStore.replaceAll(demoDiary) || !demoLedger.replaceAll(demoLedgerRows)))) {
    const rolledBack = store.replaceAll(oldDiary.filter((row) => row.demo !== true && row.sample !== true)) && ledger.replaceAll(oldLedger.filter((row) => row.demo !== true && row.sample !== true));
    if (demoStore && demoLedger) demoStore.replaceAll(oldDemoDiary); if (demoLedger) demoLedger.replaceAll(oldDemoLedger);
    return { ok: false, error: rolledBack ? 'storage' : 'rollback' };
  }
  return { ok: true, restored: counts };
}
