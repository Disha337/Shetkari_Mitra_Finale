import { describe, it, expect, vi } from 'vitest';
import parse, { validateAdvisorAnswer } from '../../api/parse.js';
import entry from '../../api/entry.js';
import weatherAnswer from '../../api/weather-answer.js';
import plan, { validatePlan } from '../../api/plan.js';
import photo, { MAX_IMAGE_B64, verifiedPhotoAdvisory, validatePhotoSafety } from '../../api/crop-photo.js';
import { extractText, getModel, getFallbackModel, DEFAULT_MODEL, ENDPOINT, API_REVISION } from '../../api/_gemini.js';
import { cleanText, looksLikeDose } from '../lib/aiSafety.js';
import { fitSize } from '../lib/image.js';
import { appendPhotoAnswer, spokenPhoto, summarizePhoto } from '../lib/photoText.js';

const GOOD_PLAN_CROP = { name: 'Maize', whySuitable: 'A locally common option for this season when soil moisture is adequate.', waterNeed: 'medium', durationDaysMin: 90, durationDaysMax: 120, sowingWindow: 'Local sowing window; verify with the district advisory.', inputLevel: 'medium', costHeads: ['seed', 'labour'], costRangePerAcreMin: null, costRangePerAcreMax: null, pestsToWatch: ['fall armyworm'], checkFieldAdvice: 'Check soil moisture and scout leaves before planting.', risks: 'Rainfall and local market conditions may vary.' };
const GOOD_PLAN = { crops: [GOOD_PLAN_CROP], caveats: 'Durations and costs are approximate and depend on local conditions.', followUpQuestions: [] };

const KEY = 'TEST-KEY-do-not-leak-123456';
const res = () => { const r = { code: 0, body: null, status(n) { r.code = n; return r; }, json(o) { r.body = o; return r; } }; return r; };
const gem = (obj) => ({ ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] }] }) });
const run = async (h, body, f, env = { GEMINI_API_KEY: KEY }, extra = {}) => { const r = res(); await h({ method: 'POST', body }, r, { env, fetchImpl: f, ...extra }); return r; };
const PHOTO_OK = { notAPlantPhoto: false, likelyCrop: 'unknown', cropConfidence: 0.2, likelyProblem: 'पानांवर डाग', problemConfidence: 0.2, otherPossibilities: [{ name: 'पाण्याचा ताण', reason: 'पिवळेपणा दिसतो' }], visibleEvidence: 'पानांवर पिवळे डाग दिसतात', whyItHappened: ['पाण्याचा ताण असू शकतो'], doNow: ['शेताची पाहणी करा'], prevention: ['नियमित निरीक्षण करा'], monitor: ['पुढील दिवसांत डाग वाढतात का पाहा'], questionsToConfirm: ['पेरणीनंतर किती दिवस झाले?'], expertReferral: 'KVK शी बोला' };
const IMG = Buffer.from('fake-jpeg-bytes').toString('base64');

