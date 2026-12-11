const KEY = 'shetkari.ledger.v1';
export const DEMO_LEDGER_KEY = 'shetkari.demo.ledger.v1';
const CROPS = new Set(['cotton', 'sugarcane', 'maize', 'jowar', 'wheat', 'soybean', 'onion', 'tomato', 'brinjal', 'vegetable', 'other']);
const EXPENSE_CATEGORIES = new Set(['seeds', 'fertilizer', 'pesticide', 'labour', 'irrigation', 'transport', 'machinery', 'fuel', 'other']);
/** Expense/income records in localStorage (memory fallback). Totals are ALWAYS computed here, never by AI. */
export function createLedger(ls, key = KEY) {
  let mem = []; let ok = true;
  try { ls = ls ?? globalThis.localStorage; ls.setItem('__t', '1'); ls.removeItem('__t'); } catch { ok = false; }
  const read = () => {
    let records; try { records = ok ? JSON.parse(ls.getItem(key) || '[]') : mem; } catch { return []; }
    if (!Array.isArray(records)) return [];
    // v1 entries predate crop/category/confirmation fields; migrate in memory and persist safely on next write.
    return records.filter((r) => r && ['expense', 'income'].includes(r.type)).map((r) => ({ crop: 'other', category: 'other', confirmed: true, ...r }));
  };
  const write = (a) => { if (!ok) { mem = a; return false; } try { ls.setItem(key, JSON.stringify(a)); return true; } catch { ok = false; mem = a; return false; } };
  return {
    list: read,
    add({ type, amount, note = '', date, crop = 'other', category = 'other', confirmed = true, sample = false, demo = false, quantity, unit, pricePerUnit }) {
      if (key === DEMO_LEDGER_KEY && !demo && !sample) return null;
      const n = Number(amount);
      if (!['expense', 'income'].includes(type) || !Number.isFinite(n) || n <= 0 || n > 1_000_000_000_000 || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || confirmed !== true) return null;
      crop = CROPS.has(crop) ? crop : 'other';
      const validCategory = type === 'income' ? new Set(['crop_sale', 'other']) : EXPENSE_CATEGORIES;
      category = validCategory.has(category) ? category : 'other';
      const rec = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, type, amount: Math.round(n * 100) / 100, note: String(note).trim().slice(0, 80), date, crop, category, confirmed: !!confirmed, sample: !!sample, demo: !!demo || !!sample, ...(type === 'income' && Number.isFinite(Number(quantity)) && Number(quantity) > 0 ? { quantity: Number(quantity), ...(typeof unit === 'string' && unit.length <= 24 ? { unit } : {}) } : {}), ...(type === 'income' && Number.isFinite(Number(pricePerUnit)) && Number(pricePerUnit) > 0 ? { pricePerUnit: Number(pricePerUnit) } : {}), createdAt: Date.now() };
      write([...read(), rec]); return rec;
    },
    replaceAll(records) {
      if (!Array.isArray(records) || (key !== DEMO_LEDGER_KEY && records.some((r) => r.demo === true || r.sample === true)) || (key === DEMO_LEDGER_KEY && records.some((r) => r.demo !== true && r.sample !== true))) return false;
      const replacement = records.map((r) => ({ ...r, id: String(r.id), amount: Math.round(Number(r.amount) * 100) / 100, confirmed: true, sample: r.sample === true || r.demo === true, demo: r.demo === true || r.sample === true }));
      return write(replacement);
    },
    update(id, patch = {}) {
      const records = read(); const index = records.findIndex((r) => r.id === id); if (index < 0) return false;
      const current = records[index]; const type = ['expense', 'income'].includes(patch.type) ? patch.type : current.type;
      const amount = Number(patch.amount ?? current.amount); const date = patch.date ?? current.date;
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000 || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
      const crops = new Set(['cotton', 'sugarcane', 'maize', 'jowar', 'wheat', 'soybean', 'onion', 'tomato', 'brinjal', 'vegetable', 'other']);
      const expenses = new Set(['seeds', 'fertilizer', 'pesticide', 'labour', 'irrigation', 'transport', 'machinery', 'fuel', 'other']);
      const categorySet = type === 'income' ? new Set(['crop_sale', 'other']) : expenses;
      const saleFields = type === 'income' ? { quantity: patch.quantity === undefined ? current.quantity : (Number(patch.quantity) > 0 ? Number(patch.quantity) : undefined), unit: patch.unit === undefined ? current.unit : String(patch.unit).slice(0, 24), pricePerUnit: patch.pricePerUnit === undefined ? current.pricePerUnit : (Number(patch.pricePerUnit) > 0 ? Number(patch.pricePerUnit) : undefined) } : {};
      records[index] = { ...current, type, amount: Math.round(amount * 100) / 100, date, crop: crops.has(patch.crop) ? patch.crop : (patch.crop === undefined ? current.crop : 'other'), category: categorySet.has(patch.category) ? patch.category : (patch.category === undefined ? current.category : 'other'), note: String(patch.note ?? current.note).trim().slice(0, 80), confirmed: true, ...saleFields };
      write(records); return records[index];
    },
    remove(id) { const a = read(); const n = a.filter((r) => r.id !== id); if (n.length === a.length) return false; write(n); return true; },
    clear() { write([]); },
  };
}
/** Integer-paise arithmetic to avoid float drift. */
export function totals(records = []) {
  let count = 0;
  let inc = 0, exp = 0;
  for (const r of records) { if (r.confirmed === false || r.status === 'pending' || r.status === 'cancelled') continue; const p = Math.round(Number(r.amount) * 100); if (!Number.isFinite(p)) continue; if (r.type === 'income') inc += p; else if (r.type === 'expense') exp += p; else continue; count++; }
  return { income: inc / 100, expense: exp / 100, balance: (inc - exp) / 100, count };
}
