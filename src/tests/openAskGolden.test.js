import { describe, it, expect, vi } from 'vitest';
import { createAssistant } from '../lib/assistant.js';
import { createFlow } from '../lib/flow.js';
import { createStore } from '../lib/storage.js';
import { createLedger } from '../lib/ledger.js';

const mem = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) }; };
function fixture(lang = 'mr', { diary = true, finance = true } = {}) {
  const store = createStore(mem()); const ledger = createLedger(mem());
  if (diary) {
    store.add({ crop: 'onion', activity: 'irrigation', date: '2026-12-08' });
    store.add({ crop: 'sugarcane', activity: 'irrigation', date: '2026-12-06' });
    store.add({ crop: 'cotton', activity: 'fertilizer', date: '2026-12-07' });
  }
  if (finance) {
    ledger.add({ type: 'expense', crop: 'onion', category: 'fertilizer', amount: 1200, date: '2026-12-05' });
    ledger.add({ type: 'expense', crop: 'onion', category: 'labour', amount: 800, date: '2026-12-08' });
    ledger.add({ type: 'income', crop: 'onion', category: 'crop_sale', amount: 5000, date: '2026-12-09' });
    ledger.add({ type: 'expense', crop: 'sugarcane', category: 'fertilizer', amount: 3500, date: '2026-12-06' });
    ledger.add({ type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 10000, date: '2026-12-09' });
    ledger.add({ type: 'expense', crop: 'cotton', category: 'seeds', amount: 900, date: '2026-12-07' });
    ledger.add({ type: 'expense', crop: 'onion', category: 'fertilizer', amount: 90000, date: '2026-12-09', confirmed: false });
  }
  const flow = createFlow({ store, ledger, today: () => '2026-12-11', getLang: () => lang });
  const ai = { ask: vi.fn(async () => ({ ok: true, answer: 'AI must not answer saved-record questions.' })), plan: vi.fn(async () => ({ ok: true, crops: [] })) };
  return { store, ledger, flow, ai, assistant: createAssistant({ flow, ai, getLang: () => lang }) };
}

describe('Open Ask golden routing — saved diary history', () => {
  it.each([
    ['कांद्याला पाणी कधी दिले?', 'mr', '2026-12-08'],
    ['मी उसाला शेवटचे पाणी कधी दिले?', 'mr', '2026-12-06'],
    ['मी कापसाला खत कधी दिले?', 'mr', '2026-12-07'],
    ['When did I last irrigate my onion?', 'en', '2026-12-08'],
    ['प्याज में पानी कब दिया?', 'hi', '2026-12-08'],
  ])('answers %s from the exact saved diary record, without Gemini', async (question, lang, date) => {
    const { assistant, ai } = fixture(lang); const result = await assistant.submit(question);
    expect(result.source).toBe('rule'); expect(result.reply).toContain(date); expect(ai.ask).not.toHaveBeenCalled();
  });
  it('uses the existing no-match diary message rather than inventing history or asking Gemini', async () => {
    const { assistant, ai } = fixture('mr', { diary: false }); const result = await assistant.submit('कांद्याला पाणी कधी दिले?');
    expect(result.source).toBe('rule'); expect(result.reply).toContain('नोंद नाही'); expect(ai.ask).not.toHaveBeenCalled();
  });
});

describe('Open Ask golden routing — saved financial history', () => {
  it.each([
    ['कांद्याला किती खर्च झाला?', 'mr', '₹2,000', '₹3,000'],
    ['उसावर एकूण किती खर्च झाला?', 'mr', '₹3,500', '₹6,500'],
    ['या महिन्यात किती खर्च झाला?', 'mr', '₹6,400', '₹8,600'],
    ['एकूण उत्पन्न किती?', 'mr', '₹15,000', '₹8,600'],
    ['How much did I spend on onion?', 'en', '₹2,000', '₹3,000'],
    ['प्याज पर कितना खर्च हुआ?', 'hi', '₹2,000', '₹3,000'],
  ])('computes %s from confirmed saved ledger rows only, without Gemini', async (question, lang, expectedAmount, expectedDifference) => {
    const { assistant, ai } = fixture(lang); const result = await assistant.submit(question);
    expect(result.source).toBe('rule'); expect(result.reply).toContain(expectedAmount); expect(result.reply).toContain(expectedDifference); expect(ai.ask).not.toHaveBeenCalled();
  });
  it('uses the existing no-records financial message and does not ask Gemini', async () => {
    const { assistant, ai } = fixture('en', { finance: false }); const result = await assistant.submit('How much did I spend on onion?');
    expect(result.source).toBe('rule'); expect(result.reply).toContain('No confirmed saved financial entries'); expect(ai.ask).not.toHaveBeenCalled();
  });
});

describe('Open Ask golden routing — saved-entry confirmation', () => {
  it.each(['आज उसाला पाणी दिले', 'आज कांद्याच्या खतासाठी चार हजार रुपये खर्च'])('keeps %s in an editable confirmation, without saving or Gemini', async (statement) => {
    const { assistant, store, ledger, ai } = fixture(); const result = await assistant.submit(statement);
    expect(result.awaiting).toBe('yesno'); expect(result.card?.pending).toBeTruthy();
    expect(store.list()).toHaveLength(3); expect(ledger.list()).toHaveLength(6); expect(ai.ask).not.toHaveBeenCalled();
  });
});

describe('Open Ask golden routing — advice versus diary history', () => {
  it.each([
    ['कांद्यावर अळी आली आहे', 'mr'],
    ['कांद्याला पाणी कधी द्यावे?', 'mr'],
    ['कांद्याला किती पाणी द्यावे?', 'mr'],
  ])('routes farming advice %s to Gemini, not saved-record recall', async (question, lang) => {
    const { assistant, ai } = fixture(lang); const result = await assistant.submit(question);
    expect(result.source).toBe('ai'); expect(ai.ask).toHaveBeenCalled();
  });
  it('routes past irrigation recall to saved diary history, unlike advice questions', async () => {
    const { assistant, ai } = fixture('mr'); const result = await assistant.submit('कांद्याला पाणी कधी दिले?');
    expect(result.source).toBe('rule'); expect(result.reply).toContain('2026-12-08'); expect(ai.ask).not.toHaveBeenCalled();
  });
});
