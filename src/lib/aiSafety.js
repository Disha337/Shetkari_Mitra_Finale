// Safety post-filter for AI text. Gemini must never give doses, mixes or treatments.
// This is a heuristic backstop on top of the system instruction, not a guarantee.
const NOTE = {
  mr: '(प्रमाण/डोस देता येत नाही. कृपया कृषी अधिकारी किंवा KVK चा सल्ला घ्या.)',
  hi: '(मात्रा/डोज़ नहीं बता सकते। कृपया कृषि अधिकारी या KVK से सलाह लें।)',
  en: '(Dose or quantity cannot be given here. Please ask an agriculture officer or KVK.)',
};
const UNIT = '(?:ml|मिली|मि\\.?ली|मिलि|cc|g|gm|gms|gram|grams|ग्रॅम|ग्राम|kg|किलो|किग्रा|l|ltr|litre|liter|लिटर|लीटर|tablespoon|tbsp|teaspoon|tsp|चमचा|चमचे)';
const NUM = '(?:[0-9०-९]+(?:[.,][0-9०-९]+)?)';
// "20 ml", "२ ग्रॅम / लिटर", "5 g per litre", "10 kg per acre", "200 ml in 15 litre pump"
const DOSE = new RegExp(`${NUM}\\s*-?\\s*${UNIT}(?![\\p{L}\\p{M}])`, 'iu');
const CHEM = /[0-9]+(?:\.[0-9]+)?\s*%\s*(?:ec|sc|wp|wg|sl|ew)(?![a-z])/iu;
export const looksLikeDose = (s) => DOSE.test(String(s || '')) || CHEM.test(String(s || ''));
export function cleanText(s, lang = 'mr') {
  const t = String(s ?? '');
  return looksLikeDose(t) ? (NOTE[lang] || NOTE.mr) : t;
}
export const cleanList = (a, lang) => (Array.isArray(a) ? a : []).map((x) => cleanText(x, lang)).filter(Boolean);
