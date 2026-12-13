import { describe, it, expect } from 'vitest';
import { DICT, LANGS, t, loadLang, saveLang } from '../i18n/index.js';
import { CROPS, ACTS } from '../lib/format.js';
const fakeLS = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => delete m[k] }; };
describe('language switching', () => {
  it('mr, hi, en have exactly the same keys', () => {
    const base = Object.keys(DICT.mr).sort();
    for (const l of ['hi', 'en']) expect(Object.keys(DICT[l]).sort()).toEqual(base);
  });
  it('no empty strings', () => { for (const l of LANGS) for (const [k, v] of Object.entries(DICT[l])) expect(v.trim(), `${l}:${k}`).not.toBe(''); });
  it('same {placeholders} in every language', () => {
    const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    for (const k of Object.keys(DICT.mr)) for (const l of ['hi', 'en']) expect(ph(DICT[l][k]), k).toBe(ph(DICT.mr[k]));
  });
  it('switches text per language', () => {
    expect(t('mr', 'home.heading')).toBe('बोला, मी ऐकतोय!'); expect(t('en', 'home.heading')).toBe('Speak, I am listening!'); expect(t('hi', 'nav.weather')).toBe('मौसम');
  });
  it('has the required Marathi home and AI texts', () => {
    expect(t('mr', 'home.sub')).toBe('तुमचा शेतीविषयक प्रश्न विचारा.'); expect(t('mr', 'home.photoBtn')).toBe('फोटो पाठवा');
    expect(t('mr', 'home.photoSub')).toBe('पिकाचा फोटो पाठवा आणि समस्येबद्दल मार्गदर्शन मिळवा.'); expect(t('mr', 'home.diaryBtn')).toBe('शेती डायरी'); expect(t('mr', 'home.weatherBtn')).toBe('हवामान पाहा');
    expect(t('mr', 'ai.label')).toBe('AI उत्तर, तज्ज्ञांनी तपासलेले नाही; स्थानिक कृषी अधिकारी/KVK कडून खात्री करा');
    expect(t('mr', 'reminder.text')).toBe('नमस्कार! गेल्या दोन दिवसांत तुमच्या शेतीकामाची नोंद झालेली नाही. आजची नोंद करायची आहे का?');
  });
  it('interpolates and falls back', () => { expect(t('en', 'photo.followLeft', { n: 2 })).toBe('Questions left: 2'); expect(t('xx', 'nav.home')).toBe(t('mr', 'nav.home')); expect(t('en', 'nope')).toBe('nope'); });
  it('Marathi default; choice is remembered in localStorage; bad value ignored', () => {
    const ls = fakeLS(); expect(loadLang(ls)).toBe('mr'); expect(saveLang('hi', ls)).toBe(true); expect(loadLang(ls)).toBe('hi'); expect(saveLang('fr', ls)).toBe(false); expect(loadLang(ls)).toBe('hi');
    ls.setItem('shetkari.lang.v1', 'zz'); expect(loadLang(ls)).toBe('mr');
  });
  it('every crop and activity has a name in all languages', () => { for (const l of LANGS) { for (const c of CROPS) expect(DICT[l][`crop.${c}`]).toBeTruthy(); for (const a of ACTS) expect(DICT[l][`act.${a}`]).toBeTruthy(); } });
  it('the AI-failure message exists in all languages', () => { for (const l of LANGS) expect(DICT[l]['ai.failed']).toBeTruthy(); });
  it('all new advisor, plan and advisory safety strings exist in mr, hi and en', () => {
    for (const l of LANGS) for (const key of ['advisor.confirmAnswers', 'advisor.confirmYesNo', 'advisor.cancelled', 'advisor.expertReminder', 'advisory.noVerifiedMedicine', 'advisory.onionVerificationUnavailable', 'advisory.cropChemicalUnverified', 'plan.title', 'plan.costLabel', 'plan.ownRecords', 'plan.spokenSummary']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy();
  });
  it('all new photo card, medicine, safety and voice follow-up labels are translated in mr, hi and en', () => { for (const l of LANGS) for (const key of ['photo.cardCrop', 'photo.cardProblem', 'photo.cardWhy', 'photo.cardSolution', 'photo.possibleLabel', 'photo.alternatives', 'photo.questions', 'photo.expertReferral', 'photo.answerConfirm', 'photo.voiceAnswer', 'photo.voiceListening', 'photo.voiceUnavailable', 'photo.medicine', 'photo.medicineAsk', 'photo.phi', 'photo.source', 'photo.unsafe']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy(); });
  it('open-ask conversation and AI failure strings are translated in mr, hi and en', () => { for (const l of LANGS) for (const key of ['home.answers', 'home.newConversation', 'home.followUps', 'home.fullAnswerListen', 'home.typeRetry', 'ai.liveVerificationUnavailable', 'ai.error.configuration', 'ai.error.rateLimit', 'ai.error.timeout', 'ai.error.network', 'ai.error.unavailable']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy(); });
  it('finance crop comparison and detail strings exist in Marathi, Hindi, and English', () => { for (const l of LANGS) for (const key of ['ledger.sale', 'ledger.chartAlt', 'ledger.chartTextAlternative', 'ledger.cropDetails', 'ledger.expenseItems', 'ledger.saleItems', 'ledger.listenCrop', 'ledger.recordedDifferenceDisclaimer', 'ledger.categoryShareMarked', 'ledger.showAllExpenseCrops', 'ledger.showAllIncomeCrops', 'ledger.showAllItems', 'ledger.showTopItems']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy(); });
  it('diary filter and compact crop observation strings exist in all languages', () => { for (const l of LANGS) for (const key of ['diary.filters', 'ledger.noteNoRecordsMore']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy(); });
  it('demo notice, tags, totals disclosure, and removal controls are translated in all languages', () => { for (const l of LANGS) for (const key of ['demo.tag', 'demo.notice', 'demo.includedInTotals', 'settings.demoRemove']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy(); });
  it('voice confirmation opt-in, prompts, states, and tap fallback exist in all languages', () => { for (const l of LANGS) for (const key of ['settings.voiceConfirmation', 'settings.voiceConfirmationHelp', 'voiceConfirm.answer', 'voiceConfirm.speaking', 'voiceConfirm.listening', 'voiceConfirm.processing', 'voiceConfirm.fallback', 'voiceConfirm.done', 'voiceConfirm.retry', 'voiceConfirm.askCorrection', 'voiceConfirm.diaryPrompt', 'voiceConfirm.financePrompt', 'voiceConfirm.optInOff', 'voiceConfirm.muted', 'voiceConfirm.completeFirst', 'voiceConfirm.reviewHeading', 'voiceConfirm.denied', 'voiceConfirm.unsupported', 'voiceConfirm.saveFailed', 'ledger.needCrop', 'ledger.saveFailed', 'ledger.cancelledNotSaved', 'ledger.savedIncome', 'ledger.savedExpense', 'ledger.needType', 'ledger.needAmountAndCrop']) expect(DICT[l][key], `${l}:${key}`).toBeTruthy(); });
});
