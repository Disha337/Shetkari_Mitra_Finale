import { parseDate } from './dateUtils.js';

const DIGITS = '०१२३४५६७८९';
const normalize = (s) => String(s || '').toLowerCase().replace(/[०-९]/g, (c) => DIGITS.indexOf(c)).replace(/[₹!?।]/g, ' ').replace(/\s+/g, ' ').trim();
const NUM = new Map([
  ['zero',0],['शून्य',0],['एक',1],['एका',1],['one',1],['दोन',2],['दो',2],['two',2],['तीन',3],['three',3],['चार',4],['four',4],
  ['पाच',5],['पांच',5],['five',5],['सहा',6],['छह',6],['six',6],['सात',7],['seven',7],['आठ',8],['eight',8],['नऊ',9],['नौ',9],['nine',9],
  ['दहा',10],['दस',10],['ten',10],['अकरा',11],['बारा',12],['तेरा',13],['चौदा',14],['पंधरा',15],['सोळा',16],['सतरा',17],['अठरा',18],['एकोणीस',19],['ग्यारह',11],['बारह',12],['तेरह',13],['चौदह',14],['पंद्रह',15],['सोलह',16],['सत्रह',17],['अठारह',18],['उन्नीस',19],
  ['वीस',20],['बीस',20],['पंचवीस',25],['पच्चीस',25],['तीस',30],['चाळीस',40],['पन्नास',50],['साठ',60],['सत्तर',70],['ऐंशी',80],['नव्वद',90],
  ['twenty',20],['thirty',30],['forty',40],['fifty',50],['sixty',60],['seventy',70],['eighty',80],['ninety',90],
]);
// Colloquial Marathi hundreds are usually spoken as one word (पंधराशे).
// Add these explicitly so they cannot be mistaken for a missing amount.
for (const [word, value] of [['दोन',2],['तीन',3],['चार',4],['पाच',5],['सहा',6],['सात',7],['आठ',8],['नऊ',9],['अकरा',11],['बारा',12],['तेरा',13],['चौदा',14],['पंधरा',15],['सोळा',16],['सतरा',17],['अठरा',18],['एकोणीस',19]]) NUM.set(`${word}शे`, value * 100);
for (const [word, value] of [['दो',2],['तीन',3],['चार',4],['पांच',5],['छह',6],['सात',7],['आठ',8],['नौ',9],['ग्यारह',11],['बारह',12],['तेरह',13],['चौदह',14],['पंद्रह',15],['सोलह',16],['सत्रह',17],['अठारह',18],['उन्नीस',19]]) NUM.set(`${word}सौ`, value * 100);
NUM.set('साडेतीन', 3.5);
const CROP_WORDS = {
  cotton: ['कापूस', 'कापस', 'cotton', 'kapas'], sugarcane: ['ऊस', 'उस', 'sugarcane'], maize: ['मका', 'मक्य', 'मकई', 'maize'],
  jowar: ['ज्वारी', 'ज्वार', 'jowar'], wheat: ['गहू', 'गेहूं', 'wheat'], soybean: ['सोयाबीन', 'soybean'], onion: ['कांदा', 'कांद', 'प्याज', 'onion'], tomato: ['टोमॅटो', 'टमाटर', 'tomato'], vegetable: ['भाजीपाला', 'भाजी', 'सब्जी', 'vegetable'],
};
const EXPENSE = ['खर्च', 'खरेदी', 'आणले', 'घेतले', 'paid', 'spent', 'bought', 'purchase', 'expense', 'खरीदा', 'खरीदी', 'खर्चे'];
const INCOME = ['मिळाले', 'मिळाली', 'विकून', 'विक्री', 'उत्पन्न', 'sale', 'sold', 'received', 'income', 'बेचा', 'मिले', 'आमदनी'];
const CATEGORIES = {
  seeds: ['बियाणे', 'बियाण', 'बीज', 'seeds', 'seed'], fertilizer: ['खत', 'उर्वरक', 'fertilizer', 'खाद'], pesticide: ['कीटकनाशक', 'औषध', 'फवारणीचे औषध', 'फवारणी', 'फवारण्यासाठी', 'spray', 'spraying', 'pesticide'],
  labour: ['मजूर', 'मजुर', 'मजुरी', 'कामगार', 'मजदूर', 'labour', 'labor', 'wages'], irrigation: ['पाणीपट्टी', 'सिंचन', 'irrigation'], transport: ['वाहतूक', 'भाडे', 'transport'], machinery: ['यंत्र', 'ट्रॅक्टर', 'मशीन', 'machinery'], fuel: ['इंधन', 'डिझेल', 'पेट्रोल', 'fuel', 'diesel'],
};
const contains = (s, words) => words.some((w) => s.includes(w));

