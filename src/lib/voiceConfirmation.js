import { normalize, parse, parseConfirmation } from './parser.js';
import { parseLedgerText, parseCorrectionAmount, parseLocalAmount } from './financeParser.js';

const YES = ['हो', 'होय', 'हा', 'बरोबर', 'बरोबर आहे', 'जतन करा', 'सेव्ह करा', 'हां', 'हाँ', 'सही है', 'सेव करें', 'yes', 'confirm', 'save it', 'correct', 'ho', 'ok'];
const NO = ['नाही', 'नाहीं', 'नहीं', 'नको', 'no', 'nahi'];
const CANCEL = ['थांबा', 'रुकिए', 'रद्द करा', 'रद्द', 'cancel', 'stop'];
const CHANGE = ['बदल करा', 'बदला', 'बदलो', 'change it'];
export const VOICE_CONFIRM_MAX_ATTEMPTS = 2;
const containsWord = (text, words) => words.some((word) => (` ${text} `).includes(` ${normalize(word)} `));
const onlyWords = (text, words) => { let rest = ` ${text} `; for (const word of [...words].sort((a, b) => b.length - a.length)) rest = rest.replaceAll(` ${normalize(word)} `, ' '); return !rest.trim(); };

/** Returns yes/no/cancel/change/unclear; mixed or amount-plus-yes is never affirmative. */
export function classifyConfirmation(text) {
  const value = normalize(text);
  const yes = containsWord(value, YES); const no = containsWord(value, NO);
  const amount = parseLocalAmount(value);
  if ((yes && no) || (yes && amount !== null)) return 'unclear';
  if (containsWord(value, CANCEL)) return 'cancel';
  if (containsWord(value, CHANGE)) return 'change';
  if (yes && parseConfirmation(value) === 'yes' && onlyWords(value, [...YES, 'please', 'कृपया'])) return 'yes';
  if (no) return 'no';
  if (amount !== null) return 'correction';
  return 'unclear';
}

export function loadVoiceConfirmation(storage) {
  try { return (storage ?? globalThis.localStorage)?.getItem('shetkari.voice-confirmation.v1') === '1'; } catch { return false; }
}
export function saveVoiceConfirmation(enabled, storage) {
  try { (storage ?? globalThis.localStorage)?.setItem('shetkari.voice-confirmation.v1', enabled ? '1' : '0'); return true; } catch { return false; }
}

export function applyDiaryVoiceCorrection(pending, transcript, today) {
  const parsed = parse(transcript, today); const patch = {};
  if (parsed.crop && parsed.crop !== pending?.crop) patch.crop = parsed.crop;
  if (parsed.activity && parsed.activity !== pending?.activity) patch.activity = parsed.activity;
  if (parsed.dateFound && parsed.date !== pending?.date) patch.date = parsed.date;
  return Object.keys(patch).length ? { ...pending, ...patch } : null;
}

export function applyFinanceVoiceCorrection(pending, transcript, today) {
  const amount = parseLocalAmount(transcript); const parsed = parseLedgerText(transcript, today); const patch = {};
  const correctedAmount = parseCorrectionAmount(transcript) ?? amount;
  const tail = String(transcript).split(/(?:नाहीं?|नहीं|not|म्हणजे|instead|ऐवजी)/giu).at(-1)?.trim();
  const correctedCrop = tail ? parse(tail, today).crop : null;
  if (correctedAmount && correctedAmount !== Number(pending?.amount)) patch.amount = correctedAmount;
  if ((correctedCrop || parsed?.crop) && (correctedCrop || parsed?.crop) !== pending?.crop) patch.crop = correctedCrop || parsed.crop;
  if (parsed?.category && parsed.category !== 'other') patch.category = parsed.category;
  if (parsed?.type && parsed.type !== pending?.type) patch.type = parsed.type;
  return Object.keys(patch).length ? { ...pending, ...patch, amountMismatch: false, confirmed: false } : null;
}

/** Synchronous one-shot gate for save callbacks; reset only for a different pending record. */
export function createSaveOnce() {
  let used = false;
  return { run(fn) { if (used) return null; used = true; return fn(); }, reset() { used = false; }, get used() { return used; } };
}

export async function waitUntilSpeechEnds(speak, pauseMs = 350, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
  const ended = await speak(); if (!ended) return false; await wait(pauseMs); return true;
}

