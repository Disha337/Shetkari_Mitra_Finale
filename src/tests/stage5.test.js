import { describe, it, expect } from 'vitest';
import { parse } from '../lib/parser.js';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { CROPS } from '../crop/crops.js';
import { PROBLEMS } from '../crop/problems.js';
import { lookup, kbAnswer, practiceAnswer } from '../crop/engine.js';
import { FIELDS, getAgronomy, isPopulated } from '../crop/agronomy.js';
import { NOT_VERIFIED_MR, PESTICIDES, isDisplayable, chemicalText } from '../crop/pesticides.js';
import { DISTRICTS, findDistrict, regionOf } from '../crop/districts.js';
const T = '2026-11-29', DOSE = /\d+\s*(ml|मिली|ग्रॅम|gm|kg|किलो|लिटर|%|ppm|g\b)/i;
const mem = () => { const m = {}; return createStore({ getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }); };
const mkFlow = (store = mem()) => ({ store, flow: createFlow({ store, today: () => T }) });

describe('intent routing', () => {
  it.each([['ऊसाला किती पाणी द्यावे?', 'irrigation'], ['कापसाला कधी पाणी द्यावे', 'irrigation'], ['मक्याला पाणी किती लागते', 'irrigation'], ['हरभऱ्याला कोणते खत द्यावे?', 'fertilizer'], ['आज पाणी द्यायचे का', 'irrigation']])('practice: %s', (s, topic) => {
    const r = parse(s, T); expect(r.intent).toBe('practice_question'); expect(r.topic).toBe(topic); });
  it.each(['मी मक्याला पाणी कधी दिले?', 'मी किती वेळा पाणी दिले', 'माझ्या मक्याला खत कधी दिले?', 'मी काल काय काम केले?', 'माझ्या वहीत काय नोंद आहे?'])('diary recall: %s', (s) => expect(parse(s, T).intent).toBe('recall'));
  it.each(['उसाला पाणी दिलं', 'मक्याला वॉटर दिलं'])('diary entry: %s', (s) => expect(parse(s, T).intent).toBe('entry'));
  it.each(['पावसाची शक्यता आहे, फवारणी करावी का?', 'हवामान सांगा'])('weather: %s', (s) => expect(parse(s, T).intent).toBe('weather'));
  it.each(['माझ्या कपाशीच्या पानांवर पिवळे डाग पडले आहेत', 'तुरीवर अळी दिसत आहे'])('pest/disease: %s', (s) => expect(parse(s, T).intent).toBe('crop_question'));
  it('irrigation question is answered by crop engine, not diary, even with diary data', () => {
    const { flow, store } = mkFlow(); store.add({ crop: 'sugarcane', activity: 'irrigation', date: T }); expect(store.list().length).toBeGreaterThan(0);
    const r = flow.handle('ऊसाला किती पाणी द्यावे?').reply; expect(r).toContain('ऊस'); expect(r).toContain('पडताळलेली'); expect(r).not.toMatch(DOSE); expect(r).not.toContain('शेवटची नोंद');
  });
  it('recall still answered from diary', () => {
    const { flow, store } = mkFlow(); store.add({ crop: 'maize', activity: 'irrigation', date: T }); expect(flow.handle('मी मक्याला पाणी कधी दिले?').reply).toContain('शेवटची नोंद');
  });
  it('practice question without crop asks once, then answers', () => {
    const { flow } = mkFlow(); expect(flow.handle('किती पाणी द्यावे?').reply).toBe('कोणत्या पिकाला?'); expect(flow.handle('कांद्याला').reply).toContain('कांदा');
  });
  it('unknown crop never gets invented data', () => {
    const { flow } = mkFlow(); flow.handle('ड्रॅगन फ्रूटला किती पाणी द्यावे'); for (let i = 0; i < 3; i++) expect(flow.handle('ड्रॅगन फ्रूट').reply).toBe('कोणत्या पिकाला?'); const r = flow.handle('ड्रॅगन फ्रूट').reply;
    expect(r).toContain('KVK'); expect(r).not.toMatch(DOSE);
  });
});

