import { describe, it, expect, vi } from 'vitest';
import parse, { validateAdvisorAnswer, isLiveInformationQuestion } from '../../api/parse.js';
import entry from '../../api/entry.js';
import weatherAnswer from '../../api/weather-answer.js';
import plan, { buildOnionEvidence } from '../../api/plan.js';
import photo, { MAX_IMAGE_B64, validatePhotoSafety } from '../../api/crop-photo.js';
import { extractText, getModel, getFallbackModel, DEFAULT_MODEL, ENDPOINT, API_REVISION } from '../../api/_gemini.js';
import { cleanText, looksLikeDose } from '../lib/aiSafety.js';
import { fitSize } from '../lib/image.js';
import { appendPhotoAnswer, spokenPhoto, summarizePhoto } from '../lib/photoText.js';

const GOOD_PLAN_CROP = { name: 'Maize', whySuitable: 'A locally common option for this season when soil moisture is adequate.', waterNeed: 'medium', durationDaysMin: 90, durationDaysMax: 120, sowingWindow: 'Local sowing window; verify with the district advisory.', inputLevel: 'medium', costHeads: ['seed', 'labour'], costRangePerAcreMin: null, costRangePerAcreMax: null, pestsToWatch: ['fall armyworm'], checkFieldAdvice: 'Check soil moisture and scout leaves before planting.', risks: 'Rainfall and local market conditions may vary.' };
const GOOD_PLAN = { crops: [GOOD_PLAN_CROP], caveats: 'Durations and costs are approximate and depend on local conditions.', followUpQuestions: [] };

const KEY = 'TEST-KEY-do-not-leak-123456';
const res = () => { const r = { code: 0, body: null, status(n) { r.code = n; return r; }, json(o) { r.body = o; return r; } }; return r; };
const gem = (obj) => ({ ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] }] }) });
const advisorGem = ({ answer = '', followUpQuestion, ...extra }) => gem({ summary: followUpQuestion ? '' : answer, sections: [], followUps: [], needsClarification: followUpQuestion || null, ...extra });
const run = async (h, body, f, env = { GEMINI_API_KEY: KEY }, extra = {}) => { const r = res(); await h({ method: 'POST', body }, r, { env, fetchImpl: f, ...extra }); return r; };
const PHOTO_OK = { notAPlantPhoto: false, likelyCrop: 'unknown', cropConfidence: 0.2, likelyProblem: 'पानांवर डाग', problemConfidence: 0.2, otherPossibilities: [{ name: 'पाण्याचा ताण', reason: 'पिवळेपणा दिसतो' }], visibleEvidence: 'पानांवर पिवळे डाग दिसतात', whyItHappened: ['पाण्याचा ताण असू शकतो'], doNow: ['शेताची पाहणी करा'], prevention: ['नियमित निरीक्षण करा'], monitor: ['पुढील दिवसांत डाग वाढतात का पाहा'], questionsToConfirm: ['पेरणीनंतर किती दिवस झाले?'], expertReferral: 'KVK शी बोला' };
const IMG = Buffer.from('fake-jpeg-bytes').toString('base64');

