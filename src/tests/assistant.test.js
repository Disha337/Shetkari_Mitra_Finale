import { describe, it, expect, vi } from 'vitest';
import { createAssistant } from '../lib/assistant.js';
import { createAI } from '../lib/ai.js';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { t } from '../i18n/index.js';
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => delete m[k] }; };
const mk = (ai, lang = 'mr') => { const store = createStore(mem()); const flow = createFlow({ store, today: () => '2026-12-07' }); const handle = vi.spyOn(flow, 'handle'); return { store, flow, handle, a: createAssistant({ flow, ai, getLang: () => lang }) }; };
const okAI = (answer = 'उत्तर') => ({ ask: vi.fn(async () => ({ ok: true, answer })) });
describe('input without Web Speech (typed or externally dictated, e.g. Wispr Flow)', () => {
  it('Web Speech is not present in this test environment', () => { expect(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition).toBeUndefined(); });
  it('typed text is answered by the rule engine, no AI call needed', async () => {
    const ai = okAI(); const { a } = mk(ai); const r = await a.submit('हवामान सांगा');
    expect(r.source).toBe('rule'); expect(r.action).toBe('weather'); expect(ai.ask).not.toHaveBeenCalled();
  });
  it('dictated text with stray spaces/newlines is trimmed and handled like typed', async () => {
    const { a } = mk(okAI()); const r = await a.submit('  \n कापसाला फवारणी केली \n '); expect(r.card.pending.crop).toBe('cotton'); expect(r.awaiting).toBe('yesno');
  });
  it('empty or whitespace input is ignored', async () => { const { a, handle } = mk(okAI()); expect((await a.submit('   ')).ignored).toBe('empty'); expect((await a.submit('')).ignored).toBe('empty'); expect(handle).not.toHaveBeenCalled(); });
});
describe('no auto-submit and no double submit', () => {
  it('creating the assistant or editing text never calls the flow; only submit() does', () => { const { handle } = mk(okAI()); expect(handle).not.toHaveBeenCalled(); });
  it('two rapid submits process once', async () => {
    let release; const ai = { ask: vi.fn(() => new Promise((res) => { release = () => res({ ok: true, answer: 'x' }); })) };
    const { a, handle } = mk(ai); const p1 = a.submit('xyzzy plugh'); const p2 = a.submit('xyzzy plugh');
    expect((await p2).ignored).toBe('busy'); release(); const r1 = await p1;
    expect(r1.source).toBe('ai'); expect(handle).not.toHaveBeenCalled(); expect(ai.ask).toHaveBeenCalledTimes(1); expect(a.busy).toBe(false);
  });
  it('can submit again after the first finishes', async () => { const { a, handle } = mk(okAI()); await a.submit('हवामान सांगा'); await a.submit('हवामान सांगा'); expect(handle).toHaveBeenCalledTimes(2); });
});
describe('Gemini answers and failures', () => {
  it.each([
    'आज खतासाठी 25,000 रुपये खर्च झाले',
    'कांदा विकून 25,000 रुपये मिळाले',
    'आज खाद के लिए 25,000 रुपये खर्च हुए',
    'प्याज बेचकर 25,000 रुपये मिले',
    'I spent 25,000 rupees on fertilizer today',
    'I received 25,000 rupees from selling onion',
  ])('hands new financial statement to the editable Finance workflow without saving: %s', async (statement) => {
    const ai = { ask: vi.fn(), plan: vi.fn() }; const { a, store, handle } = mk(ai);
    const result = await a.submit(statement);
    expect(result).toMatchObject({ source: 'finance-entry', transcript: statement, awaiting: 'yesno', card: { pending: { confirmed: false } } });
    expect(store.list()).toHaveLength(0); expect(handle).not.toHaveBeenCalled(); expect(ai.ask).not.toHaveBeenCalled(); expect(ai.plan).not.toHaveBeenCalled();
  });
  it('routes detected crop planning to the plan method and returns structured cards', async () => {
    const ai = { plan: vi.fn(async () => ({ ok: true, crops: [{ cropId: 'maize', name: 'Maize' }], caveats: '', followUpQuestions: [] })) };
    const { a, handle } = mk(ai, 'en');
    const context = { today: '2026-12-10', season: 'rabi', location: 'Pune', recordedFinanceByCrop: { maize: { income: 5 } }, recentConversation: [{ text: 'private detail' }] };
    const r = await a.submit('Which crop should I grow now with less water?', { context });
    expect(ai.plan).toHaveBeenCalledWith('Which crop should I grow now with less water?', { today: '2026-12-10', season: 'rabi', location: 'Pune' }, 'en', { waterSituation: 'low', goal: null });
    expect(r.source).toBe('plan'); expect(r.reply.recordedFinanceByCrop.maize.income).toBe(5); expect(handle).not.toHaveBeenCalled();
  });
  it('asks one follow-up at a time and shows collected answers for confirmation before the final advice', async () => {
    const ai = { ask: vi.fn().mockResolvedValueOnce({ ok: true, answer: '', followUpQuestion: 'How much of the field is affected?' }).mockResolvedValueOnce({ ok: true, answer: 'Scout the field and consult KVK.' }) };
    const { a } = mk(ai, 'en'); const context = { today: '2026-12-10', crops: ['maize'] };
    expect(await a.submit('What should I do about maize caterpillars?', { context })).toMatchObject({ source: 'ai-followup', awaiting: 'slot' });
    const review = await a.submit('About one corner', { context });
    expect(review).toMatchObject({ source: 'advisor-confirm', awaiting: 'yesno' }); expect(review.reply.details).toContain('About one corner');
    expect(ai.ask.mock.calls[1][2].followUpAnswers).toEqual([{ question: 'How much of the field is affected?', answer: 'About one corner' }]);
    expect((await a.submit('yes')).reply).toBe('Scout the field and consult KVK.');
  });
  it('does not allow more than three follow-up questions for one topic', async () => {
    const ai = { ask: vi.fn().mockResolvedValueOnce({ ok: true, answer: '', followUpQuestion: 'Question one?' }).mockResolvedValueOnce({ ok: true, answer: '', followUpQuestion: 'Question two?' }).mockResolvedValueOnce({ ok: true, answer: '', followUpQuestion: 'Question three?' }).mockResolvedValueOnce({ ok: true, answer: '', followUpQuestion: 'Question four?' }) };
    const { a } = mk(ai, 'en');
    expect((await a.submit('How should I manage maize caterpillars?')).awaiting).toBe('slot');
    expect((await a.submit('answer one')).awaiting).toBe('slot'); expect((await a.submit('answer two')).awaiting).toBe('slot');
    expect(await a.submit('answer three')).toMatchObject({ source: 'ai-failed', error: 'followup_limit' });
    expect(ai.ask).toHaveBeenCalledTimes(4);
  });
  it('sends a normal farming question to Gemini first, preserving the selected language', async () => {
    const ai = okAI('उत्तर'); const { a, handle } = mk(ai, 'mr'); const r = await a.submit('माझ्या उसाच्या पिकाची वाढ चांगली होण्यासाठी काय काळजी घ्यावी?');
    expect(ai.ask).toHaveBeenCalledWith('माझ्या उसाच्या पिकाची वाढ चांगली होण्यासाठी काय काळजी घ्यावी?', 'mr'); expect(r.source).toBe('ai'); expect(handle).not.toHaveBeenCalled();
  });
  it.each([
    ['कांद्यावर अळी पडली काय करू', 'mr'], ['kandyavar favarni aadhi kay kalji ghya', 'mr'],
    ['क्या यह कीटनाशक प्याज पर पंजीकृत है', 'hi'], ['What should I do about pests on my onion crop', 'en'],
  ])('routes crop protection transcript to Gemini without punctuation: %s', async (question, lang) => {
    const ai = okAI('Inspect the field, use non-chemical IPM checks, read the label, and ask KVK before spraying.');
    const { a, handle } = mk(ai, lang); const result = await a.submit(question);
    expect(ai.ask).toHaveBeenCalledWith(question, lang); expect(result.source).toBe('ai'); expect(handle).not.toHaveBeenCalled();
  });
  it.each([
    ['What is the best way to improve cotton growth?', 'en'],
    ['कपास की बढ़त अच्छी करने का सबसे अच्छा तरीका क्या है?', 'hi'],
    ['कापसाची वाढ चांगली होण्यासाठी काय करावे?', 'mr'],
  ])('routes general question-mark question to Gemini (%s)', async (question, lang) => {
    const ai = okAI('उत्तर'); const { a, handle } = mk(ai, lang); const r = await a.submit(question);
    expect(ai.ask).toHaveBeenCalledWith(question, lang); expect(r.source).toBe('ai'); expect(handle).not.toHaveBeenCalled();
  });
  it.each([
    ['कांद्याचे पीक आता करू का?', 'mr', 'plan'],
    ['kandyache peek atta karu ka?', 'mr', 'plan'],
    ['कांद्यावर थ्रिप्स आले आहेत काय करू?', 'mr', 'ai'],
    ['पांढरी माशी कापसावर आली आहे काय करू.', 'mr', 'ai'],
    ['What is the best way to improve cotton growth?', 'en', 'ai'],
    ['What is the best way to improve cotton growth', 'en', 'ai'],
    ['What pesticide should I use on onion?', 'en', 'ai'],
    ['आज खतासाठी 25,000 रुपये खर्च झाले.', 'mr', 'finance-entry'],
    ['कांदा विकून 25,000 रुपये मिळाले.', 'mr', 'finance-entry'],
  ])('routes required voice transcript without punctuation dependence: %s', async (question, lang, source) => {
    const ai = { ask: vi.fn(async () => ({ ok: true, answer: 'Inspect the field and ask KVK.' })), plan: vi.fn(async () => ({ ok: true, crops: [], followUpQuestions: [], caveats: '' })) };
    const { a, store, handle } = mk(ai, lang); const result = await a.submit(question);
    expect(result.source).toBe(source); expect(store.list()).toHaveLength(0);
    if (source === 'finance-entry') { expect(result.transcript).toBe(question); expect(ai.ask).not.toHaveBeenCalled(); }
    else if (source === 'plan') expect(ai.plan).toHaveBeenCalled();
    else expect(ai.ask).toHaveBeenCalled();
    expect(handle).not.toHaveBeenCalled();
  });
  it('keeps last-onion-irrigation recall local instead of sending diary history to Gemini', async () => {
    const ai = okAI(); const { a, handle } = mk(ai);
    const result = await a.submit('मी कांद्याला शेवटचे पाणी कधी दिले?');
    expect(result.source).toBe('rule'); expect(handle).toHaveBeenCalled(); expect(ai.ask).not.toHaveBeenCalled();
  });
  it('sends minimal crop context and no histories or finances for general questions', async () => {
    const ai = okAI(); const { a } = mk(ai, 'en');
    const context = { today: '2026-12-10', season: 'rabi', location: 'Pune', weather: { location: 'Pune', savedMinutesAgo: 20, temperatureC: 25, rainChancePercent: 30, windKmh: 8 }, crops: ['cotton', 'onion'], recentActivities: [{ crop: 'cotton', activity: 'irrigation', date: '2026-12-09', note: 'private' }, { crop: 'onion', activity: 'spray', date: '2026-12-08' }], recordedFinanceByCrop: { cotton: { income: 90000 } }, recentConversation: [{ text: 'private dialogue' }] };
    await a.submit('What is the best way to improve cotton growth?', { context });
    const cropContext = ai.ask.mock.calls[0][2]; expect(cropContext).toMatchObject({ crop: 'cotton', location: 'Pune', weather: { location: 'Pune', temperatureC: 25, rainChancePercent: 30 } });
    expect(cropContext.recentActivities).toHaveLength(1); expect(JSON.stringify(cropContext)).not.toMatch(/90000|private|onion/);
    ai.ask.mockClear(); await a.submit('How can I improve soil health?', { context });
    expect(ai.ask.mock.calls[0]).toEqual(['How can I improve soil health?', 'en']);
  });
  it('sends only recent conversation turns that name the same crop', async () => {
    const ai = okAI(); const { a } = mk(ai, 'en');
    const context = { recentActivities: [], recentConversation: [{ role: 'farmer', text: 'I grow cotton and leaves are curling.' }, { role: 'assistant', text: 'For cotton, check the newest leaves.' }, { role: 'farmer', text: 'My bank balance is private.' }] };
    await a.submit('How can I improve cotton growth?', { context });
    expect(ai.ask.mock.calls[0][2].recentConversation).toEqual(context.recentConversation.slice(0, 2));
  });
  it('sends only the weather forecast to the weather answer route, never diary or finance context', async () => {
    const ai = { askWeather: vi.fn(async () => ({ ok: true, answer: 'Conditions look less suitable. Follow the label and consult KVK.' })) };
    const flow = createFlow({ store: createStore(mem()), today: () => '2026-12-07' });
    const forecast = { source: 'Open-Meteo', location: 'Pune', date: '2026-12-08', two_hour_steps: [{ time: '2026-12-08T08:00', wind_kmh: 5 }] };
    const a = createAssistant({ flow, ai, getLang: () => 'en', getWeatherForecast: async () => ({ ok: true, forecast }) });
    const context = { recordedFinanceByCrop: { onion: { income: 88888 } }, recentActivities: [{ crop: 'onion', activity: 'spraying' }], recentConversation: [{ text: 'private chat' }] };
    await a.submit('Can I spray onion tomorrow?', { context });
    expect(ai.askWeather).toHaveBeenCalledWith('Can I spray onion tomorrow?', forecast, 'en');
  });
  it('unknown question goes to AI in the selected language and is labelled source=ai', async () => {
    const ai = okAI('Answer'); const { a } = mk(ai, 'en'); const r = await a.submit('qwerty asdf'); expect(ai.ask).toHaveBeenCalledWith('qwerty asdf', 'en'); expect(r).toMatchObject({ source: 'ai', reply: 'Answer' });
  });
  it('failure (timeout/overload) gives source ai-failed so the UI shows the Marathi failure message; typing still works', async () => {
    const ai = { ask: async () => ({ ok: false, error: 'timeout' }) }; const { a } = mk(ai); const r = await a.submit('qwerty asdf');
    expect(r.source).toBe('ai-failed'); expect(t('mr', 'ai.failed')).toContain('AI कडून उत्तर मिळाले नाही'); expect((await a.submit('हवामान सांगा')).source).toBe('rule');
  });
  it('no key / no server: falls back to the rule answer with aiOff', async () => {
    for (const error of ['no_key', 'http404']) { const { a } = mk({ ask: async () => ({ ok: false, error }) }); const r = await a.submit('qwerty asdf'); expect(r).toMatchObject({ source: 'rule-fallback', aiOff: true, unknown: 'unclear' }); }
  });
  it('crop-problem AI failure stays visible and retryable instead of showing a local answer', async () => {
    const { a } = mk({ ask: async () => ({ ok: false, error: 'overloaded' }) });
    expect(await a.submit('माझ्या कांद्याला अळी झाली आहे काय करू')).toMatchObject({ source: 'ai-failed', error: 'overloaded' });
  });
  it('diary questions are never sent to the AI', async () => {
    const ai = okAI(); const { a } = mk(ai); await a.submit('मी मक्याला पाणी कधी दिले?'); expect(ai.ask).not.toHaveBeenCalled();
  });
});
describe('AI client', () => {
  const resp = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  it('posts to /api/parse and returns the answer', async () => {
    const f = vi.fn(async () => resp(200, { ok: true, answer: 'छान' })); const r = await createAI({ fetchImpl: f, online: () => true }).ask('प्रश्न', 'mr');
    expect(r).toEqual({ ok: true, answer: 'छान' }); expect(f.mock.calls[0][0]).toBe('/api/parse'); expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ text: 'प्रश्न', language: 'mr' });
  });
  it('rejects successful-but-empty or invalid JSON responses instead of showing a blank answer', async () => {
    const empty = vi.fn(async () => resp(200, { ok: true, answer: '' }));
    expect(await createAI({ fetchImpl: empty, online: () => true }).ask('प्रश्न', 'mr')).toEqual({ ok: false, error: 'empty' });
    const invalid = vi.fn(async () => ({ ok: true, status: 200, json: async () => { throw new Error('invalid json'); } }));
    expect(await createAI({ fetchImpl: invalid, online: () => true }).ask('प्रश्न', 'mr')).toEqual({ ok: false, error: 'invalid_response' });
  });
