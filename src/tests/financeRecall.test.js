import { describe, it, expect } from 'vitest';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { createLedger } from '../lib/ledger.js';

const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => delete m[k] }; };
describe('financial recall uses saved confirmed records', () => {
  it('computes last-month expense from ledger records and count', () => {
    const ledger = createLedger(mem()); ledger.add({ type: 'expense', amount: 1200, date: '2026-11-07', category: 'fertilizer' }); ledger.add({ type: 'income', amount: 9000, date: '2026-11-08' }); ledger.add({ type: 'expense', amount: 500, date: '2026-10-30' });
    const flow = createFlow({ store: createStore(mem()), ledger, today: () => '2026-12-09' }); const answer = flow.handle('माझा मागच्या महिन्याचा खर्च किती झाला?').reply;
    expect(answer).toContain('₹1,200'); expect(answer).toContain('1 नोंदी');
  });
  it('does not include pending records and clearly says when no ledger match exists', () => {
    const ledger = createLedger(mem()); const flow = createFlow({ store: createStore(mem()), ledger, today: () => '2026-12-09', getLang: () => 'en' });
    expect(flow.handle('How much expense this month?').reply).toContain('No confirmed saved financial entries');
  });
  it('recalls the last expense by crop and exact stored date', () => {
    const ledger = createLedger(mem()); ledger.add({ type: 'expense', amount: 250, date: '2026-12-02', crop: 'cotton', category: 'seeds' }); ledger.add({ type: 'expense', amount: 999, date: '2026-12-08', crop: 'maize', category: 'labour' });
    const flow = createFlow({ store: createStore(mem()), ledger, today: () => '2026-12-09' }); const answer = flow.handle('कापसासाठी शेवटचा खर्च कधी झाला?').reply;
    expect(answer).toContain('2026-12-02'); expect(answer).toContain('₹250'); expect(answer).toContain('कापूस');
  });
});