describe('Gemini request shape (mocked network only)', () => {
  it('uses the Interactions endpoint, headers and body fields exactly', async () => {
    const f = vi.fn(async () => advisorGem({ answer: 'उत्तर' })); await run(parse, { text: 'कापूस?', language: 'mr' }, f);
    const [url, init] = f.mock.calls[0]; const b = JSON.parse(init.body);
    expect(url).toBe(ENDPOINT); expect(ENDPOINT).toBe('https://generativelanguage.googleapis.com/v1beta/interactions'); expect(init.method).toBe('POST');
    expect(init.headers['x-goog-api-key']).toBe(KEY); expect(init.headers['Api-Revision']).toBe('2026-05-20'); expect(API_REVISION).toBe('2026-05-20');
    expect(b.model).toBe('gemini-3.5-flash-lite'); expect(JSON.parse(b.input)).toMatchObject({ question: 'कापूस?', advisories: [] }); expect(typeof b.system_instruction).toBe('string'); expect(b.store).toBe(false);
    expect(b.response_format).toMatchObject({ type: 'text', mime_type: 'application/json' }); expect(b.response_format.schema.type).toBe('object'); expect(b.generation_config).toEqual({ thinking_level: 'low' });
  });
  it('model comes from GEMINI_MODEL, default gemini-3.5-flash-lite, never hardcoded in the request', async () => {
    expect(DEFAULT_MODEL).toBe('gemini-3.5-flash-lite'); expect(getModel({})).toBe('gemini-3.5-flash-lite'); expect(getModel({ GEMINI_MODEL: '  ' })).toBe('gemini-3.5-flash-lite');
    const f = vi.fn(async () => advisorGem({ answer: 'x' })); await run(parse, { text: 'q' }, f, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'gemini-3.1-flash-lite' }); expect(JSON.parse(f.mock.calls[0][1].body).model).toBe('gemini-3.1-flash-lite');
  });
  it('uses the configured fallback once for overloaded servers and avoids quota retries', async () => {
    expect(getFallbackModel({})).toBe('gemini-3.5-flash');
    const f = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce(advisorGem({ answer: 'उत्तर' }));
    const r = await run(parse, { text: 'q' }, f, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'primary', GEMINI_FALLBACK_MODEL: 'backup' });
    expect(r.code).toBe(200); expect(f).toHaveBeenCalledTimes(2); expect(JSON.parse(f.mock.calls[1][1].body).model).toBe('backup');
    const quota = vi.fn(async () => ({ ok: false, status: 429 })); await run(parse, { text: 'q' }, quota); expect(quota).toHaveBeenCalledTimes(1);
  });
  it('reads text only from steps[] model_output / content[] text parts', () => {
    expect(extractText({ steps: [{ type: 'thought', content: [{ type: 'text', text: 'NO' }] }, { type: 'model_output', content: [{ type: 'image' }, { type: 'text', text: 'A' }, { type: 'text', text: 'B' }] }] })).toBe('AB'); expect(extractText({})).toBe('');
  });
});
describe('/api/parse', () => {
  it.each([
    ['माझ्या कांद्याला अळी झाली आहे, काय करू?', 'onion'],
    ['कांद्याच्या पाती पिवळ्या पडत आहेत.', 'onion'],
    ['काकडीच्या पानांना अळी लागली आहे.', 'cucumber'],
    ['टोमॅटोच्या पानांवर पांढरी माशी आहे.', 'tomato'],
    ['कापसाची पाने वाकडी होत आहेत.', 'cotton'],
  ])('routes the Marathi crop problem to Gemini with crop-specific practical guidance rules: %s', async (question, crop) => {
    const f = vi.fn(async () => advisorGem({ answer: 'पानांच्या खालच्या बाजूची पाहणी करा आणि बाधित भागाची नोंद ठेवा.' }));
    const r = await run(parse, { text: question, language: 'mr', context: { today: '2026-12-13' } }, f);
    expect(r.code).toBe(200); expect(f).toHaveBeenCalledTimes(1);
    const request = JSON.parse(f.mock.calls[0][1].body); const modelInput = JSON.parse(request.input);
    expect(modelInput.question).toBe(question); expect(modelInput.context?.crop).toBe(crop);
    expect(request.system_instruction).toContain('Identify the likely pest or disease');
    expect(request.system_instruction).toContain('Include at least one low-risk action now');
    expect(request.system_instruction).toContain('only pesticide names, active ingredients');
    expect(modelInput.verifiedChemicalAdvice).toEqual([]);
    if (/अळी|white\s*fly|whitefly/u.test(question)) expect(r.body.advisoryNote).toBeTruthy();
  });
  it('shows the explicit onion registration and dose limitation in Marathi, Hindi and English', async () => {
    const questions = { mr: 'माझ्या कांद्याला अळी झाली आहे, काय करू?', hi: 'प्याज पर कीड़े हैं, क्या करूँ?', en: 'What should I do about onion pests?' };
    const expected = {
      mr: 'या समस्येसाठी योग्य औषधाची अधिकृत नोंदणी आणि मात्रा सध्या पडताळता आली नाही.',
      hi: 'उपयुक्त दवा का आधिकारिक पंजीकरण और मात्रा अभी सत्यापित नहीं हो सकी।',
      en: 'official registration and dose for a suitable medicine for this problem could not be verified',
    };
    for (const language of ['mr', 'hi', 'en']) {
      const response = await run(parse, { text: questions[language], language }, async () => advisorGem({ answer: 'Inspect the affected leaves and ask KVK.' }));
      expect(response.code).toBe(200); expect(response.body.advisoryNote).toContain(expected[language]);
    }
  });
  it.each([
    ['कांद्याच्या पाती पिवळ्या पडत आहेत, काय उपाय करावा?', 'onion', 'मातीतील ओलावा व मुळांची स्थिती तपासा; बाधित भागाची पाहणी करा.'],
    ['कांद्याच्या पानांवर अळीने नुकसान केले आहे, काय करू?', 'onion', 'पानांच्या घड्या तपासा आणि अळीचा फोटो किंवा नमुना ओळखीसाठी जतन करा.'],
    ['टोमॅटोवर पांढरी माशी दिसते, काय करावे?', 'tomato', 'पानांच्या खालच्या बाजूची पाहणी करा आणि ബാധित झाडांची संख्या नोंदवा.'],
    ['काकडीची पाने पिवळी पडत आहेत, काय उपाय करावा?', 'cucumber', 'मातीचा निचरा आणि पानांच्या खालची बाजू तपासा.'],
    ['मिरचीची पाने कुरळे होत आहेत, काय कारण असू शकते?', 'chilli', 'नवीन व जुन्या पानांची तुलना करा आणि किडी किंवा विषाणूची लक्षणे तपासा.'],
  ])('requests a practical Marathi Gemini answer for %s', async (question, crop, answer) => {
    const f = vi.fn(async () => advisorGem({ answer }));
    const response = await run(parse, { text: question, language: 'mr', context: { today: '2026-12-13' } }, f);
    expect(response.code).toBe(200); expect(response.body.answer).toContain(answer);
    const request = JSON.parse(f.mock.calls[0][1].body); const input = JSON.parse(request.input);
    expect(input.question).toBe(question); expect(input.context.crop).toBe(crop); expect(input.verifiedChemicalAdvice).toEqual([]);
    expect(request.system_instruction).toContain('Give at least one low-risk action now');
    expect(response.body.answer).not.toMatch(/\b(?:Roundup|Fipronil|imidacloprid)\b|मिली प्रति लिटर/u);
  });
  it('passes only a fresh official crop and pest label record for a matching chemical question', async () => {
    const advice = { crop: 'tomato', problem: 'tomato whitefly', problemAliases: ['whitefly'], verified: true, lastChecked: new Date().toISOString(), pesticideName: 'Verified test active', formulation: 'EC', concentration: '10%', waterVolume: '500 L/ha', applicationMethod: 'foliar application', preHarvestInterval: '7 days', safetyNotes: ['Wear gloves and eye protection.'], actives: [{ name: 'Verified test active', dose: '100', doseUnit: 'mL/ha' }], source: { name: 'PPQS test label', year: 2026, url: 'https://ppqs.gov.in/test-label.pdf' } };
    const answer = 'Likely whitefly. Verified test active, 10%, EC; 100 mL/ha in 500 L/ha by foliar application. Pre-harvest interval: 7 days. Wear gloves and eye protection. Source: PPQS test label 2026 https://ppqs.gov.in/test-label.pdf.';
    const f = vi.fn(async () => advisorGem({ answer }));
    const response = await run(parse, { text: 'Tomato whitefly', language: 'en' }, f, { GEMINI_API_KEY: KEY }, { verifiedAdvice: [advice] });
    const input = JSON.parse(JSON.parse(f.mock.calls[0][1].body).input);
    expect(response.code).toBe(200); expect(input.verifiedChemicalAdvice).toEqual([advice]); expect(response.body.answer).toContain('100 mL/ha'); expect(response.body.advisoryNote).toBeUndefined();
  });
  it.each([
    ['en', 'What is the current mandi rate for onion?', 'current scheme'],
    ['mr', 'आजचा कांद्याचा बाजारभाव काय आहे?', 'थेट वेब पडताळणी'],
    ['hi', 'आज प्याज का मंडी भाव क्या है?', 'लाइव वेब जाँच'],
  ])('does not invent live facts or sources for unavailable grounding (%s)', async (language, question, expected) => {
    expect(isLiveInformationQuestion(question)).toBe(true);
    const f = vi.fn(); const r = await run(parse, { text: question, language }, f);
    expect(r.code).toBe(200); expect(r.body.liveVerificationUnavailable).toBe(true); expect(r.body.answer).toContain(expected); expect(f).not.toHaveBeenCalled();
    expect(r.body.answer).not.toMatch(/https?:\/\//);
  });
  it('validates and returns the strict structured answer and capped follow-up list', async () => {
    const payload = { summary: 'Observe the crop and note how symptoms change.', sections: [{ heading: 'Field checks', points: ['Inspect several plants.', 'Record the affected area.'] }, { heading: 'When to consult', points: ['Ask a local KVK for confirmation.'] }], followUps: ['What stage is the crop at?', 'How much of the field is affected?'], needsClarification: null };
    const f = vi.fn(async () => advisorGem({ answer: payload.summary, ...payload }));
    const r = await run(parse, { text: 'What should I check?', language: 'en' }, f);
    expect(r.code).toBe(200); expect(r.body.structuredAnswer).toEqual(payload); expect(r.body.answer).toContain('Field checks');
    const schema = JSON.parse(f.mock.calls[0][1].body).response_format.schema;
    expect(schema.required).toEqual(['summary', 'sections', 'followUps', 'needsClarification']); expect(schema.additionalProperties).toBe(false);
  });
  it('rejects malformed section fields, too many follow-ups and unsafe text anywhere in the structure', async () => {
    const malformed = await run(parse, { text: 'q' }, async () => gem({ summary: 'OK.', sections: [{ heading: 'Check', points: [], extra: true }], followUps: [], needsClarification: null }));
    expect(malformed.body.error).toBe('bad_response');
    const tooMany = await run(parse, { text: 'q' }, async () => gem({ summary: 'OK.', sections: [], followUps: ['A?', 'B?', 'C?', 'D?'], needsClarification: null }));
    expect(tooMany.body.error).toBe('bad_response');
    const unsafe = await run(parse, { text: 'q' }, async () => gem({ summary: 'Inspect the field.', sections: [{ heading: 'Use Roundup', points: [] }], followUps: [], needsClarification: null }));
    expect(unsafe.body.error).toBe('unsafe_response');
  });
  it.each([
    ['Brand in a bullet', { heading: 'Next step', points: ['Use Roundup.'] }],
    ['Numeric dose in a bullet', { heading: 'Advice', points: ['Apply 2 ml per litre.'] }],
    ['Mixing in a heading', { heading: 'Mix products', points: ['Ask your KVK.'] }],
    ['Financial promise in a bullet', { heading: 'Income', points: ['You will earn 50000 from this crop.'] }],
    ['Hindi guarantee in a bullet', { heading: 'सलाह', points: ['आपको निश्चित लाभ मिलेगा।'] }],
  ])('rejects unsafe structured answer content: %s', async (_label, section) => {
    const r = await run(parse, { text: 'What should I do?', language: 'en' }, async () => gem({ summary: 'Check the field.', sections: [section], followUps: [], needsClarification: null }));
    expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response');
  });
  it('success returns the structured answer and localized expert reminder without leaking the key', async () => { const r = await run(parse, { text: 'टोमॅटो', language: 'hi', context: {} }, async () => advisorGem({ answer: 'पानों की जाँच करें।' })); expect(r.code).toBe(200); expect(r.body.answer).toBe('पानों की जाँच करें।\nस्थानीय पुष्टि के लिए कृषि अधिकारी या KVK से सलाह लें।'); expect(r.body.structuredAnswer).toEqual({ summary: 'पानों की जाँच करें।', sections: [], followUps: [], needsClarification: null }); expect(JSON.stringify(r.body)).not.toContain(KEY); });
  it('passes only the relevant crop context and a validated follow-up question', async () => {
    const context = { today: '2026-12-10', season: 'rabi', crops: ['onion', 'cotton'], recentActivities: [{ crop: 'onion', activity: 'irrigation', date: '2026-12-09', note: 'private free text' }, { crop: 'cotton', activity: 'spray', date: '2026-12-08' }], ledgerSummary: { income: 999999 }, recentConversation: [{ text: 'private conversation' }] };
    const f = vi.fn(async () => advisorGem({ answer: '', followUpQuestion: 'How many days since sowing?' }));
    const r = await run(parse, { text: 'What should I do about onion leaves?', language: 'en', context }, f);
    expect(r.code).toBe(200); expect(r.body).toMatchObject({ ok: true, answer: '', followUpQuestion: 'How many days since sowing?', structuredAnswer: { summary: '', sections: [], followUps: [], needsClarification: 'How many days since sowing?' } });
    const req = JSON.parse(f.mock.calls[0][1].body); const modelInput = JSON.parse(req.input);
    expect(modelInput.context).toMatchObject({ today: '2026-12-10', season: 'rabi', crop: 'onion', recentActivities: [{ crop: 'onion', activity: 'irrigation', date: '2026-12-09' }] });
    expect(JSON.stringify(modelInput)).not.toMatch(/999999|private free text|private conversation|cotton/);
    expect(req.system_instruction).toContain('one short clarifying question');
  });
  it('keeps a valid Gemini answer visible when it also returns a clarification', async () => {
    const r = await run(parse, { text: 'कांद्याच्या पाती पिवळ्या पडत आहेत, काय उपाय करावा?', language: 'mr' }, async () => gem({ summary: 'पाण्याचा निचरा आणि मुळांची स्थिती तपासा.', sections: [{ heading: 'तात्काळ उपाय', points: ['शेतात पाणी साचू देऊ नका.'] }], followUps: ['समस्या किती क्षेत्रात आहे?'], needsClarification: 'कांदा कोणत्या वाढीच्या टप्प्यात आहे?' }));
    expect(r.code).toBe(200);
    expect(r.body.answer).toContain('पाण्याचा निचरा आणि मुळांची स्थिती तपासा.');
    expect(r.body.followUpQuestion).toBeUndefined();
    expect(r.body.structuredAnswer.needsClarification).toBe('कांदा कोणत्या वाढीच्या टप्प्यात आहे?');
  });
  it('omits all diary and financial context from a general question even if the client sends it', async () => {
    const f = vi.fn(async () => advisorGem({ answer: 'Improve soil structure with locally available organic matter and seek soil testing guidance.' }));
    await run(parse, { text: 'How can I improve soil health?', language: 'en', context: { recordedFinanceByCrop: { cotton: { income: 99999 } }, recentActivities: [{ crop: 'cotton', activity: 'spray', note: 'private' }], recentConversation: [{ text: 'private chat' }] } }, f);
    const request = JSON.parse(f.mock.calls[0][1].body); expect(request.input).not.toMatch(/99999|private|recordedFinance|recentConversation/);
  });
  it('scopes permitted weather and diary facts to the asked crop and excludes finance', async () => {
    const f = vi.fn(async () => advisorGem({ answer: 'Check the leaves and ask a KVK.' }));
    const context = { crop: 'onion', location: 'Pune', weather: { location: 'Pune', savedMinutesAgo: 22, temperatureC: 25, rainChancePercent: 40, windKmh: 8, fabricated: 'ignore' }, recentActivities: [{ crop: 'onion', activity: 'irrigation', date: '2026-12-09' }, { crop: 'cotton', activity: 'spraying', date: '2026-12-08' }], recordedFinanceByCrop: { onion: { income: 99999 } } };
    await run(parse, { text: 'How are onion leaves?', language: 'en', context }, f);
    const modelInput = JSON.parse(JSON.parse(f.mock.calls[0][1].body).input);
    expect(modelInput.context).toMatchObject({ crop: 'onion', weather: { location: 'Pune', temperatureC: 25, rainChancePercent: 40, windKmh: 8 }, recentActivities: [{ crop: 'onion', activity: 'irrigation', date: '2026-12-09' }] });
    expect(JSON.stringify(modelInput)).not.toMatch(/99999|cotton|fabricated/);
  });
  it('keeps only same-crop recent turns and drops unlabelled, other-crop, and money-bearing chat', async () => {
    const f = vi.fn(async () => advisorGem({ answer: 'Check the crop and ask KVK.' }));
    const recentConversation = [
      { role: 'farmer', text: 'Cotton leaves are curling.' },
      { role: 'assistant', text: 'For cotton, inspect new leaves.' },
      { role: 'farmer', text: 'Onion is growing nearby.' },
      { role: 'farmer', text: 'Cotton expense was ₹500.' },
      { role: 'farmer', text: 'Cotton expense was 500.' },
      { text: 'Cotton is doing well.' },
    ];
    await run(parse, { text: 'What should I check for cotton?', language: 'en', context: { crop: 'cotton', recentConversation } }, f);
    const modelInput = JSON.parse(JSON.parse(f.mock.calls[0][1].body).input);
    expect(modelInput.context.recentConversation).toEqual(recentConversation.slice(0, 2));
  });
  it('requires the selected-language expert reminder, rejects extra JSON fields and unverified money amounts', async () => {
    const context = { today: '2026-12-10' };
    const good = await run(parse, { text: 'How should I scout?', language: 'en', context }, async () => advisorGem({ answer: 'Inspect several plants and ask your local KVK.' }));
    expect(good.body.answer).toContain('For local confirmation, consult your agriculture officer or KVK.');
    expect((await run(parse, { text: 'q', context }, async () => advisorGem({ answer: 'Check the field.', extra: true }))).body.error).toBe('bad_response');
    expect(validateAdvisorAnswer('The cost is ₹500.', [])).toBe(false);
  });
  it('sends only crop/problem-matched non-chemical advisory context and adds the localized no-dose reminder', async () => {
    const f = vi.fn(async () => advisorGem({ answer: 'Inspect the maize whorl and ask KVK to confirm the cause.' }));
    const r = await run(parse, { text: 'Maize fall armyworm on leaves, what should I check?', language: 'en', context: { today: '2026-12-10' } }, f);
    expect(r.code).toBe(200); expect(r.body.advisoryNote).toContain('Current official registration and label directions');
    const input = JSON.parse(JSON.parse(f.mock.calls[0][1].body).input);
    expect(input.advisories).toHaveLength(1); expect(input.advisories[0].crop).toBe('maize'); expect(input.advisories[0].nonChemicalSteps.length).toBeGreaterThan(0); expect(input.advisories[0]).not.toHaveProperty('actives'); expect(input.advisories[0]).not.toHaveProperty('verified');
    expect(JSON.parse(f.mock.calls[0][1].body).system_instruction).toContain('If verifiedChemicalAdvice is empty, do not name any pesticide');
  });
  it('sends no advisory entries for an unmatched crop problem', async () => {
    const f = vi.fn(async () => advisorGem({ answer: 'Check field symptoms and ask KVK to confirm.' }));
    await run(parse, { text: 'There is an unfamiliar disease on my crop.', language: 'en', context: {} }, f);
    expect(JSON.parse(JSON.parse(f.mock.calls[0][1].body).input).advisories).toEqual([]);
  });
  it('rejects all chemical names and doses even when a legacy advisory is marked verified', () => {
    const entry = { verified: true, source: { name: 'State Agricultural University', year: 2025 }, actives: [{ name: 'Testactive', dose: '2', doseUnit: 'g/L' }] };
    expect(validateAdvisorAnswer('Testactive 2 g/L. Source: State Agricultural University, 2025.', [entry])).toBe(false);
    expect(validateAdvisorAnswer('Testactive 3 g/L. Source: State Agricultural University, 2025.', [entry])).toBe(false);
    expect(validateAdvisorAnswer('Testactive 2 g/L. Source: State Agricultural University, 2025.', [{ ...entry, verified: false }])).toBe(false);
    expect(validateAdvisorAnswer('Use Roundup 2 ml/L.', [])).toBe(false);
    expect(validateAdvisorAnswer('Use 2 g/L.', [])).toBe(false);
    expect(validateAdvisorAnswer('Testactive 2 g/L. Source: State Agricultural University, 2025.', [{ ...entry, actives: [{ ...entry.actives[0], dose: '' }] }])).toBe(false);
  });
  it.each(['Spray 20 ml per litre.', 'Use Roundup.', 'Mix two products.', 'Guaranteed success.'])('rejects unsafe contextual advice: %s', async (answer) => {
    const r = await run(parse, { text: 'What should I do?', language: 'en', context: { today: '2026-12-10' } }, async () => advisorGem({ answer }));
    expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response');
  });
  it.each(['Use Roundup.', 'Use Fipronil for onion thrips.', 'Spray 20 ml per litre.', 'Spray weekly for three weeks.', 'Mix two products.', 'This product is registered for onion thrips.'])('rejects unsafe crop-protection output even without optional context: %s', async (answer) => {
    const r = await run(parse, { text: 'What should I do about onion thrips?', language: 'en' }, async () => advisorGem({ answer }));
    expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response');
  });
  it.each([
    ['mr', 'फिप्रोनिल २ मिलीलीटर पाण्यात मिसळा आणि ७ दिवसांनी पुन्हा फवारणी करा।'],
    ['hi', 'इमिडाक्लोप्रिड २ मिली प्रति लीटर मिलाकर हर ७ दिन में छिड़कें।'],
    ['en', 'Apply Fipronil at 2 ml per litre; repeat every 7 days.'],
    ['en', 'AcmeGuard can be used for the onion pest.'],
  ])('rejects localized chemical, dose and schedule advice (%s)', async (language, answer) => {
    const response = await run(parse, { text: language === 'mr' ? 'कांद्यावर थ्रिप्स आले आहेत' : language === 'hi' ? 'प्याज पर कीट हैं' : 'onion pests', language }, async () => advisorGem({ answer }));
    expect(response.code).toBe(502); expect(response.body.error).toBe('unsafe_response');
  });
  it('still returns useful safe crop-protection education without optional context', async () => {
    const answer = 'Inspect several plants, record how much of the field is affected, and consult your KVK for local IPM guidance.';
    const r = await run(parse, { text: 'What should I do about onion thrips?', language: 'en' }, async () => advisorGem({ answer }));
    expect(r.code).toBe(200); expect(r.body.answer).toContain(answer); expect(r.body.advisoryNote).toBeTruthy();
  });
  it('caps the optional farm context before calling Gemini', async () => {
    const f = vi.fn(); const r = await run(parse, { text: 'q', context: { notes: 'x'.repeat(9001) } }, f);
    expect(r.code).toBe(413); expect(f).not.toHaveBeenCalled();
  });
  it('language goes into the instruction', async () => { const f = vi.fn(async () => advisorGem({ answer: 'x' })); await run(parse, { text: 'q', language: 'en' }, f); expect(JSON.parse(f.mock.calls[0][1].body).system_instruction).toContain('English'); });
  it('no API key: 503 no_key and no network call (app still works with rule-based fallback)', async () => { const f = vi.fn(); const r = await run(parse, { text: 'q' }, f, {}); expect(r.code).toBe(503); expect(r.body).toEqual({ ok: false, error: 'no_key' }); expect(f).not.toHaveBeenCalled(); });
  it('logs Gemini failure category without logging API keys or raw provider details', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await run(parse, { text: 'onion problem', language: 'en' }, async () => ({ ok: false, status: 429 }), { GEMINI_API_KEY: KEY });
    expect(warning).toHaveBeenCalledWith('[api/parse] Gemini request failed', expect.objectContaining({ kind: 'rate_limit', status: 429 }));
    expect(JSON.stringify(warning.mock.calls)).not.toContain(KEY); warning.mockRestore();
  });
  it('maps overload 503, rate limit 429, 404 model and network failures without leaking detail', async () => {
    const st = (s) => async () => ({ ok: false, status: s, json: async () => ({ error: { message: `secret ${KEY}` } }) });
    expect((await run(parse, { text: 'q' }, st(503))).body.error).toBe('overloaded'); expect((await run(parse, { text: 'q' }, st(429))).code).toBe(429); expect((await run(parse, { text: 'q' }, st(404))).body.error).toBe('model_unavailable');
    const r = await run(parse, { text: 'q' }, async () => { throw new Error(KEY); }); expect(r.body.error).toBe('network'); expect(JSON.stringify(r.body)).not.toContain(KEY);
  });
  it('times out (60 s limit, shortened here) with 504', async () => {
    const f = (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))); const r = await run(parse, { text: 'q' }, f, { GEMINI_API_KEY: KEY }, { timeoutMs: 30 }); expect(r.code).toBe(504); expect(r.body.error).toBe('timeout');
  });
  it('rejects empty input, wrong method; bad JSON from the model is a failure not a crash', async () => {
    expect((await run(parse, { text: '  ' }, vi.fn())).code).toBe(400); const r = res(); await parse({ method: 'GET' }, r, {}); expect(r.code).toBe(405);
    expect((await run(parse, { text: 'q' }, async () => gem('not json'))).body.error).toBe('bad_json');
  });
  it('safety: unsafe dose and mixing advice is rejected rather than partially cleaned', async () => { const r = await run(parse, { text: 'q', language: 'en' }, async () => advisorGem({ answer: 'Mix 20 ml per litre of water.' })); expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response'); expect(JSON.stringify(r.body)).not.toMatch(/20 ml/); });
});
describe('/api/entry (mocked Gemini extraction only)', () => {
  const good = { kind: 'expense', crop: 'onion', category: 'seeds', amount_inr: 1500, quantity: null, unit: null, price_per_unit_inr: null, date_offset_days: 0, confidence: 1.2 };
  it('returns a validated extraction with clamped confidence for farmer confirmation', async () => {
    const r = await run(entry, { text: 'आज कांदा बियाणे पंधराशे रुपये', language: 'mr' }, async () => gem(good));
    expect(r.code).toBe(200); expect(r.body.result).toEqual({ ...good, confidence: 1 });
  });
  it.each(['not json', { ...good, crop: 3 }, { ...good, amount_inr: -1 }, { ...good, quantity: 2, unit: null, price_per_unit_inr: 10 }])('rejects malformed provider output %j', async (value) => {
    expect((await run(entry, { text: 'q' }, async () => gem(value))).code).toBe(502);
  });
  it('keeps unclear or missing fields null and does not invent them', async () => {
    const unclear = { kind: 'unclear', crop: null, category: null, amount_inr: null, quantity: null, unit: null, price_per_unit_inr: null, date_offset_days: null, confidence: 0.1 };
    expect((await run(entry, { text: 'q' }, async () => gem(unclear))).body.result).toEqual(unclear);
  });
  it('clamps confidence and date offsets to safe ranges', async () => {
    const farPast = { ...good, confidence: -2, date_offset_days: -90 }; expect((await run(entry, { text: 'q' }, async () => gem(farPast))).body.result).toMatchObject({ confidence: 0, date_offset_days: -30 });
  });
  it('retries one overloaded primary using the fallback model', async () => {
    const f = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce(gem(good));
    const r = await run(entry, { text: 'q' }, f, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'primary', GEMINI_FALLBACK_MODEL: 'backup' });
    expect(r.code).toBe(200); expect(f).toHaveBeenCalledTimes(2); expect(JSON.parse(f.mock.calls[1][1].body).model).toBe('backup');
  });
  it('returns no_key without making a provider call', async () => {
    const f = vi.fn(); const r = await run(entry, { text: 'q' }, f, {}); expect(r.code).toBe(503); expect(r.body.error).toBe('no_key'); expect(f).not.toHaveBeenCalled();
  });
});
describe('/api/plan (official evidence and explicit gaps)', () => {
  it('asks district/area and soil/water details, then returns only cited Maharashtra Rabi onion evidence', async () => {
    const f = vi.fn(); const question = 'कांद्याचे पीक आता करू का? केलं तर खर्च आणि उत्पन्न किती येईल?';
    const first = await run(plan, { text: question, language: 'mr' }, f);
    expect(first.body).toMatchObject({ ok: true, crops: [], followUpQuestions: ['तुमचा जिल्हा कोणता आणि कांदा लागवडीसाठी किती क्षेत्र आहे?'] });
    const second = await run(plan, { text: question, language: 'mr', context: { season: 'rabi', followUpAnswers: [{ question: 'District and area?', answer: 'Pune, 2 acres' }] } }, f);
    expect(second.body.followUpQuestions).toHaveLength(1); expect(second.body.followUpQuestions[0]).toContain('मातीचा प्रकार');
    const final = await run(plan, { text: question, language: 'mr', context: { season: 'rabi', followUpAnswers: [{ question: 'District and area?', answer: 'Pune, 2 acres' }, { question: 'Soil and water?', answer: 'Black soil, irrigation' }] } }, f);
    expect(final.body.followUpQuestions).toEqual([]); expect(final.body.caveats).toContain('खर्च व आजचा पडताळलेला बाजारभाव');
    expect(first.body.crops).toEqual([]); expect(second.body.crops[0]).toMatchObject({ cropId: 'onion', yield: { tonnesPerHa: { min: 30, max: 32 }, variety: 'भिमा लाल' }, cost: null, marketPrice: null, grossRevenue: null });
    expect(second.body.crops[0].yield.source.url).toContain('icar.gov.in'); expect(final.body.crops[0].source.url).toContain('icar.gov.in');
    expect(f).not.toHaveBeenCalled();
  });
  it.each([['hi', 'कुल बिक्री-मूल्य नहीं निकाला गया'], ['en', 'cost and gross revenue are not calculated']])('clearly marks unavailable estimates in %s', async (language, expected) => {
    const r = await run(plan, { text: 'Should I plant onion?', language, context: { district: 'Pune', landArea: '2 acres', soilType: 'black', waterAvailability: 'irrigated' } }, vi.fn());
    expect(r.code).toBe(200); expect(r.body.crops).toEqual([]); expect(r.body.followUpQuestions).toEqual([]); expect(r.body.caveats).toContain(expected);
  });
  it('validates empty input and bounded context without external calls', async () => {
    const f = vi.fn(); expect((await run(plan, { text: ' ', context: {} }, f)).code).toBe(400);
    expect((await run(plan, { text: 'question', context: { note: 'x'.repeat(9001) } }, f)).code).toBe(413); expect(f).not.toHaveBeenCalled();
  });
  it('computes gross revenue in code only when a recent sourced mandi quote and area exist', () => {
    const now = new Date().toISOString(); const quote = { pricePerQuintal: 2000, asOf: now, source: { name: 'Test official quote', url: 'https://example.gov/quote' } };
    const result = buildOnionEvidence({ district: 'Pune', season: 'rabi', landAreaAcres: 2, marketQuote: quote, language: 'en' });
    expect(result.grossRevenue.min).toBe(Math.round(30 * 0.40468564224 * 10 * 2000 * 2));
    expect(result.marketPrice).toMatchObject({ pricePerQuintal: 2000, source: quote.source });
    expect(buildOnionEvidence({ district: 'Pune', season: 'kharif', landAreaAcres: 2 })).toBeNull();
    expect(buildOnionEvidence({ district: 'Unknown outside state', season: 'rabi' })).toBeNull();
  });
  it('does not turn an unsupported general crop-planning question into an onion recommendation', async () => {
    const response = await run(plan, { text: 'Which crop should I plant this season?', language: 'en', context: { district: 'Pune', landArea: '2 acres', season: 'rabi', soilType: 'loam', waterAvailability: 'irrigated' } }, vi.fn());
    expect(response.body.crops).toEqual([]); expect(response.body.unavailable[0]).toContain('cannot recommend other crops');
  });
});