describe('crop search', () => {
  it('every crop is searchable by every Marathi/Latin stem', () => { for (const c of CROPS) for (const s of c.stems) expect(lookup(s).crops.map((x) => x.id), `${c.id}:${s}`).toContain(c.id); });
  it.each([['कापसाला', 'cotton'], ['मक्याला', 'maize'], ['गव्हाला', 'wheat'], ['उसाला', 'sugarcane'], ['हरभऱ्याला', 'gram'], ['डाळिंबावर', 'pomegranate'], ['कांद्याची', 'onion'], ['वांग्याला', 'brinjal'], ['तुरीवर', 'tur'], ['सोयाबीनला', 'soybean']])('inflection %s', (t, id) => expect(lookup(t).crops[0].id).toBe(id));
  it.each([['पांढरी माशी लागली', 'whitefly'], ['पांढऱ्या माशीचा त्रास', 'whitefly'], ['गुलाबी बोंडअळी', 'pbw']])('multiword pest %s', (t, id) => expect(lookup(t).problems[0].id).toBe(id));
});

describe('agronomy data', () => {
  const POP = ['sowingSeason', 'landPreparation', 'spacing', 'seedRate', 'seedTreatment', 'fertilizerManagement', 'irrigation', 'weedManagement', 'commonPests', 'commonDiseases', 'varieties'];
  it('crops without researched data keep every field unavailable (only the internal sowingSeason label)', () => {
    for (const c of CROPS.filter((x) => x.id !== 'cotton')) { const a = getAgronomy(c.id); for (const f of FIELDS) { expect(a[f]).toBeDefined();
      if (f === 'sowingSeason') expect(a[f].status).toBe('unverified'); else { expect(isPopulated(a[f])).toBe(false); expect(a[f].status).toBe('unavailable'); } } }
    expect(JSON.stringify(CROPS.filter((x) => x.id !== 'cotton').map((c) => getAgronomy(c.id)))).not.toMatch(/\d/);
  });
  it('cotton: populated fields all carry source, reference, status; the rest stay unavailable', () => {
    const a = getAgronomy('cotton');
    for (const f of FIELDS) { if (POP.includes(f)) { expect(a[f].value).toBeTruthy(); expect(a[f].source).toBeTruthy(); expect(a[f].sourceRef).toBe('cotton-cicr-2006'); expect(a[f].status).toBe('source-accessed'); }
      else { expect(isPopulated(a[f])).toBe(false); } }
    for (const f of ['soil', 'climate', 'sowingWindow', 'seedTreatment' === 'x' ? '' : 'growthStages', 'harvesting', 'nutrientDeficiencies']) expect(isPopulated(a[f])).toBe(false);
  });
  it('cotton data excludes self-contradicting rows and every chemical', () => {
    const all = JSON.stringify(getAgronomy('cotton')); expect(all).not.toMatch(/80:40:40/); for (const w of ['endosulfan', 'monocrotophos', 'Basalin', 'Stomp', 'Imidacloprid', 'phorate', 'thiram', 'Treflon']) expect(all.toLowerCase()).not.toContain(w.toLowerCase());
  });
  it('cotton answers use the source and say it may be old', () => {
    const irr = practiceAnswer('cotton', 'irrigation').reply; expect(irr).toContain('10 ते 12'); expect(irr).toContain('जुना असू शकतो'); expect(irr).toContain('KVK');
    expect(practiceAnswer('cotton', 'fertilizer').reply).toContain('100:50:50');
    const w = practiceAnswer('cotton', 'weeding').reply; expect(w).toContain('60 दिवस'); expect(w).not.toMatch(/Basalin|Stomp|Treflon/i);
    expect(kbAnswer('कापसाचे बियाणे किती लागते')).toContain('PKV Rajat'); expect(kbAnswer('कपाशीचे अंतर किती')).toContain('150 x 90');
    const { flow } = mkFlow(); expect(flow.handle('कापसाला किती पाणी द्यावे?').reply).toContain('10 ते 12');
  });
  it('researched-nothing crops state honestly, never invent', () => { for (const t of ['irrigation', 'fertilizer', 'weeding', 'harvesting', 'sowing']) { const r = practiceAnswer('soybean', t).reply; expect(r).toContain('पडताळलेली'); expect(r).not.toMatch(DOSE); expect(r).toContain('KVK'); } expect(kbAnswer('सोयाबीनचे बियाणे किती')).toContain('माहिती सध्या माझ्याकडे नाही'); });
});

