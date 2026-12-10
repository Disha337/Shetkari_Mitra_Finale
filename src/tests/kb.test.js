import { describe, it, expect } from 'vitest';
import { CROPS } from '../crop/crops.js';
import { PROBLEMS } from '../crop/problems.js';
import { lookup, kbAnswer } from '../crop/engine.js';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
const DOSE = /\d+\s*(ml|मिली|ग्रॅम|gm|kg|किलो|लिटर|%|ppm|g\b)/i;
describe('knowledge base', () => {
  it('no duplicate ids; every crop has names, scientific name', () => {
    const ids = [...CROPS, ...PROBLEMS].map((x) => x.id); expect(new Set(ids).size).toBe(ids.length);
    for (const c of CROPS) { expect(c.en && c.mr && c.sci && c.category).toBeTruthy(); expect(c.agronomy).toBeNull(); }
    expect(CROPS.length).toBeGreaterThanOrEqual(55);
  });
  it('no pesticide data anywhere', () => { for (const p of PROBLEMS) { expect(p.chemical).toBeNull(); expect(JSON.stringify(p)).not.toMatch(DOSE); } });
  it.each([['माझ्या कपाशीच्या पानांवर डाग', 'cotton'], ['तुरीवर अळी दिसत आहे', 'tur'], ['हरभऱ्याला कोणते खत', 'gram'],
    ['सोयाबीनला रोग', 'soybean'], ['डाळिंबावर तेलकट डाग', 'pomegranate'], ['onion thrips', 'onion'], ['कांद्याची पाने पिवळी', 'onion']])('crop: %s', (t, id) => expect(lookup(t).crops[0].id).toBe(id));
  it.each([['माझ्या पिकाला पांढरी माशी लागली', 'whitefly'], ['मावा आला आहे', 'aphids'], ['तुरीवर अळी', 'caterpillar'],
    ['डाळिंबावर तेलकट डाग', 'bacterial'], ['खोडकिडा', 'stemborer'], ['तुडतुडे', 'jassid']])('problem: %s', (t, id) => expect(lookup(t).problems[0].id).toBe(id));
  it('answers are safe: no dose, KVK present, says unverified', () => {
    for (const t of ['पांढरी माशी', 'तुरीवर अळी', 'डाळिंब तेलकट डाग', 'मका', 'कारळे']) { const a = kbAnswer(t); expect(a).toContain('KVK'); expect(a).not.toMatch(DOSE); }
    expect(kbAnswer('पांढरी माशी')).toContain('पडताळलेली नाही');
  });
  it('unknown -> null', () => expect(kbAnswer('नमस्कार')).toBeNull());
  it('flow uses KB for crops outside the built-in rules', () => {
    const flow = createFlow({ store: createStore({ getItem: () => null, setItem() {}, removeItem() {} }), today: () => '2026-11-29' });
    expect(flow.handle('तुरीवर अळी दिसत आहे').reply).toContain('KVK');
    expect(flow.handle('पांढरी माशी लागली आहे').reply).toContain('पांढरी माशी');
  });
});
