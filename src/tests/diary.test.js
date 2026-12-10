import { describe, it, expect } from 'vitest';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { filterByCrop } from '../lib/format.js';
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => delete m[k] }; };
const T = '2026-12-07';
const mk = () => { const store = createStore(mem()); return { store, flow: createFlow({ store, today: () => T }) }; };
describe('diary: save only after confirmation', () => {
  it('understanding an entry does NOT save it', () => { const { store, flow } = mk(); const r = flow.handle('कापसाला फवारणी केली'); expect(r.awaiting).toBe('yesno'); expect(store.list()).toHaveLength(0); });
  it('spoken/typed "हो" saves exactly once', () => { const { store, flow } = mk(); flow.handle('कापसाला फवारणी केली'); const r = flow.handle('हो'); expect(r.code).toBe('saved'); expect(store.list()).toHaveLength(1); flow.handle('हो'); expect(store.list()).toHaveLength(1); });
  it('card Save button saves after confirmation, and double click cannot duplicate', () => {
    const { store, flow } = mk(); flow.handle('मक्याला खत दिले'); expect(flow.confirm().saved.crop).toBe('maize'); expect(flow.confirm()).toBeNull(); expect(store.list()).toHaveLength(1);
  });
  it('cancel (card or voice "नाही") saves nothing', () => {
    const a = mk(); a.flow.handle('कापसाला फवारणी केली'); expect(a.flow.cancel().code).toBe('cancelled'); expect(a.store.list()).toHaveLength(0); expect(a.flow.confirm()).toBeNull();
    const b = mk(); b.flow.handle('कापसाला फवारणी केली'); expect(b.flow.handle('नाही').code).toBe('cancelled'); expect(b.store.list()).toHaveLength(0);
  });
  it('editable confirmation: edits change what is saved', () => {
    const { store, flow } = mk(); flow.handle('कापसाला फवारणी केली'); const e = flow.edit({ crop: 'wheat', activity: 'weeding', date: '2026-12-01' }); expect(e.ready).toBe(true);
    const s = flow.confirm().saved; expect(s).toMatchObject({ crop: 'wheat', activity: 'weeding', date: '2026-12-01' }); expect(store.list()[0].crop).toBe('wheat');
  });
  it('an incomplete entry cannot be saved until completed', () => {
    const { store, flow } = mk(); flow.handle('फवारणी केली'); expect(flow.confirm()).toBeNull(); expect(store.list()).toHaveLength(0); expect(flow.edit({ crop: 'cotton' }).ready).toBe(true); expect(flow.confirm().saved.crop).toBe('cotton');
  });
  it('edit/confirm do nothing when no entry is pending', () => { const { flow } = mk(); expect(flow.edit({ crop: 'maize' })).toBeNull(); expect(flow.confirm()).toBeNull(); expect(flow.cancel()).toBeNull(); });
});
describe('diary: history, search, edit, delete, recall', () => {
  const seed = () => { const { store, flow } = mk(); store.add({ crop: 'cotton', activity: 'spraying', date: '2026-12-01', ordinal: 1 }); store.add({ crop: 'maize', activity: 'irrigation', date: '2026-12-05' }); store.add({ crop: 'cotton', activity: 'sowing', date: '2026-10-20' }); return { store, flow }; };
  it('search by crop filters the history', () => { const { store } = seed(); expect(filterByCrop(store.list(), 'cotton')).toHaveLength(2); expect(filterByCrop(store.list(), 'maize')).toHaveLength(1); expect(filterByCrop(store.list(), '')).toHaveLength(3); expect(filterByCrop(store.list(), 'wheat')).toHaveLength(0); });
  it('edit updates only crop/activity/date', () => { const { store } = seed(); const id = store.list()[0].id; const u = store.update(id, { crop: 'wheat', date: '2026-12-02' }); expect(u).toMatchObject({ crop: 'wheat', activity: 'spraying', date: '2026-12-02', id }); expect(store.update('nope', {})).toBeNull(); });
  it('delete removes one record', () => { const { store } = seed(); const id = store.list()[1].id; expect(store.remove(id)).toBe(true); expect(store.list()).toHaveLength(2); expect(store.remove(id)).toBe(false); });
  it('recall answers only from real saved records', () => {
    const { flow } = seed(); expect(flow.handle('मी मक्याला पाणी कधी दिले?').reply).toContain('मका'); expect(flow.handle('मी गव्हाला पाणी कधी दिले?').reply).toBe('या पिकासाठी नोंद सापडली नाही.');
    const empty = mk().flow; expect(empty.handle('मी मक्याला पाणी कधी दिले?').reply).toBe('तुमच्या वहीत अजून नोंद नाही.');
  });
  it('recall sees an entry saved after confirmation', () => { const { flow } = mk(); flow.handle('कापसाला फवारणी केली'); flow.handle('हो'); expect(flow.handle('मी कापसाला फवारणी कधी केली?').reply).toContain('कापूस'); });
});