describe('districts', () => {
  it('36 unique districts; lookup and region', () => { expect(DISTRICTS.length).toBe(36); expect(new Set(DISTRICTS.map((d) => d.id)).size).toBe(36);
    expect(findDistrict('मी सोलापूर जिल्ह्यात आहे')).toBe('solapur'); expect(regionOf('latur')).toBe('marathwada'); expect(findDistrict('कापसाला पाणी')).toBeNull(); });
  it('does NOT ask district when nothing region-specific is known', () => expect(practiceAnswer('sugarcane', 'irrigation').needsDistrict).toBeUndefined());
  it('asks district only when region-specific data exists, then uses it', () => {
    const f = getAgronomy('sugarcane').irrigation; const old = f.byRegion;
    f.byRegion = { marathwada: { value: 'TEST-M', source: 'test', status: 'unverified' }, konkan: { value: 'TEST-K', source: 'test', status: 'unverified' } };
    try { expect(practiceAnswer('sugarcane', 'irrigation').needsDistrict).toBe(true);
      const r = practiceAnswer('sugarcane', 'irrigation', 'latur').reply; expect(r).toContain('TEST-M'); expect(r).not.toContain('TEST-K'); expect(r).toContain('पडताळलेली नाही');
      const { flow } = mkFlow(); expect(flow.handle('ऊसाला किती पाणी द्यावे?').reply).toContain('जिल्हा'); expect(flow.handle('लातूर').reply).toContain('TEST-M');
    } finally { f.byRegion = old; }
  });
});

describe('pesticide framework', () => {
  const full = { crop: 'cotton', problem: 'whitefly', activeIngredient: 'TEST-AI', formulation: 'TEST-F', registeredCropPest: true, labelDose: 'TEST-DOSE', applicationMethod: 'TEST-M', phi: 'TEST-PHI', safety: 'TEST-S', source: 'TEST-SRC', verifiedOn: '2026-01-01', status: 'verified' };
  it('ships with no pesticide records', () => expect(PESTICIDES).toEqual([]));
  it('default: exact not-verified message', () => expect(chemicalText('cotton', 'whitefly')).toBe(NOT_VERIFIED_MR));
  it('shows a record only when fully verified', () => {
    expect(isDisplayable(full)).toBe(true); expect(chemicalText('cotton', 'whitefly', [full])).toContain('TEST-AI');
    for (const bad of [{ ...full, status: 'unverified' }, { ...full, phi: null }, { ...full, labelDose: '' }, { ...full, registeredCropPest: false }, { ...full, source: null }, { ...full, verifiedOn: undefined }]) {
      expect(isDisplayable(bad)).toBe(false); expect(chemicalText('cotton', 'whitefly', [bad])).toBe(NOT_VERIFIED_MR); }
  });
  it('a record for another crop/problem is never shown', () => expect(chemicalText('maize', 'whitefly', [full])).toBe(NOT_VERIFIED_MR));
  it('pest answers never contain a confirmed recommendation, doses, or confirmed diagnosis', () => {
    for (const p of PROBLEMS) { const a = kbAnswer(p.stems[0]); expect(a).toContain(NOT_VERIFIED_MR); expect(a).not.toMatch(DOSE); expect(a).toContain('निश्चित नाही'); expect(a).not.toContain('पडताळलेली शिफारस'); }
  });
});
