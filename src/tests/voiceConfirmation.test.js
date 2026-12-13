import { describe, it, expect } from 'vitest';
import { classifyConfirmation, createSaveOnce, loadVoiceConfirmation, saveVoiceConfirmation, amountForSpeech, waitUntilSpeechEnds, applyDiaryVoiceCorrection, applyFinanceVoiceCorrection, VOICE_CONFIRM_MAX_ATTEMPTS } from '../lib/voiceConfirmation.js';
import { createLedger } from '../lib/ledger.js';
import { cropBreakdown } from '../lib/ledgerSummary.js';
import { totals } from '../lib/ledger.js';

const memory = () => { const rows = new Map(); return { getItem: (key) => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value), rows }; };
describe('voice confirmation safety and opt-in', () => {
  it('defaults OFF and persists the local opt-in', () => { const storage = memory(); expect(loadVoiceConfirmation(storage)).toBe(false); expect(saveVoiceConfirmation(true, storage)).toBe(true); expect(loadVoiceConfirmation(storage)).toBe(true); expect(storage.rows.get('shetkari.voice-confirmation.v1')).toBe('1'); });
  it.each([['हो', 'yes'], ['हा', 'yes'], ['बरोबर आहे', 'yes'], ['हाँ', 'yes'], ['सही है', 'yes'], ['सेव करें', 'yes'], ['Confirm', 'yes'], ['Save it', 'yes'], ['नाही', 'no'], ['नहीं', 'no'], ['नको', 'no'], ['रद्द करा', 'cancel'], ['No', 'no'], ['Cancel', 'cancel'], ['बदलो', 'change'], ['हो नाही', 'unclear'], ['बरोबर नाही', 'unclear'], ['Yes 4000', 'unclear'], ['Yes, weather tomorrow', 'unclear'], ['हाँ चार हजार', 'unclear'], ['तीन हजार', 'correction'], ['maybe', 'unclear']])('%s resolves to %s', (text, intent) => expect(classifyConfirmation(text)).toBe(intent));
  it('limits one confirmation to two voice attempts', () => { expect(VOICE_CONFIRM_MAX_ATTEMPTS).toBe(2); });
  it('updates diary crop/activity corrections without saving', () => { expect(applyDiaryVoiceCorrection({ crop: 'onion', activity: 'irrigation', date: '2026-12-13' }, 'नाही, कापसाला खत दिले', '2026-12-13')).toMatchObject({ crop: 'cotton', activity: 'fertilizer', date: '2026-12-13' }); });
  it('updates financial amounts from spoken corrections but leaves them unconfirmed', () => {
    const pending = { type: 'income', crop: 'sugarcane', category: 'crop_sale', amount: 25000, date: '2026-12-13', confirmed: false };
    expect(applyFinanceVoiceCorrection(pending, 'नाही, पंचवीस हजार नाही, तीस हजार', '2026-12-13')).toMatchObject({ amount: 30000, confirmed: false, type: 'income', crop: 'sugarcane' });
    expect(applyFinanceVoiceCorrection(pending, 'नाही, ऊस नाही, कांदा', '2026-12-13')).toMatchObject({ crop: 'onion', confirmed: false });
    expect(applyFinanceVoiceCorrection({ ...pending, type: 'expense', crop: 'onion', category: 'fertilizer', amount: 2000 }, 'नाही, तीन हजार', '2026-12-13')).toMatchObject({ amount: 3000, confirmed: false });
  });
  it('speaks a financial amount in digits and words in all UI languages', () => { expect(amountForSpeech(4000, 'mr')).toContain('चार हजार रुपये'); expect(amountForSpeech(4000, 'hi')).toContain('चार हज़ार रुपये'); expect(amountForSpeech(4000, 'en')).toContain('four thousand rupees'); });
  it('runs the save callback once even if duplicate yes events arrive', () => { const guard = createSaveOnce(); const save = () => 'saved'; expect(guard.run(save)).toBe('saved'); expect(guard.run(save)).toBeNull(); guard.reset(); expect(guard.run(save)).toBe('saved'); });
  it('does not pass the speech-end gate until speech actually ends, then pauses', async () => { let end; const pauses = []; const gate = waitUntilSpeechEnds(() => new Promise((resolve) => { end = resolve; }), 350, async (ms) => pauses.push(ms)); await Promise.resolve(); expect(pauses).toEqual([]); end(true); expect(await gate).toBe(true); expect(pauses).toEqual([350]); });
  it('refuses to listen after speech fails to end', async () => { const waited = await waitUntilSpeechEnds(async () => false, 350, async () => { throw new Error('must not wait'); }); expect(waited).toBe(false); });
  it('saves a confirmed income exactly once and refreshes real totals and crop breakdown', () => {
    const store = memory(); const ledger = createLedger(store); const guard = createSaveOnce();
    const candidate = { type: 'income', amount: 25000, crop: 'sugarcane', category: 'crop_sale', date: '2026-12-13', note: 'उसाच्या विक्रीतून पैसे मिळाले', confirmed: false };
    expect(ledger.list()).toHaveLength(0); expect(classifyConfirmation('कदाचित')).toBe('unclear');
    const saveAfterYes = (answer) => classifyConfirmation(answer) === 'yes' ? guard.run(() => ledger.add({ ...candidate, confirmed: true })) : null;
    expect(saveAfterYes('हो')).toMatchObject({ type: 'income', amount: 25000, crop: 'sugarcane', date: '2026-12-13', confirmed: true });
    expect(saveAfterYes('हो')).toBeNull(); expect(ledger.list()).toHaveLength(1);
    expect(totals(ledger.list())).toMatchObject({ income: 25000, expense: 0, balance: 25000, count: 1 });
    expect(cropBreakdown(ledger.list()).find((row) => row.crop === 'sugarcane')).toMatchObject({ incomeTotal: 25000, expenseTotal: 0 });
  });
  it('a spoken no, silence, unclear or conflicting answer never saves', () => {
    const answers = ['नाही', '', 'कदाचित', 'हो नाही'];
    for (const answer of answers) expect(classifyConfirmation(answer)).not.toBe('yes');
  });
});