it('does not honor a legacy verifiedActives response bypass', async () => {
const f = async () => resp(200, { ok: true, answer: 'Fipronil 2 g/L. Source: University 2025.', verifiedActives: true });
const result = await createAI({ fetchImpl: f, online: () => true }).ask('x', 'en');
expect(result.answer).not.toMatch(/Fipronil|2 g\/L/);
});
  it('includes optional in-memory farm context in the existing parse endpoint request', async () => {
    const context = { today: '2026-12-10', crops: ['onion'] }; const f = vi.fn(async () => resp(200, { ok: true, answer: 'उत्तर' }));
    await createAI({ fetchImpl: f, online: () => true }).ask('प्रश्न', 'mr', context);
    expect(f.mock.calls[0][0]).toBe('/api/parse'); expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ text: 'प्रश्न', language: 'mr', context });
  });
  it('posts crop planning to /api/plan and returns structured choices', async () => {
    const data = { ok: true, crops: [{ name: 'Maize' }], caveats: 'Approximate.', followUpQuestions: [] };
    const f = vi.fn(async () => resp(200, data)); const context = { today: '2026-07-15' };
    const result = await createAI({ fetchImpl: f, online: () => true }).plan('Which crop now?', context, 'en', { waterSituation: 'low', goal: 'low_cost' });
    expect(f.mock.calls[0][0]).toBe('/api/plan'); expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ text: 'Which crop now?', context, language: 'en', waterSituation: 'low', goal: 'low_cost' });
    expect(result).toEqual(data);
  });
  it('client filter also blocks dose-like text', async () => { const f = async () => resp(200, { ok: true, answer: 'मिसळा 5 ml प्रति लिटर' }); const r = await createAI({ fetchImpl: f, online: () => true }).ask('x', 'mr'); expect(r.answer).not.toContain('5 ml'); });
  it('offline, network error, http error and server 404', async () => {
    expect((await createAI({ fetchImpl: vi.fn(), online: () => false }).ask('x', 'mr')).error).toBe('offline');
    expect((await createAI({ fetchImpl: async () => { throw new Error('x'); }, online: () => true }).ask('x', 'mr')).error).toBe('network');
    expect((await createAI({ fetchImpl: async () => resp(502, { ok: false, error: 'overloaded' }), online: () => true }).ask('x', 'mr')).error).toBe('overloaded');
    expect((await createAI({ fetchImpl: async () => ({ ok: false, status: 404, json: async () => { throw new Error('html'); } }), online: () => true }).ask('x', 'mr')).error).toBe('http404');
  });
  it('client aborts after the timeout', async () => {
    vi.useFakeTimers(); const f = (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' }))));
    const p = createAI({ fetchImpl: f, online: () => true }).ask('x', 'mr'); await vi.advanceTimersByTimeAsync(60001); expect((await p).error).toBe('timeout'); vi.useRealTimers();
  });
});