/** Keep sale arithmetic in application code; require both explicit numeric inputs if no total exists. */
export function computeIncomeTotal(amount, quantity, unit, pricePerUnit) {
  const explicit = Number(amount);
  if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit * 100) / 100;
  const q = Number(quantity); const price = Number(pricePerUnit);
  if (!(Number.isFinite(q) && q > 0 && typeof unit === 'string' && unit.length > 0 && Number.isFinite(price) && price > 0)) return null;
  return Math.round(q * price * 100) / 100;
}

const SALE_UNITS = [
  ['क्विंटल', 'quintal'], ['किलो', 'kg'], ['किलोग्रॅम', 'kg'], ['किलोग्राम', 'kg'], ['kg', 'kg'],
  ['टन', 'tonne'], ['tonnes', 'tonne'], ['ton', 'tonne'], ['गोणी', 'bag'], ['बॅग', 'bag'], ['bags', 'bag'], ['bag', 'bag'],
];
function saleDetails(text) {
  const s = normalize(text);
  for (const [word, unit] of SALE_UNITS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const qtyMatch = s.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${escaped}`, 'u'));
    if (!qtyMatch) continue;
    const priceMatch = s.match(new RegExp(`(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(?:रुपये?|रु|rs|inr)?\\s*(?:प्रति|per)\\s*${escaped}`, 'u'));
    if (!priceMatch) continue;
    const quantity = Number(qtyMatch[1]); const pricePerUnit = Number(priceMatch[1].replaceAll(',', ''));
    if (!(quantity > 0 && pricePerUnit > 0)) continue;
    const amount = computeIncomeTotal(null, quantity, unit, pricePerUnit);
    const explicitTotalMatch = s.match(/(?:एकूण|कुल|total)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:रुपये?|रु|rs|inr)/u);
    const explicitTotal = explicitTotalMatch ? Number(explicitTotalMatch[1].replaceAll(',', '')) : null;
    return { quantity, unit, pricePerUnit, amount, amountMismatch: explicitTotal !== null && Math.round(explicitTotal * 100) !== Math.round(amount * 100), statedAmount: explicitTotal };
  }
  return null;
}

export function parseLocalAmount(text) {
  const s = normalize(text);
  const numberPattern = '(\\d{1,3}(?:,\\d{2})*,\\d{3}|\\d+(?:\\.\\d{1,2})?)';
  const unitPattern = '(हजार|हज़ार|thousand|लाख|lakh|lac|शे|सौ|hundred|रुपये?|रुपया|रु|rs|inr)';
  const direct = s.match(new RegExp(`${numberPattern}\\s*${unitPattern}`, 'u'))
    || s.match(/(?:^|\s)(\d{1,3}(?:,\d{2})*,\d{3}|\d{3,}(?:\.\d{1,2})?)(?=\s|$)/u);
  if (direct) {
    let n = Number(direct[1].replaceAll(',', '')); const scale = direct[2] || '';
    if (scale && /हजार|हज़ार|thousand/u.test(scale)) n *= 1000;
    else if (scale && /लाख|lakh|lac/u.test(scale)) n *= 100000;
    else if (scale && /शे|सौ|hundred/u.test(scale)) n *= 100;
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
  }
  // English compound values such as "twenty five thousand".
  const english = s.match(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\s+(thousand|lakh|lac)\b/);
  if (english) {
    const ones = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9 };
    const tens = { twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90 };
    const n = tens[english[1]] + ones[english[2]];
    return n * (english[3] === 'thousand' ? 1000 : 100000);
  }
  const tokens = s.split(/[ ,]+/); let total = 0; let part = 0; let found = false;
  for (const token of tokens) {
    if (NUM.has(token)) { part += NUM.get(token); found = true; continue; }
    if (/^(हजार|हज़ार|thousand)$/.test(token) && part) { total += part * 1000; part = 0; continue; }
    if (/^(लाख|lakh|lac)$/.test(token) && part) { total += part * 100000; part = 0; continue; }
    if (/^(शे|सौ|शंभर|hundred)$/.test(token) && part) { part *= 100; continue; }
    // Ignore number suffix words only after at least one number, so date words do not become amounts.
    if (found && /^(रुपये?|रुपया|रुपयांचे| रुपये|rs|inr|का|की|के|रु)$/u.test(token)) break;
    if (found && !/^(आणि|और|रुपये?|रुपया|रुपयांचे|rs|inr|रु)$/u.test(token)) break;
  }
  total += part;
  return found && total > 0 ? total : null;
}

export function parseCorrectionAmount(text) {
  const source = normalize(text);
  const correctionMarkers = /(?:नाहीं?|नहीं|not|म्हणजे|instead|ऐवजी)/gu;
  let marker; let last = -1;
  while ((marker = correctionMarkers.exec(source))) last = marker.index + marker[0].length;
  if (last >= 0) return parseLocalAmount(source.slice(last));
  return parseLocalAmount(source);
}

export function parseLedgerText(text, today) {
  const s = normalize(text); if (!s) return null;
  const isIncome = contains(s, INCOME);
  const amount = parseLocalAmount(s);
  const categoryGuess = Object.entries(CATEGORIES).find(([, words]) => contains(s, words))?.[0];
  const isExpense = contains(s, EXPENSE) || (!!amount && !!categoryGuess && contains(s, ['दिले', 'दिला', 'दिली', 'दिए', 'दिया', 'दे दिए', 'paid']));
  if (!isIncome && !isExpense) return null;
  // A sale or explicit receipt is income even when the sentence also mentions a transaction verb.
  const type = isIncome ? 'income' : 'expense';
  const sale = type === 'income' ? saleDetails(s) : null;
  const crop = Object.entries(CROP_WORDS).find(([, words]) => contains(s, words))?.[0] || null;
  const category = type === 'income'
    ? (contains(s, ['विक्री', 'विकून', 'sale', 'sold', 'बेचा']) ? 'crop_sale' : 'other')
    : (Object.entries(CATEGORIES).find(([, words]) => contains(s, words))?.[0] || 'other');
  const { date, found: dateFound } = parseDate(s.split(' '), today);
  const finalAmount = sale?.amount ?? amount;
  const missing = [...(!finalAmount ? ['amount'] : []), ...(!crop ? ['crop'] : [])];
  return { type, amount: finalAmount, ...(sale ? { quantity: sale.quantity, unit: sale.unit, pricePerUnit: sale.pricePerUnit, amountMismatch: sale.amountMismatch, ...(sale.statedAmount !== null ? { statedAmount: sale.statedAmount } : {}) } : {}), crop, category, date, dateFound, note: String(text).trim().slice(0, 120), sourceText: String(text).trim().slice(0, 300), confidence: finalAmount ? (crop ? 0.9 : 0.65) : 0.45, missing };
}

const ENTRY_STATEMENT = /(?:खर्च\s*(?:झाले|झाला|केले|केला|पडले|पडला|हुए|हुआ|किया|किए)|मिळाले|मिळाली|विकून|विकले|बेचकर|मिले|प्राप्त\s*हुए|spent|spend|paid|bought|received|sold|was\s+paid|was\s+spent|sale\s+income|खर्च\s*$)/iu;
const FINANCE_RECALL = /(?:कधी|केव्हा|शेवट|माझ्या\s*(?:वही|नोंद)|नोंद\s*(?:काय|कधी)|did\s+i|how\s+much\s+(?:did|have)\s+i|last\s+(?:expense|income|payment)|recorded\s+(?:expense|income))/iu;
/** True only for an explicit, amount-bearing new transaction statement; never persists it. */
export function isNewFinancialStatement(text, today) {
  const parsed = parseLedgerText(text, today);
  return Boolean(parsed?.type && parsed.amount > 0 && ENTRY_STATEMENT.test(String(text || '')) && !FINANCE_RECALL.test(String(text || '')));
}
