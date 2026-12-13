import { describe, it, expect } from 'vitest';
import { parseLedgerText, parseLocalAmount, parseCorrectionAmount, computeIncomeTotal } from '../lib/financeParser.js';

const TODAY = '2026-12-09';
describe('local financial extraction (no network)', () => {
  it('reads Devanagari digits and distinguishes a purchase from an activity', () => {
    expect(parseLedgerText('आज खतासाठी २ हजार रुपये खर्च झाले', TODAY)).toMatchObject({ type: 'expense', amount: 2000, category: 'fertilizer', date: TODAY, dateFound: true });
    expect(parseLedgerText('आज उसाला पाणी दिले', TODAY)).toBeNull();
  });
  it('reads Marathi number words and sugarcane fertilizer expense', () => {
    expect(parseLedgerText('आज उसाला चार हजार रुपयांचे खत आणले', TODAY)).toMatchObject({ type: 'expense', amount: 4000, crop: 'sugarcane', category: 'fertilizer' });
  });
  it('reads Marathi number words for crop sale income', () => {
    expect(parseLedgerText('आज ऊस विकून पंचवीस हजार रुपये मिळाले', TODAY)).toMatchObject({ type: 'income', amount: 25000, crop: 'sugarcane', category: 'crop_sale' });
  });
  it('recognizes worker payment and asks instead of guessing an unspoken crop', () => {
    expect(parseLedgerText('मजुरांना १५०० रुपये दिले', TODAY)).toMatchObject({ type: 'expense', amount: 1500, crop: null, category: 'labour', missing: ['crop'] });
    expect(parseLedgerText('आज बीज पर 250 रुपये खर्च', TODAY)).toMatchObject({ type: 'expense', amount: 250, category: 'seeds' });
  });
  it.each([
    ['2,000', 2000], ['25,000', 25000], ['1,50,000', 150000], ['२५,०००', 25000],
    ['पंचवीस हजार', 25000], ['पच्चीस हजार', 25000], ['twenty five thousand', 25000],
  ])('parses grouped and spoken amount %s', (value, expected) => expect(parseLocalAmount(value)).toBe(expected));
  it('parses the requested expense and income sentences and requires explicit crop selection if missing', () => {
    expect(parseLedgerText('आज खतासाठी 25,000 रुपये खर्च झाले', TODAY)).toMatchObject({ type: 'expense', amount: 25000, category: 'fertilizer', crop: null });
    expect(parseLedgerText('आज उसाच्या विक्रीतून पंचवीस हजार रुपये मिळाले', TODAY)).toMatchObject({ type: 'income', amount: 25000, crop: 'sugarcane', category: 'crop_sale' });
  });
  it('parses Marathi hundreds compounds and thousand combinations without inventing an amount', () => {
    expect(parseLedgerText('आज कांद्याचे बियाणे पंधराशे रुपयांना आणले', TODAY)).toMatchObject({ type: 'expense', amount: 1500, crop: 'onion', category: 'seeds' });
    expect(parseLedgerText('आज कापसाच्या खतासाठी अठराशे रुपये खर्च आला', TODAY)).toMatchObject({ type: 'expense', amount: 1800, crop: 'cotton', category: 'fertilizer' });
    expect(parseLocalAmount('दोन हजार पाचशे')).toBe(2500);
    expect(parseLocalAmount('पाचशे')).toBe(500);
    expect(parseCorrectionAmount('नाही, पंचवीस हजार नाही, तीस हजार')).toBe(30000);
    expect(parseLocalAmount('साडेतीन हजार')).toBe(3500);
    expect(parseLedgerText('खतासाठी खर्च झाला', TODAY)).toMatchObject({ amount: null, missing: ['amount', 'crop'] });
    expect(parseLocalAmount('आज कांद्याचे बियाणे आणले')).toBeNull();
  });
  it('parses the requested spray expenses and onion sale locally before any AI fallback', () => {
    expect(parseLedgerText('आज कांद्याच्या पहिल्या फवारणीसाठी 4,000 रुपये खर्च झाले', TODAY)).toMatchObject({ type: 'expense', amount: 4000, crop: 'onion', category: 'pesticide' });
    expect(parseLedgerText('आज कांद्याच्या दुसऱ्या फवारणीसाठी 2,500 रुपये खर्च झाले', TODAY)).toMatchObject({ type: 'expense', amount: 2500, crop: 'onion', category: 'pesticide' });
    expect(parseLedgerText('आज कांद्याची दुसरी विक्री 45,000 रुपयांना झाली', TODAY)).toMatchObject({ type: 'income', amount: 45000, crop: 'onion', category: 'crop_sale' });
  });
  it('computes a sale total only from explicit quantity and per-unit price and flags an explicit mismatch', () => {
    expect(parseLedgerText('आज कांद्याची 10 क्विंटल विक्री 3,000 रुपये प्रति क्विंटल दराने झाली', TODAY)).toMatchObject({ type: 'income', amount: 30000, quantity: 10, unit: 'quintal', pricePerUnit: 3000, amountMismatch: false });
    expect(parseLedgerText('आज कांद्याची 10 क्विंटल विक्री 3,000 रुपये प्रति क्विंटल दराने झाली, एकूण 35,000 रुपये', TODAY)).toMatchObject({ amount: 30000, amountMismatch: true, statedAmount: 35000 });
    expect(parseLedgerText('आज कांदा विकून पैसे मिळाले', TODAY)).toMatchObject({ amount: null, missing: ['amount'] });
  });
  it('calculates manual or structured income only when a total or both unit inputs exist', () => {
    expect(computeIncomeTotal(null, 10, 'quintal', 3000)).toBe(30000);
    expect(computeIncomeTotal(25000, 10, 'quintal', 3000)).toBe(25000);
    expect(computeIncomeTotal(null, 10, '', 3000)).toBeNull();
    expect(computeIncomeTotal(null, -1, 'kg', 250)).toBeNull();
  });
  it('does not save financial text without an amount and handles missing date as unspoken', () => {
    expect(parseLedgerText('खतासाठी खर्च झाला', TODAY)).toMatchObject({ amount: null, missing: ['amount', 'crop'], date: TODAY, dateFound: false });
    expect(parseLocalAmount('गेल्या २ दिवसांपूर्वी काम केले')).toBeNull();
  });
});