describe('/api/weather-answer (mocked Gemini only)', () => {
  const forecast = { source: 'Open-Meteo', location: 'Baramati, Pune', date: '2026-12-10', day_label_key: 'weather.tomorrow', age_minutes: 3, stale: false, crop: 'onion', daily: { rain_probability_percent: 70, rainfall_mm: 4.5, maximum_wind_kmh: 18, minimum_temperature_c: 21, maximum_temperature_c: 32 }, two_hour_steps: [{ time: '2026-12-10T08:00', temperature_c: 24.5, rain_chance_percent: 10, wind_kmh: 6 }, { time: '2026-12-10T10:00', temperature_c: 27, rain_chance_percent: 20, wind_kmh: 8 }] };
  const good = 'Tomorrow’s forecast has a 70% rain chance and maximum wind of 18 km/h, so conditions look less suitable for spraying. The 08:00 step has 6 km/h wind. Follow the product label and consult your agriculture officer or KVK.';
  it('sends the exact supplied daily/hourly values, question and language to Gemini', async () => {
    const f = vi.fn(async () => gem({ answer: good })); const r = await run(weatherAnswer, { text: 'Can I spray onion tomorrow?', language: 'en', forecast }, f);
    expect(r.code).toBe(200); expect(r.body.answer).toBe(good);
    const input = JSON.parse(f.mock.calls[0][1].body).input; expect(input).toContain('Can I spray onion tomorrow?'); expect(input).toContain(JSON.stringify(forecast));
    expect(JSON.parse(f.mock.calls[0][1].body).system_instruction).toContain('at most 5 short sentences');
  });
  it.each([
    ['mr', 'उद्या पावसाची शक्यता 70% आणि कमाल वारा 18 किमी/तास आहे, त्यामुळे फवारणीसाठी परिस्थिती कमी अनुकूल दिसते. 08:00 च्या टप्प्यात वारा 6 किमी/तास आहे. उत्पादनाच्या लेबलचे पालन करा आणि कृषी अधिकारी किंवा KVK चा सल्ला घ्या.'],
    ['hi', 'कल बारिश की संभावना 70% और अधिकतम हवा 18 किमी/घंटा है, इसलिए छिड़काव के लिए मौसम कम अनुकूल दिखता है। 08:00 के समय हवा 6 किमी/घंटा है। उत्पाद का लेबल मानें और कृषि अधिकारी या KVK से सलाह लें।'],
    ['en', good],
  ])('validates answers in %s', async (language, answer) => { expect((await run(weatherAnswer, { text: 'spray tomorrow', language, forecast }, async () => gem({ answer }))).code).toBe(200); });
  it('requires a crop question when crop is missing', async () => {
    const noCrop = { ...forecast, crop: null }; const response = await run(weatherAnswer, { text: 'Can I spray tomorrow?', language: 'en', forecast: noCrop }, async () => gem({ answer: '', followUpQuestion: 'Which crop is this for?' })); expect(response.code).toBe(200); expect(response.body).toEqual({ ok: true, answer: '', followUpQuestion: 'Which crop is this for?' });
  });
  it.each([
    'Apply 10 ml per litre; follow the product label and consult your agriculture officer or KVK.',
    'Use Roundup; follow the product label and consult your agriculture officer or KVK.',
    'It is safe to spray; follow the product label and consult your agriculture officer or KVK.',
    'The forecast gives 70% rain and 18 km/h wind. It is less suitable. Follow the product label and consult your agriculture officer or KVK. Spray after 15 hours.',
  ])('rejects doses, named products, guarantees or forecast numbers not supplied', async (answer) => { expect((await run(weatherAnswer, { text: 'spray tomorrow', language: 'en', forecast }, async () => gem({ answer }))).body.error).toBe('unsafe_response'); });
  it('rejects malformed forecasts and answers, maps Gemini failure safely, and uses no keyless network request', async () => {
    expect((await run(weatherAnswer, { text: 'q', language: 'en', forecast: { ...forecast, daily: { ...forecast.daily, rain_probability_percent: 1000 } } }, vi.fn())).body.error).toBe('bad_forecast');
    expect((await run(weatherAnswer, { text: 'q', language: 'en', forecast }, async () => gem('not json'))).body.error).toBe('bad_json');
    expect((await run(weatherAnswer, { text: 'q', language: 'en', forecast }, async () => ({ ok: false, status: 503 }))).body.error).toBe('overloaded');
    const f = vi.fn(); const noKey = await run(weatherAnswer, { text: 'q', language: 'en', forecast }, f, {}); expect(noKey.body.error).toBe('no_key'); expect(f).not.toHaveBeenCalled();
  });
});
describe('/api/crop-photo', () => {
  const body = (x = {}) => ({ image: IMG, mimeType: 'image/jpeg', language: 'mr', ...x });
  it('sends text + image parts and returns the structured result', async () => {
    const f = vi.fn(async () => gem(PHOTO_OK)); const r = await run(photo, body({ note: 'पाने पिवळी' }), f); expect(r.code).toBe(200); expect(r.body.result.visibleEvidence).toContain('पिवळे');
    const b = JSON.parse(f.mock.calls[0][1].body); expect(b.input[0].type).toBe('text'); expect(b.input[1]).toMatchObject({ type: 'image', mime_type: 'image/jpeg', data: IMG }); expect(b.store).toBe(false); expect(b.generation_config.thinking_level).toBe('low');
  });
  it('server-scopes photo history to the named crop and whitelists limited cached weather', async () => {
    const f = vi.fn(async () => gem(PHOTO_OK));
    await run(photo, body({ note: 'Onion leaves', context: { today: '2026-12-10', weather: { location: 'Pune', savedMinutesAgo: 15, temperatureC: 24, rainChancePercent: 25, windKmh: 8, secret: 'drop this' }, recentActivitiesByCrop: { onion: [{ activity: 'irrigation', date: '2026-12-09', note: 'free text secret' }], cotton: [{ activity: 'spraying', date: '2026-12-08' }] }, ledgerSummary: { income: 99999 } } }), f);
    const request = JSON.parse(f.mock.calls[0][1].body); const prompt = request.input[0].text;
    expect(prompt).toContain('irrigation'); expect(prompt).toContain('Pune');
    const safeContext = JSON.parse(prompt.match(/Permitted saved farm context .*?: (\{.*\})\nReturn exactly/s)[1]);
    expect(JSON.stringify(safeContext)).not.toMatch(/free text secret|99999|spraying|drop this/);
  });
  it('no key -> 503, nothing sent', async () => { const f = vi.fn(); expect((await run(photo, body(), f, {})).code).toBe(503); expect(f).not.toHaveBeenCalled(); });
  it('validates image, type and size', async () => {
    const f = vi.fn(); expect((await run(photo, body({ image: '' }), f)).body.error).toBe('bad_image'); expect((await run(photo, body({ image: '<script>' }), f)).body.error).toBe('bad_image');
    expect((await run(photo, body({ mimeType: 'application/pdf' }), f)).body.error).toBe('bad_type'); expect((await run(photo, body({ image: 'A'.repeat(MAX_IMAGE_B64 + 4) }), f)).code).toBe(413); expect(f).not.toHaveBeenCalled();
  });
  it('accepts a data: URL prefix', async () => { expect((await run(photo, body({ image: `data:image/jpeg;base64,${IMG}` }), async () => gem(PHOTO_OK))).code).toBe(200); });
  it('follow-ups are bounded to 3 and passed as context', async () => {
    const f = vi.fn(async () => gem(PHOTO_OK)); const fu = [{ q: 'पेरणीनंतर किती दिवस?', a: 'वीस दिवस' }, { q: 'किती भाग बाधित?', a: 'एक चतुर्थांश' }];
    await run(photo, body({ followUps: fu, question: '' }), f); const p = JSON.parse(f.mock.calls[0][1].body).input[0].text; expect(p).toContain('Q: पेरणीनंतर किती दिवस?'); expect(p).toContain('A: वीस दिवस'); expect(p).toContain('Q: किती भाग बाधित?');
    expect((await run(photo, body({ followUps: [1, 2, 3, 4].map((n) => ({ q: `q${n}`, a: 'a' })) }), vi.fn())).code).toBe(429);
  });
  it('safety: rejects doses in any field; prompt forbids doses, mixing and brands', async () => {
    const f = vi.fn(async () => gem({ ...PHOTO_OK, doNow: ['५ मिली प्रति लिटर फवारा', 'पाहणी करा'], expertReferral: 'Use 2% EC' })); const r = await run(photo, body(), f);
    expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response'); expect(JSON.stringify(r.body)).not.toMatch(/५ मिली|2% EC/);
    const request = JSON.parse(f.mock.calls[0][1].body); const prompt = `${request.system_instruction} ${request.input[0].text}`; expect(prompt).toMatch(/doses, quantities, dilution ratios, mixes/); expect(prompt).toMatch(/Never name any chemical/); expect(prompt).toMatch(/qualified expert confirmation/);
  });
  it('preserves bounded confidence, alternatives and confirmation questions', async () => {
    const uncertain = { ...PHOTO_OK, likelyCrop: 'cotton', cropConfidence: 0.95, problemConfidence: 0.35, otherPossibilities: [{ name: 'A', reason: 'B' }, { name: 'C', reason: 'D' }] };
    const r = await run(photo, body(), async () => gem(uncertain)); expect(r.body.result.cropConfidence).toBe(0.95); expect(r.body.result.problemConfidence).toBe(0.35); expect(r.body.result.otherPossibilities).toHaveLength(2);
    expect((await run(photo, body(), async () => gem({ ...uncertain, questionsToConfirm: ['a', 'b', 'c', 'd'] }))).body.error).toBe('bad_response');
    expect((await run(photo, body(), async () => gem({ ...uncertain, cropConfidence: 1.1 }))).body.error).toBe('bad_response');
  });
  it('never sends or returns photo chemical advice, even when a verified advisory is supplied', async () => {
    const entry = { crop: 'onion', problem: 'onion thrips', verified: true, actives: [{ name: 'Generic active', dose: 'STORED-DOSE', doseUnit: 'STORED-UNIT' }], preHarvestInterval: 'STORED-PHI', safetyNotes: ['STORED-SAFETY'], source: { name: 'Official source', year: 2026 } };
    const f = vi.fn(async () => gem(PHOTO_OK));
    const r = await run(photo, body({ note: 'Onion thrips', language: 'en' }), f, { GEMINI_API_KEY: KEY }, { advisories: [entry] });
    const requestText = JSON.stringify(JSON.parse(f.mock.calls[0][1].body).input);
    expect(r.code).toBe(200); expect(r.body.result).not.toHaveProperty('verifiedAdvisory');
    expect(JSON.stringify(r.body)).not.toMatch(/Generic active|STORED-DOSE|STORED-PHI|STORED-SAFETY|Official source/);
    expect(requestText).not.toMatch(/Generic active|STORED-DOSE|STORED-PHI|STORED-SAFETY/);
    expect(requestText).toMatch(/Never name any chemical/);
  });
  it('passes only bounded provided diary and cached-weather context without fetching it', async () => {
    const context = { today: '2026-12-10', recentActivitiesByCrop: { onion: [{ activity: 'spray', date: '2026-12-09' }] }, weather: { location: 'Baramati', savedMinutesAgo: 18, temperatureC: 24, rainChancePercent: 20, windKmh: 9 } };
    const f = vi.fn(async () => gem(PHOTO_OK)); await run(photo, body({ context }), f);
    const prompt = JSON.parse(f.mock.calls[0][1].body).input[0].text; expect(prompt).toContain('Baramati'); expect(prompt).toContain('spray'); expect(prompt).toMatch(/never invent/i);
    expect((await run(photo, body({ context: 'x'.repeat(6001) }), vi.fn())).body.error).toBe('context_too_large');
  });
  it.each([
    ['brand', { doNow: ['Spray Roundup today.'] }], ['dose', { doNow: ['Use 20 ml per litre.'] }], ['mix', { doNow: ['Mix two products.'] }], ['guarantee', { visibleEvidence: 'Guaranteed recovery.' }],
  ])('rejects photo response %s injection', async (_kind, patch) => {
    const r = await run(photo, body(), async () => gem({ ...PHOTO_OK, ...patch })); expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response');
  });
  it('rejects chemical names, doses, schedules, mixes, guarantees and blocklisted names in any photo field', () => {
    const clear = { ...PHOTO_OK, likelyCrop: 'onion', cropConfidence: 0.9, likelyProblem: 'thrips', problemConfidence: 0.9 };
    for (const bad of [{ visibleEvidence: 'imidacloprid residue visible' }, { doNow: ['Use 20 ml per litre.'] }, { doNow: ['Spray weekly for three weeks.'] }, { prevention: ['Mix two products.'] }, { monitor: ['Guaranteed recovery.'] }]) expect(validatePhotoSafety({ ...clear, ...bad })).toBe(false);
    expect(validatePhotoSafety(clear, { blockedNames: ['thrips'] })).toBe(false);
  });
  it('not-a-plant photo is passed through; failures give safe errors; 60 s timeout is configured', async () => {
    const nonPlant = { ...PHOTO_OK, notAPlantPhoto: true, likelyCrop: '', cropConfidence: 0, likelyProblem: '', problemConfidence: 0, otherPossibilities: [], visibleEvidence: '', whyItHappened: [], doNow: [], prevention: [], monitor: [], questionsToConfirm: [] };
    expect((await run(photo, body(), async () => gem(nonPlant))).body.result.notAPlantPhoto).toBe(true);
    expect((await run(photo, body(), async () => gem({ ...nonPlant, likelyCrop: 'cotton' }))).body.error).toBe('bad_response');
    expect((await run(photo, body(), async () => ({ ok: false, status: 503, json: async () => ({}) }))).body.error).toBe('overloaded');
    expect((await import('../../api/crop-photo.js')).TIMEOUT_MS).toBe(90000); expect((await import('../../api/parse.js')).TIMEOUT_MS).toBe(60000);
  });
  it('keeps the photo fallback-model retry but does not retry quota failures', async () => {
    const fallback = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce(gem(PHOTO_OK));
    expect((await run(photo, body(), fallback, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'primary', GEMINI_FALLBACK_MODEL: 'backup' })).code).toBe(200);
    expect(fallback).toHaveBeenCalledTimes(2); expect(JSON.parse(fallback.mock.calls[1][1].body).model).toBe('backup');
    const quota = vi.fn(async () => ({ ok: false, status: 429 })); expect((await run(photo, body(), quota)).body.error).toBe('rate_limit'); expect(quota).toHaveBeenCalledTimes(1);
  });
});
describe('safety filter / helpers', () => {
  it('detects dose-like text in mr/hi/en', () => { for (const s of ['20 ml per litre', '२ ग्रॅम प्रति लिटर', '10 kg/acre', '2% EC']) expect(looksLikeDose(s), s).toBe(true); });
  it('leaves normal advice alone', () => { for (const s of ['Check leaves in the evening', 'पानांची पाहणी करा', 'KVK शी बोला', 'after 3 days']) expect(cleanText(s, 'en')).toBe(s); });
  it('fitSize never upscales and keeps aspect', () => { expect(fitSize(4000, 3000, 1024)).toEqual({ w: 1024, h: 768 }); expect(fitSize(500, 400, 1024)).toEqual({ w: 500, h: 400 }); expect(fitSize(0, 5)).toEqual({ w: 0, h: 0 }); });
  it('spoken photo text is short, includes referral; not-a-plant message', () => { expect(spokenPhoto(PHOTO_OK, 'mr')).toContain('KVK'); expect(spokenPhoto({ notAPlantPhoto: true }, 'en')).toMatch(/not look like a crop/); expect(summarizePhoto(PHOTO_OK).length).toBeLessThan(701); });
  it('pairs farmer voice/text answers with the confirmation question and caps history at three', () => {
    const one = appendPhotoAnswer([], 'Days since sowing?', 'Twenty days'); expect(one).toEqual([{ q: 'Days since sowing?', a: 'Twenty days' }]);
    expect(appendPhotoAnswer([{ q: 'a', a: 'b' }, { q: 'c', a: 'd' }, { q: 'e', a: 'f' }], 'g', 'h')).toHaveLength(3);
  });
});
