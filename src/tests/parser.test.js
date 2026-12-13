import { describe, it, expect } from 'vitest';
import { parse, parseConfirmation } from '../lib/parser.js';
import { createStore, DEMO_DIARY_KEY } from '../lib/storage.js';
import { answerRecall } from '../lib/recall.js';
import { addDays } from '../lib/dateUtils.js';
const T = '2026-11-29';
const p = (s, t = T) => parse(s, t);

describe('entries: crop + activity', () => {
  it.each([
    ['कॉटनला स्प्रे केला', 'cotton', 'spraying'],
    ['मक्याला वॉटर दिलं', 'maize', 'irrigation'],
    ['आज fertilizer टाकलं', null, 'fertilizer'],
    ['काल उसाला पाणी दिलं', 'sugarcane', 'irrigation'],
    ['गव्हाला पाणी दिले', 'wheat', 'irrigation'],
    ['आज कांद्याला पाणी दिलं', 'onion', 'irrigation'],
    ['वांग्याला फवारणी केली', 'brinjal', 'spraying'],
    ['टोमॅटोला खत दिलं', 'tomato', 'fertilizer'],
    ['कापसाची काढणी केली', 'cotton', 'harvesting'],
    ['तणनाशक फवारणी केली कापसाला', 'cotton', 'spraying'],
    ['Cotton la spray kela', 'cotton', 'spraying'],
    ['maize ला water दिलं', 'maize', 'irrigation'],
    ['१५ नोव्हेंबर रोजी कापूस पेरला', 'cotton', 'sowing'],
    ['मक्याची निंदणी केली', 'maize', 'weeding'],
  ])('%s', (s, crop, act) => {
    const r = p(s); expect(r.intent).toBe('entry'); expect(r.crop).toBe(crop); expect(r.activity).toBe(act);
  });
  it('तण काढलं = weeding, not harvest', () => { const r = p('तण काढलं'); expect(r.activity).toBe('weeding'); expect(r.missing).toEqual(['crop']); });
  it('"आज शेवटची फवारणी केली" is an entry', () => expect(p('आज शेवटची फवारणी केली').intent).toBe('entry'));
  it('two crops -> ambiguous, no guess', () => { const r = p('कापसाला आणि मक्याला पाणी दिलं'); expect(r.crop).toBeNull(); expect(r.ambiguous.crop).toHaveLength(2); });
  it('two activities -> ambiguous', () => { const r = p('कापसाला पाणी आणि खत दिले'); expect(r.activity).toBeNull(); expect(r.ambiguous.activity).toHaveLength(2); });
});

describe('dates and ordinals', () => {
  it('default today', () => { const r = p('कापसाला फवारणी केली'); expect(r.date).toBe(T); expect(r.dateFound).toBe(false); });
  it('काल / परवा', () => { expect(p('काल कापसाला फवारणी केली').date).toBe('2026-11-28'); expect(p('परवा कापसाला फवारणी केली').date).toBe('2026-11-27'); });
  it('Devanagari digit days ago', () => expect(p('३ दिवसांपूर्वी मक्याला खत दिले').date).toBe('2026-11-26'));
  it('word days ago', () => expect(p('तीन दिवसांपूर्वी कापसाला फवारणी केली').date).toBe('2026-11-26'));
  it('explicit date', () => expect(p('१५ नोव्हेंबर रोजी कापूस पेरला').date).toBe('2026-11-15'));
  it('future date -> previous year', () => expect(p('१५ नोव्हेंबर कापूस पेरला', '2026-11-10').date).toBe('2025-11-15'));
  it('ordinals', () => {
    expect(p('कापसाला दुसरी फवारणी केली').ordinal).toBe(2);
    expect(p('कापसाला चौथी फवारणी केली').ordinal).toBe(4);
    expect(p('कापसाला २ री फवारणी केली').ordinal).toBe(2);
  });
});