describe('Gemini request shape (mocked network only)', () => {
  it('uses the Interactions endpoint, headers and body fields exactly', async () => {
    const f = vi.fn(async () => gem({ answer: 'उत्तर' })); await run(parse, { text: 'कापूस?', language: 'mr' }, f);
    const [url, init] = f.mock.calls[0]; const b = JSON.parse(init.body);
    expect(url).toBe(ENDPOINT); expect(ENDPOINT).toBe('https://generativelanguage.googleapis.com/v1beta/interactions'); expect(init.method).toBe('POST');
    expect(init.headers['x-goog-api-key']).toBe(KEY); expect(init.headers['Api-Revision']).toBe('2026-05-20'); expect(API_REVISION).toBe('2026-05-20');
    expect(b.model).toBe('gemini-3.5-flash-lite'); expect(b.input).toBe('कापूस?'); expect(typeof b.system_instruction).toBe('string'); expect(b.store).toBe(false);
    expect(b.response_format).toMatchObject({ type: 'text', mime_type: 'application/json' }); expect(b.response_format.schema.type).toBe('object'); expect(b.generation_config).toEqual({ thinking_level: 'low' });
  });
  it('model comes from GEMINI_MODEL, default gemini-3.5-flash-lite, never hardcoded in the request', async () => {
    expect(DEFAULT_MODEL).toBe('gemini-3.5-flash-lite'); expect(getModel({})).toBe('gemini-3.5-flash-lite'); expect(getModel({ GEMINI_MODEL: '  ' })).toBe('gemini-3.5-flash-lite');
    const f = vi.fn(async () => gem({ answer: 'x' })); await run(parse, { text: 'q' }, f, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'gemini-3.1-flash-lite' }); expect(JSON.parse(f.mock.calls[0][1].body).model).toBe('gemini-3.1-flash-lite');
  });
  it('uses the configured fallback once for overloaded servers and avoids quota retries', async () => {
    expect(getFallbackModel({})).toBe('gemini-3.5-flash');
    const f = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce(gem({ answer: 'उत्तर' }));
    const r = await run(parse, { text: 'q' }, f, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'primary', GEMINI_FALLBACK_MODEL: 'backup' });
    expect(r.code).toBe(200); expect(f).toHaveBeenCalledTimes(2); expect(JSON.parse(f.mock.calls[1][1].body).model).toBe('backup');
    const quota = vi.fn(async () => ({ ok: false, status: 429 })); await run(parse, { text: 'q' }, quota); expect(quota).toHaveBeenCalledTimes(1);
  });
  it('reads text only from steps[] model_output / content[] text parts', () => {
    expect(extractText({ steps: [{ type: 'thought', content: [{ type: 'text', text: 'NO' }] }, { type: 'model_output', content: [{ type: 'image' }, { type: 'text', text: 'A' }, { type: 'text', text: 'B' }] }] })).toBe('AB'); expect(extractText({})).toBe('');
  });
});
describe('/api/parse', () => {
  it('success returns the answer with the required localized expert reminder and never the key', async () => { const r = await run(parse, { text: 'टोमॅटो', language: 'hi', context: {} }, async () => gem({ answer: 'पानों की जाँच करें।' })); expect(r.code).toBe(200); expect(r.body).toEqual({ ok: true, answer: 'पानों की जाँच करें। स्थानीय पुष्टि के लिए कृषि अधिकारी या KVK से सलाह लें।' }); expect(JSON.stringify(r.body)).not.toContain(KEY); });
  it('passes the supplied farm context and returns one validated follow-up question', async () => {
    const context = { today: '2026-12-10', season: 'rabi', crops: ['onion'], recentActivities: [{ activity: 'irrigation' }] };
    const f = vi.fn(async () => gem({ answer: '', followUpQuestion: 'How many days since sowing?' }));
    const r = await run(parse, { text: 'What should I do about onion leaves?', language: 'en', context }, f);
    expect(r.code).toBe(200); expect(r.body).toEqual({ ok: true, answer: '', followUpQuestion: 'How many days since sowing?' });
    const req = JSON.parse(f.mock.calls[0][1].body); expect(req.input).toContain(JSON.stringify(context)); expect(req.system_instruction).toContain('at most ONE short follow-up question');
  });
  it('requires the selected-language expert reminder, rejects extra JSON fields and unverified money amounts', async () => {
    const context = { today: '2026-12-10' };
    const good = await run(parse, { text: 'How should I scout?', language: 'en', context }, async () => gem({ answer: 'Inspect several plants and ask your local KVK.' }));
    expect(good.body.answer).toContain('For local confirmation, consult your agriculture officer or KVK.');
    expect((await run(parse, { text: 'q', context }, async () => gem({ answer: 'Check the field.', extra: true }))).body.error).toBe('bad_response');
    expect(validateAdvisorAnswer('The cost is ₹500.', [])).toBe(false);
  });
  it('sends only crop/problem-matched unverified advisory context and adds the localized no-dose reminder', async () => {
    const f = vi.fn(async () => gem({ answer: 'Inspect the maize whorl and ask KVK to confirm the cause.' }));
    const r = await run(parse, { text: 'Maize fall armyworm on leaves, what should I check?', language: 'en', context: { today: '2026-12-10' } }, f);
    expect(r.code).toBe(200); expect(r.body.advisoryNote).toContain('For a product and dose');
    const input = JSON.parse(JSON.parse(f.mock.calls[0][1].body).input);
    expect(input.advisories).toHaveLength(1); expect(input.advisories[0].crop).toBe('maize'); expect(input.advisories[0].verified).toBe(false); expect(input.advisories[0].actives).toEqual([]);
  });
  it('sends no advisory entries for an unmatched crop problem', async () => {
    const f = vi.fn(async () => gem({ answer: 'Check field symptoms and ask KVK to confirm.' }));
    await run(parse, { text: 'There is an unfamiliar disease on my crop.', language: 'en', context: {} }, f);
    expect(JSON.parse(JSON.parse(f.mock.calls[0][1].body).input).advisories).toEqual([]);
  });
  it('only permits an exact stored active dose when the matching entry is verified and requires its source citation', () => {
    const entry = { verified: true, source: { name: 'State Agricultural University', year: 2025 }, actives: [{ name: 'Testactive', dose: '2', doseUnit: 'g/L' }] };
    expect(validateAdvisorAnswer('Testactive 2 g/L. Source: State Agricultural University, 2025.', [entry])).toBe(true);
    expect(validateAdvisorAnswer('Testactive 3 g/L. Source: State Agricultural University, 2025.', [entry])).toBe(false);
    expect(validateAdvisorAnswer('Testactive 2 g/L. Source: State Agricultural University, 2025.', [{ ...entry, verified: false }])).toBe(false);
    expect(validateAdvisorAnswer('Use Roundup 2 ml/L.', [])).toBe(false);
    expect(validateAdvisorAnswer('Use 2 g/L.', [])).toBe(false);
    expect(validateAdvisorAnswer('Testactive 2 g/L. Source: State Agricultural University, 2025.', [{ ...entry, actives: [{ ...entry.actives[0], dose: '' }] }])).toBe(false);
  });
  it.each(['Spray 20 ml per litre.', 'Use Roundup.', 'Mix two products.', 'Guaranteed success.'])('rejects unsafe contextual advice: %s', async (answer) => {
    const r = await run(parse, { text: 'What should I do?', language: 'en', context: { today: '2026-12-10' } }, async () => gem({ answer }));
    expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response');
  });
  it('caps the optional farm context before calling Gemini', async () => {
    const f = vi.fn(); const r = await run(parse, { text: 'q', context: { notes: 'x'.repeat(9001) } }, f);
    expect(r.code).toBe(413); expect(f).not.toHaveBeenCalled();
  });
  it('language goes into the instruction', async () => { const f = vi.fn(async () => gem({ answer: 'x' })); await run(parse, { text: 'q', language: 'en' }, f); expect(JSON.parse(f.mock.calls[0][1].body).system_instruction).toContain('English'); });
  it('no API key: 503 no_key and no network call (app still works with rule-based fallback)', async () => { const f = vi.fn(); const r = await run(parse, { text: 'q' }, f, {}); expect(r.code).toBe(503); expect(r.body).toEqual({ ok: false, error: 'no_key' }); expect(f).not.toHaveBeenCalled(); });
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
  it('safety: dose-like AI text is replaced', async () => { const r = await run(parse, { text: 'q', language: 'en' }, async () => gem({ answer: 'Mix 20 ml per litre of water.' })); expect(r.body.answer).not.toMatch(/20 ml/); expect(r.body.answer).toMatch(/KVK/); });
});
describe('/api/entry (mocked Gemini extraction only)', () => {
  const good = { kind: 'expense', crop: 'onion', category: 'seeds', amount_inr: 1500, date_offset_days: 0, confidence: 1.2 };
  it('returns a validated extraction with clamped confidence for farmer confirmation', async () => {
    const r = await run(entry, { text: 'आज कांदा बियाणे पंधराशे रुपये', language: 'mr' }, async () => gem(good));
    expect(r.code).toBe(200); expect(r.body.result).toEqual({ ...good, confidence: 1 });
  });
  it.each(['not json', { kind: 'expense', crop: 3, category: 'seeds', amount_inr: 10, date_offset_days: 0, confidence: 0.8 }, { kind: 'expense', crop: 'onion', category: 'seeds', amount_inr: -1, date_offset_days: 0, confidence: 0.8 }])('rejects malformed provider output %j', async (value) => {
    expect((await run(entry, { text: 'q' }, async () => gem(value))).code).toBe(502);
  });
  it('keeps unclear or missing fields null and does not invent them', async () => {
    const unclear = { kind: 'unclear', crop: null, category: null, amount_inr: null, date_offset_days: null, confidence: 0.1 };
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
describe('/api/plan (mocked Gemini only)', () => {
  it('sends structured farm context, water/goal constraints and validates a crop plan', async () => {
    const context = { today: '2026-07-15', season: 'kharif (approximate Maharashtra season)', location: 'Pune' };
    const f = vi.fn(async () => gem(GOOD_PLAN));
    const r = await run(plan, { text: 'Which crop should I grow with less water for profit?', language: 'en', context, waterSituation: 'low', goal: 'profit_interested' }, f);
    expect(r.code).toBe(200); expect(r.body.crops[0]).toMatchObject({ name: 'Maize', costRangePerAcreMin: null, costRangePerAcreMax: null });
    const req = JSON.parse(f.mock.calls[0][1].body); expect(req.input).toContain(JSON.stringify(context)); expect(req.input).toContain('profit_interested');
    expect(req.system_instruction).toContain('Never give profit, yield, market price'); expect(req.response_format.schema.properties.crops.items.properties.waterNeed.enum).toEqual(['low', 'medium', 'high']);
  });
  it('returns short plan follow-ups without crop recommendations until the farmer answers', async () => {
    const value = { crops: [], caveats: 'Please share local details.', followUpQuestions: ['Which district is your farm in?'] };
    const r = await run(plan, { text: 'Which crop should I grow?', language: 'en' }, async () => gem(value));
    expect(r.code).toBe(200); expect(r.body).toMatchObject(value);
  });
  it.each([
    ['dose', { whySuitable: 'Use 20 ml per litre.' }], ['brand', { risks: 'Try Roundup.' }], ['mix', { checkFieldAdvice: 'Mix two products.' }],
    ['guarantee', { risks: 'Guaranteed profit.' }], ['price in prose', { risks: 'Costs ₹7000 per acre.' }], ['bare unlabelled price', { risks: 'Costs could be 7000 per acre.' }],
    ['profit figure', { risks: 'Profit may reach 12000.' }], ['market price figure', { risks: 'Market price is ₹2500.' }], ['yield figure', { risks: 'Yield may reach 4 tons.' }],
  ])('rejects unverified %s content', async (_name, patch) => {
    const value = { ...GOOD_PLAN, crops: [{ ...GOOD_PLAN_CROP, ...patch }] };
    const r = await run(plan, { text: 'Which crop?', language: 'en' }, async () => gem(value)); expect(r.code).toBe(502); expect(r.body.error).toBe('unsafe_response');
  });
  it('rejects unknown crops and all unverified cost estimates; allows unknown cost as two nulls', async () => {
    expect((await run(plan, { text: 'Which crop?' }, async () => gem({ ...GOOD_PLAN, crops: [{ ...GOOD_PLAN_CROP, name: 'Imaginary crop' }] }))).code).toBe(502);
    expect((await run(plan, { text: 'Which crop?' }, async () => gem({ ...GOOD_PLAN, crops: [{ ...GOOD_PLAN_CROP, costRangePerAcreMin: 8000, costRangePerAcreMax: null }] }))).code).toBe(502);
    const noEstimate = { ...GOOD_PLAN, crops: [{ ...GOOD_PLAN_CROP, costRangePerAcreMin: null, costRangePerAcreMax: null }] };
    expect((await run(plan, { text: 'Which crop?' }, async () => gem(noEstimate))).code).toBe(200);
    const fabricatedCost = { ...GOOD_PLAN, crops: [{ ...GOOD_PLAN_CROP, costRangePerAcreMin: 8000, costRangePerAcreMax: 12000 }] };
    expect((await run(plan, { text: 'Which crop?' }, async () => gem(fabricatedCost))).code).toBe(502);
    expect(validatePlan({ ...GOOD_PLAN, caveats: 'Profit depends on market price and cannot be predicted.' }, 'en')).not.toBeNull();
  });
  it('enforces the 30-second cap, size limit, empty input and safe provider failure', async () => {
    expect((await import('../../api/plan.js')).TIMEOUT_MS).toBe(30000);
    const f = vi.fn(); expect((await run(plan, { text: 'q', context: { notes: 'x'.repeat(9001) } }, f)).code).toBe(413); expect(f).not.toHaveBeenCalled();
    expect((await run(plan, { text: ' ' }, f)).code).toBe(400);
    const timed = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'AbortError' }))));
    expect((await run(plan, { text: 'q' }, timed, { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'same', GEMINI_FALLBACK_MODEL: 'same' }, { timeoutMs: 1 })).code).toBe(504);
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
    const request = JSON.parse(f.mock.calls[0][1].body); const prompt = `${request.system_instruction} ${request.input[0].text}`; expect(prompt).toMatch(/doses, quantities, dilution ratios, mixes/); expect(prompt).toMatch(/Never add products, brands, mixes, numeric doses/); expect(prompt).toMatch(/qualified expert confirmation/);
  });
  it('preserves bounded confidence, alternatives and confirmation questions', async () => {
    const uncertain = { ...PHOTO_OK, likelyCrop: 'cotton', cropConfidence: 0.95, problemConfidence: 0.35, otherPossibilities: [{ name: 'A', reason: 'B' }, { name: 'C', reason: 'D' }] };
    const r = await run(photo, body(), async () => gem(uncertain)); expect(r.body.result.cropConfidence).toBe(0.95); expect(r.body.result.problemConfidence).toBe(0.35); expect(r.body.result.otherPossibilities).toHaveLength(2);
    expect((await run(photo, body(), async () => gem({ ...uncertain, questionsToConfirm: ['a', 'b', 'c', 'd'] }))).body.error).toBe('bad_response');
    expect((await run(photo, body(), async () => gem({ ...uncertain, cropConfidence: 1.1 }))).body.error).toBe('bad_response');
  });
  it('only returns exact active doses with source from a matching verified advisory', async () => {
    const entry = { crop: 'onion', problem: 'onion thrips', verified: true, actives: [{ name: 'Generic active', dose: 'STORED-DOSE', doseUnit: 'STORED-UNIT' }], preHarvestInterval: 'STORED-PHI', safetyNotes: ['STORED-SAFETY'], source: { name: 'Official source', year: 2026 } };
    const r = await run(photo, body({ language: 'en' }), async () => gem({ ...PHOTO_OK, likelyCrop: 'onion', cropConfidence: 0.9, likelyProblem: 'onion thrips', problemConfidence: 0.91 }), { GEMINI_API_KEY: KEY }, { advisories: [entry] });
    expect(r.body.result.verifiedAdvisory).toEqual({ actives: entry.actives, preHarvestInterval: entry.preHarvestInterval, safetyNotes: entry.safetyNotes, source: entry.source });
    expect(verifiedPhotoAdvisory('onion', 'onion thrips', [{ ...entry, verified: false }])).toBeUndefined();
    expect(verifiedPhotoAdvisory('maize', 'fall armyworm', [entry])).toBeUndefined();
    expect(verifiedPhotoAdvisory('onion', 'onion thrips', [{ ...entry, actives: [] }])).toBeUndefined();
    for (const badEntry of [{ ...entry, verified: false }, { ...entry, actives: [] }]) {
      const withheld = await run(photo, body({ language: 'en' }), async () => gem({ ...PHOTO_OK, likelyCrop: 'onion', cropConfidence: 0.9, likelyProblem: 'onion thrips', problemConfidence: 0.91 }), { GEMINI_API_KEY: KEY }, { advisories: [badEntry] });
      expect(withheld.body.result.verifiedAdvisory).toBeNull(); expect(JSON.stringify(withheld.body)).not.toContain('STORED-DOSE');
    }
    const low = await run(photo, body(), async () => gem({ ...PHOTO_OK, likelyCrop: 'onion', cropConfidence: 0.9, likelyProblem: 'onion thrips', problemConfidence: 0.4 }), { GEMINI_API_KEY: KEY }, { advisories: [entry] });
    expect(low.body.result.verifiedAdvisory).toBeNull();
  });
  it('gives Gemini only verified advisory entries explicitly matching the farmer note', async () => {
    const match = { crop: 'onion', problem: 'onion thrips', verified: true, actives: [{ name: 'Generic active', dose: 'stored-dose', doseUnit: 'unit' }], preHarvestInterval: 'stored interval', safetyNotes: ['stored note'], source: { name: 'source', year: 2026 } };
    const other = { ...match, crop: 'maize', problem: 'fall armyworm', actives: [{ name: 'Other active', dose: 'other-dose', doseUnit: 'unit' }] };
    const unverified = { ...match, verified: false, actives: [{ name: 'Unverified active', dose: 'bad-dose', doseUnit: 'unit' }] };
    const f = vi.fn(async () => gem(PHOTO_OK)); await run(photo, body({ note: 'Onion thrips are visible.' }), f, { GEMINI_API_KEY: KEY }, { advisories: [match, other, unverified] });
    const prompt = JSON.parse(f.mock.calls[0][1].body).input[0].text;
    expect(prompt).toContain('Generic active'); expect(prompt).not.toContain('Other active'); expect(prompt).not.toContain('Unverified active'); expect(prompt).toContain('leave numeric dose details to the server-rendered stored entry');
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
  it('allows a stored generic active only for a confident matching verified entry and rejects blocklisted names', () => {
    const entry = { crop: 'onion', problem: 'onion thrips', verified: true, actives: [{ name: 'imidacloprid', dose: 'stored', doseUnit: 'unit' }], preHarvestInterval: 'stored', safetyNotes: ['stored'], source: { name: 'source', year: 2026 } };
    const clear = { ...PHOTO_OK, likelyCrop: 'onion', cropConfidence: 0.9, likelyProblem: 'onion thrips', problemConfidence: 0.9, visibleEvidence: 'imidacloprid residue visible' };
    expect(validatePhotoSafety(clear, { advisories: [entry] })).toBe(true);
    expect(validatePhotoSafety({ ...clear, problemConfidence: 0.3 }, { advisories: [entry] })).toBe(false);
    expect(validatePhotoSafety(clear, { advisories: [entry], blockedNames: ['imidacloprid'] })).toBe(false);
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
