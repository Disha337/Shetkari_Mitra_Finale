import { describe, it, expect } from 'vitest';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { fetchWeather } from '../lib/weather.js';
const T = '2026-11-29';
const mk = () => { const m = {}; const ls = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } };
  const store = createStore(ls); return { store, ls, flow: createFlow({ store, today: () => T }) }; };
describe('flow', () => {
  it('requested spoken irrigation sentence becomes a dated confirmation and saves only after yes', () => {
    const { flow, store } = mk(); const pending = flow.handle('आज मी उसाला पाणी दिले');
    expect(pending.awaiting).toBe('yesno'); expect(flow.pending).toMatchObject({ crop: 'sugarcane', activity: 'irrigation', date: T }); expect(store.list()).toHaveLength(0);
    expect(flow.handle('हो').saved).toBeTruthy(); expect(store.list()).toHaveLength(1);
  });
  it('duplicate yes events save the pending entry only once', () => { const { flow, store } = mk(); flow.handle('आज उसाला पाणी दिले'); expect(store.list()).toHaveLength(0); expect(flow.handle('हो').saved).toBeTruthy(); expect(flow.handle('हो').saved).toBeFalsy(); expect(store.list()).toHaveLength(1); });
  it('entry -> confirm -> save -> recall', () => {
    const { flow, store } = mk();
    const a = flow.handle('कापसाला फवारणी केली'); expect(a.awaiting).toBe('yesno'); expect(a.reply).toContain('बरोबर आहे का');
    expect(store.list()).toHaveLength(0);
    expect(flow.handle('हो').saved).toBeTruthy(); expect(store.list()).toHaveLength(1);
    expect(flow.handle('मी कापसाला शेवटची फवारणी कधी केली?').reply).toContain('आज');
  });
  it('"नाही" discards', () => { const { flow, store } = mk(); flow.handle('मक्याला खत दिलं'); flow.handle('नाही'); expect(store.list()).toHaveLength(0); });
  it('"बरोबर नाही" discards', () => { const { flow, store } = mk(); flow.handle('मक्याला खत दिलं'); flow.handle('बरोबर नाही'); expect(store.list()).toHaveLength(0); });
  it('missing crop asks one question then continues', () => {
    const { flow } = mk(); expect(flow.handle('आज fertilizer टाकलं').reply).toBe('कोणत्या पिकाला?');
    expect(flow.handle('मक्याला').awaiting).toBe('yesno');
  });
  it('stops after 3 re-asks', () => {
    const { flow } = mk(); flow.handle('तण काढलं'); flow.handle('abc'); flow.handle('abc'); expect(flow.handle('abc').awaiting).toBeNull();
  });
  it('low confidence repeats back and does not act', () => {
    const { flow, store } = mk(); const r = flow.handle('कापसाला फवारणी केली', 0.4);
    expect(r.reply).toContain('तुम्ही असं म्हणालात का'); expect(flow.handle('हो').awaiting).toBe('yesno'); expect(store.list()).toHaveLength(0);
  });
  it('survives remount', () => { const { flow, ls } = mk(); flow.handle('कापसाला फवारणी केली'); flow.handle('हो'); expect(createStore(ls).list()).toHaveLength(1); });
});
describe('crop assistant', () => {
  it('asks each question once, no doses, KVK + preliminary', () => {
    const { flow } = mk(); const qs = [flow.handle('मक्याची पाने पिवळी झाली').reply];
    qs.push(flow.handle('जुन्या पानांवर').reply); const fin = flow.handle('नाही').reply; qs.push(fin);
    expect(new Set(qs).size).toBe(3); expect(fin).toContain('प्राथमिक'); expect(fin).toContain('KVK');
    expect(fin).not.toMatch(/\d+\s*(ml|मिली|ग्रॅम|किलो|kg|gm|लिटर)/i);
  });
  it('unknown case refers to KVK', () => { const { flow } = mk(); flow.handle('उसाचे रोग'); expect(flow.handle('abc').reply).toContain('KVK'); });
  it('generic "पिकाचा सल्ला" asks crop, then symptom, then answers', () => {
    const { flow } = mk(); expect(flow.handle('पिकाचा सल्ला').reply).toBe('कोणत्या पिकाला?');
    expect(flow.handle('मका').reply).toContain('काय त्रास'); expect(flow.handle('पाने पिवळी झाली').reply).toContain('पिवळेपणा');
  });
});
describe('weather', () => {
  it('success', async () => {
    const f = async () => ({ ok: true, json: async () => ({ current: { time: 't', temperature_2m: 30, wind_speed_10m: 8 }, hourly: { precipitation_probability: [10, 50] } }) });
    const w = await fetchWeather({ lat: 1, lon: 2 }, f); expect(w.ok).toBe(true); expect(w.rain).toBe(50);
  });
  it('timeout', async () => { const f = (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('a')))); expect((await fetchWeather({ lat: 1, lon: 2 }, f, 50)).ok).toBe(false); });
  it('http error', async () => expect((await fetchWeather({ lat: 1, lon: 2 }, async () => ({ ok: false }))).ok).toBe(false));
});