const WORDS = {
  mr: ['शून्य','एक','दोन','तीन','चार','पाच','सहा','सात','आठ','नऊ','दहा','अकरा','बारा','तेरा','चौदा','पंधरा','सोळा','सतरा','अठरा','एकोणीस','वीस','एकवीस','बावीस','तेवीस','चोवीस','पंचवीस','सव्वीस','सत्तावीस','अठ्ठावीस','एकोणतीस','तीस','एकतीस','बत्तीस','तेहतीस','चौतीस','पस्तीस','छत्तीस','सदतीस','अडतीस','एकोणचाळीस','चाळीस','एकेचाळीस','बेचाळीस','त्रेचाळीस','चव्वेचाळीस','पंचेचाळीस','सेहेचाळीस','सत्तेचाळीस','अठ्ठेचाळीस','एकोणपन्नास','पन्नास','एकावन्न','बावन्न','त्रेपन्न','चोपन्न','पंचावन्न','छप्पन्न','सत्तावन्न','अठ्ठावन्न','एकोणसाठ','साठ','एकसष्ट','बासष्ट','त्रेसष्ट','चौसष्ट','पासष्ट','सहासष्ट','सदुसष्ट','अडुसष्ट','एकोणसत्तर','सत्तर','एकाहत्तर','बहात्तर','त्र्याहत्तर','चौर्‍याहत्तर','पंच्याहत्तर','शहात्तर','सत्याहत्तर','अठ्ठ्याहत्तर','एकोणऐंशी','ऐंशी','एक्याऐंशी','ब्याऐंशी','त्र्याऐंशी','चौर्‍याऐंशी','पंच्याऐंशी','शहाऐंशी','सत्त्याऐंशी','अठ्ठ्याऐंशी','एकोणनव्वद','नव्वद','एक्याण्णव','ब्याण्णव','त्र्याण्णव','चौऱ्याण्णव','पंच्याण्णव','शहाण्णव','सत्त्याण्णव','अठ्ठ्याण्णव','नव्याण्णव'],
  hi: ['शून्य','एक','दो','तीन','चार','पाँच','छह','सात','आठ','नौ','दस','ग्यारह','बारह','तेरह','चौदह','पंद्रह','सोलह','सत्रह','अठारह','उन्नीस','बीस','इक्कीस','बाईस','तेईस','चौबीस','पच्चीस','छब्बीस','सत्ताईस','अट्ठाईस','उनतीस','तीस','इकतीस','बत्तीस','तैंतीस','चौंतीस','पैंतीस','छत्तीस','सैंतीस','अड़तीस','उनतालीस','चालीस','इकतालीस','बयालीस','तैंतालीस','चवालीस','पैंतालीस','छियालीस','सैंतालीस','अड़तालीस','उनचास','पचास','इक्यावन','बावन','तिरपन','चौवन','पचपन','छप्पन','सत्तावन','अट्ठावन','उनसठ','साठ','इकसठ','बासठ','तिरसठ','चौंसठ','पैंसठ','छियासठ','सड़सठ','अड़सठ','उनहत्तर','सत्तर','इकहत्तर','बहत्तर','तिहत्तर','चौहत्तर','पचहत्तर','छिहत्तर','सतहत्तर','अठहत्तर','उनासी','अस्सी','इक्यासी','बयासी','तिरासी','चौरासी','पचासी','छियासी','सत्तासी','अट्ठासी','नवासी','नब्बे','इक्यानवे','बानवे','तिरानवे','चौरानवे','पचानवे','छियानवे','सत्तानवे','अट्ठानवे','निन्यानवे'],
  en: ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty','twenty one','twenty two','twenty three','twenty four','twenty five','twenty six','twenty seven','twenty eight','twenty nine','thirty','thirty one','thirty two','thirty three','thirty four','thirty five','thirty six','thirty seven','thirty eight','thirty nine','forty','forty one','forty two','forty three','forty four','forty five','forty six','forty seven','forty eight','forty nine','fifty','fifty one','fifty two','fifty three','fifty four','fifty five','fifty six','fifty seven','fifty eight','fifty nine','sixty','sixty one','sixty two','sixty three','sixty four','sixty five','sixty six','sixty seven','sixty eight','sixty nine','seventy','seventy one','seventy two','seventy three','seventy four','seventy five','seventy six','seventy seven','seventy eight','seventy nine','eighty','eighty one','eighty two','eighty three','eighty four','eighty five','eighty six','eighty seven','eighty eight','eighty nine','ninety','ninety one','ninety two','ninety three','ninety four','ninety five','ninety six','ninety seven','ninety eight','ninety nine'],
};
const UNIT = { mr: ['शे','हजार','लाख','कोटी'], hi: ['सौ','हज़ार','लाख','करोड़'], en: ['hundred','thousand','lakh','crore'] };
function amountInWords(value, lang) {
  let n = Math.round(Number(value)); const w = WORDS[lang] || WORDS.mr; const u = UNIT[lang] || UNIT.mr;
  if (!Number.isFinite(n) || n < 0) return '';
  if (n === 0) return w[0];
  const parts = [];
  const groups = [[10000000,3],[100000,2],[1000,1],[100,0]];
  for (const [scale,index] of groups) { const count = Math.floor(n / scale); if (count) { parts.push(`${w[count] || count.toLocaleString('en-IN')} ${u[index]}`); n %= scale; } }
  if (n) parts.push(w[n]);
  return parts.join(' ');
}
export function amountForSpeech(value, lang='mr') {
  let num = Number(String(value ?? '').replaceAll(',', '')); if (!Number.isFinite(num)) num = parseLocalAmount(String(value ?? '')); if (!(Number.isFinite(num) && num >= 0)) return String(value ?? '');
  const formatted = Math.round(num * 100) / 100; const whole = Math.floor(formatted); const paise = Math.round((formatted - whole) * 100);
  const words = amountInWords(whole, lang); const rupees = lang === 'en' ? (whole === 1 ? 'rupee' : 'rupees') : 'रुपये';
  const paiseWords = paise ? ` ${amountInWords(paise, lang)} ${lang === 'en' ? 'paise' : lang === 'hi' ? 'पैसे' : 'पैसे'}` : '';
  return `₹${formatted.toLocaleString('en-IN')} (${words} ${rupees}${paiseWords})`;
}
