import { describe, it, expect } from 'vitest';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { addDays } from '../lib/dateUtils.js';
import { chemicalText, NOT_VERIFIED_MR } from '../crop/pesticides.js';
const T = '2026-11-29', DOSE = /\d+\s*(ml|मिली|ग्रॅम|gm|kg|किलो|लिटर|%|ppm|g\b)/i;
const mem = () => { const m = {}; return createStore({ getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }); };
const mk = () => { const store = mem(); return { store, flow: createFlow({ store, today: () => T }) }; };
const diary = (store) => { store.add({ crop: 'maize', activity: 'irrigation', date: addDays(T, -1) }); store.add({ crop: 'cotton', activity: 'fertilizer', date: addDays(T, -3) }); store.add({ crop: 'cotton', activity: 'sowing', date: addDays(T, -20) }); };
const NOT_DIARY = (r) => { expect(r).not.toContain('वहीत'); expect(r).not.toContain('नोंद सापडली'); expect(r).not.toContain('शेवटची नोंद'); };

describe('agricultural questions reach the crop engine (even with a full diary)', () => {
  it('कापसाचे बियाणे किती लागते?', () => { const { flow, store } = mk(); diary(store); const r = flow.handle('कापसाचे बियाणे किती लागते?').reply; NOT_DIARY(r); expect(r).toContain('PKV Rajat'); });
  it('कपाशीचे अंतर किती ठेवावे?', () => { const { flow, store } = mk(); diary(store); const r = flow.handle('कपाशीचे अंतर किती ठेवावे?').reply; NOT_DIARY(r); expect(r).toContain('150 x 90'); });
  it('कापसाला कोणता वाण चांगला?', () => { const { flow } = mk(); const r = flow.handle('कापसाला कोणता वाण चांगला?').reply; NOT_DIARY(r); expect(r).toContain('NHH-44'); expect(r).toContain('जुने'); });
  it.each(['मक्याचे बियाणे किती लागते?', 'सोयाबीनचे बियाणे किती लागते?', 'हरभऱ्याला कोणते खत द्यावे?', 'सोयाबीनला कोणते खत द्यावे?', 'ऊसाला किती पाणी द्यावे?'])('no data -> honest, no invented numbers: %s', (q) => {
    const { flow, store } = mk(); diary(store); const r = flow.handle(q).reply; NOT_DIARY(r);
    expect(r).toContain('पडताळलेली'); expect(r).toContain('KVK'); expect(r).not.toMatch(DOSE); expect(r).not.toMatch(/\d/);
  });
  it('तुरीवर कोणती कीड येते?', () => { const { flow } = mk(); const r = flow.handle('तुरीवर कोणती कीड येते?').reply; NOT_DIARY(r); expect(r).toContain('तूर'); expect(r).toContain('लक्षणे'); expect(r).toContain('निश्चित निदान नाही'); expect(r).not.toMatch(/\d/); });
  it('कांद्याला कोणता रोग झाला आहे? is never a confirmed diagnosis', () => { const { flow } = mk(); const r = flow.handle('कांद्याला कोणता रोग झाला आहे?').reply; NOT_DIARY(r); expect(r).toContain('कांदा'); expect(r).toContain('निश्चित निदान नाही'); expect(r).toContain('KVK'); });
  it('without a crop it asks once, then answers', () => { const { flow } = mk(); expect(flow.handle('बियाणे किती लागते?').reply).toBe('कोणत्या पिकाला?'); expect(flow.handle('कापसाला').reply).toContain('PKV Rajat'); });
  it('"फवारणी करावी का?" asks for pest and opens the weather helper', () => { const { flow } = mk(); const r = flow.handle('कापसाला फवारणी करावी का?'); expect(r.action).toBe('weather'); expect(r.reply).toContain('हवामान'); expect(r.reply).not.toMatch(/सुरक्षित आहे/); });
});

describe('genuine diary questions still use the diary', () => {
  it('मी मक्याला पाणी कधी दिले?', () => { const { flow, store } = mk(); diary(store); const r = flow.handle('मी मक्याला पाणी कधी दिले?').reply; expect(r).toContain('शेवटची नोंद'); expect(r).toContain('मका'); });
  it('मी कपाशीला कोणते खत टाकले?', () => { const { flow, store } = mk(); diary(store); const r = flow.handle('मी कपाशीला कोणते खत टाकले?').reply; expect(r).toContain('शेवटची नोंद'); expect(r).toContain('कापूस'); });
  it('मागच्या आठवड्यात मी काय काम केले? (only last 7 days)', () => { const { flow, store } = mk(); diary(store); const r = flow.handle('मागच्या आठवड्यात मी काय काम केले?').reply; expect(r).toContain('पाणी'); expect(r).toContain('खत'); expect(r).not.toContain('पेरणी'); });
  it('empty diary says so, never invents', () => { const { flow } = mk(); expect(flow.handle('मी मक्याला पाणी कधी दिले?').reply).toContain('अजून नोंद नाही'); });
  it('entry -> confirm -> save still works', () => { const { flow, store } = mk(); flow.handle('कापसाचे बियाणे पेरले'); expect(flow.handle('हो').saved).toBeTruthy(); expect(store.list()).toHaveLength(1); });
});

describe('safety', () => {
  const rec = { crop: 'cotton', problem: 'whitefly', activeIngredient: 'TEST-AI', formulation: 'TEST-F', registeredCropPest: true, labelDose: 'TEST-D', applicationMethod: 'TEST-M', phi: 'TEST-P', safety: 'TEST-S', source: 'TEST-SRC', verifiedOn: '2026-01-01', status: 'verified' };
  it('wrong crop-pest combinations are rejected', () => { expect(chemicalText('cotton', 'aphids', [rec])).toBe(NOT_VERIFIED_MR); expect(chemicalText('maize', 'whitefly', [rec])).toBe(NOT_VERIFIED_MR); expect(chemicalText('cotton', 'whitefly', [rec])).toContain('TEST-AI'); });
  it('unknown questions get a helpful fallback', () => { const { flow } = mk(); const r = flow.handle('xyz abc').reply; expect(r).toContain('मला समजले नाही'); expect(r).toContain('उदा.'); });
});