describe('intents', () => {
  it.each([
    'कांद्याचे पीक आता करू का? केलं तर खर्च आणि उत्पन्न किती येईल?',
    'kandyache peek atta karu ka?', 'आता कांदा लावू का?',
    'या हंगामात कोणते पीक घेणे योग्य राहील?',
    'कापूस काढल्यानंतर कोणते पीक घेऊ?', 'कमी पाण्यात कोणते पीक घेता येईल?', 'kanda lavu ka ani kharch kiti yeil?',
  ])('routes future crop planning before financial recall: %s', (question) => expect(p(question).intent).toBe('crop_planning'));
  it('keeps crop cultivation instructions as a general practice question', () => expect(p('कांद्याची लागवड करण्यासाठी कोणती तयारी करावी?').intent).toBe('practice_question'));
  it.each([
    'मी कापसाला शेवटची फवारणी कधी केली?', 'मी काल काय काम केले?',
    'माझ्या मक्याला खत कधी दिले?', 'माझ्या वहीत काय नोंद आहे?', 'कापसाला शेवटची फवारणी',
  ])('recall: %s', (s) => expect(p(s).intent).toBe('recall'));
  it('weather', () => { expect(p('हवामान सांगा').intent).toBe('weather'); expect(p('आज फवारणी करू का हवामान कसं आहे').intent).toBe('weather'); });
  it('crop question', () => { const r = p('मक्याची पाने पिवळी झाली'); expect(r.intent).toBe('crop_question'); expect(r.crop).toBe('maize'); });
  it.each([
    ['कांद्यावर अळी पडली आहे काय करू', 'crop_question'],
    ['कांद्याच्या पानांवर डाग पडले आहेत', 'crop_question'],
    ['कापसावर कोणती कीड आली आहे', 'crop_question'],
    ['कोणते कीटकनाशक वापरावे', 'crop_protection'],
    ['फवारणी करण्यापूर्वी काय काळजी घ्यावी', 'crop_protection'],
    ['हे औषध कांद्यावर वापरता येईल का', 'crop_protection'],
    ['What should I do about pests on my onion crop', 'crop_protection'],
    ['Is this fungicide registered for cotton', 'crop_protection'],
    ['फसल पर कीट का क्या करें', 'crop_protection'],
    ['क्या यह कीटनाशक प्याज पर पंजीकृत है', 'crop_protection'],
    ['kandyavar ali padli kay karu', 'crop_protection'],
    ['kandyavar favarni aadhi kay kalji ghya', 'crop_protection'],
    ['kandyavar konta keetnashak vaparava', 'crop_protection'],
  ])('crop-protection questions use the expected assistant intent: %s', (question, intent) => expect(p(question).intent).toBe(intent));
  it('crop-protection intent preserves explicit diary recall and completed spraying entries', () => {
    expect(p('मी कांद्याला शेवटचे औषध कधी फवारले?').intent).toBe('recall');
    const entry = p('आज कांद्यावर कीटकनाशक फवारले'); expect(entry.intent).toBe('entry'); expect(entry.activity).toBe('spraying');
    expect(p('आज कीटकनाशकासाठी 2,000 रुपये खर्च झाले').intent).toBe('recall');
  });
  it('unknown', () => expect(p('नमस्कार').intent).toBe('unknown'));
});

describe('confirmation', () => {
  it.each([['हो', 'yes'], ['होय', 'yes'], ['बरोबर', 'yes'], ['हां', 'yes'], ['हा', 'yes'],
    ['नाही', 'no'], ['नको', 'no'], ['चूक', 'no'], ['बरोबर नाही', null], ['कदाचित', null], ['हाँ', 'yes'], ['सही है', 'yes'], ['सेव करें', 'yes'], ['Confirm', 'yes'], ['Save it', 'yes'], ['Cancel', 'no'], ['Yes 4000', null], ['yes, weather tomorrow', null]])('%s', (s, r) => expect(parseConfirmation(s)).toBe(r));
});

describe('storage + recall', () => {
  const fake = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };
  it('persists across store instances', () => {
    const ls = fake(); createStore(ls).add({ crop: 'cotton', activity: 'spraying', date: T });
    expect(createStore(ls).list()).toHaveLength(1);
  });
  it('falls back to memory when storage throws', () => {
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() {} };
    const s = createStore(bad); s.add({ crop: 'maize', activity: 'fertilizer', date: T });
    expect(s.persistent).toBe(false); expect(s.list()).toHaveLength(1);
  });
  it('demo entries flagged sample; reset clears', () => {
    const ls = fake(); const s = createStore(ls, DEMO_DIARY_KEY); s.addDemo('2026-12-09', addDays);
    expect(s.list().every((e) => e.sample)).toBe(true); s.clear(); expect(s.list()).toEqual([]);
  });
  it('recall answers from entries only', () => {
    const s = createStore(fake(), DEMO_DIARY_KEY); s.addDemo('2026-12-09', addDays);
    expect(answerRecall(p('मी उसाला शेवटचे पाणी कधी दिले?'), s.list(), '2026-12-09')).toContain('आज');
    expect(answerRecall(p('उसाला फवारणी कधी केली?'), s.list(), '2026-12-09')).toBe('या पिकासाठी नोंद सापडली नाही.');
  });
  it('question punctuation alone never routes a general farm question to local recall', () => {
    for (const q of ['What is the best way to improve cotton growth?', 'कपास की बढ़त अच्छी करने का सबसे अच्छा तरीका क्या है?', 'कापसाची वाढ सुधारण्यासाठी कोणते मार्ग आहेत?']) {
      expect(p(q).intent).not.toBe('recall');
    }
    expect(p('मी उसाला शेवटचे पाणी कधी दिले?').intent).toBe('recall');
  });
});
