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
const PRODUCT_OR_ACTIVE = /\b(?:roundup|gramoxone|nativo|confidor|bavistin|ridomil|coragen|delegate|regent|monocrotophos|chlorpyrifos|imidacloprid|emamectin|lambda.?cyhalothrin|glyphosate|paraquat|azoxystrobin|propiconazole|carbendazim|thiamethoxam|spinosad|chlorantraniliprole|fipronil|acetamiprid|cypermethrin|deltamethrin|bifenthrin|flubendiamide|profenofos|chlorfenapyr|abamectin|spirotetramat|dimethoate|cyantraniliprole)\b/iu;
const IMPERATIVE_BRAND = /\b(?:use|apply|spray|recommend|try|buy|choose)\s+(?:the\s+)?[A-Z][A-Za-z0-9-]{3,}\b/u;
const MIXING = /\b(?:mix|mixture|tank.?mix|combine|blend|मिसळ|मिश्रण|मिलाएँ|मिलाकर)\b/iu;
const SPRAY_SCHEDULE = /(?:\b(?:spray|spraying|application|apply|repeat)\b.{0,70}\b(?:once|twice|daily|weekly|every\s+\d+|after\s+\d+|\d+\s*(?:days?|weeks?|times))\b)|(?:फवारणी.{0,70}(?:दिवस|आठवडा|वेळा|पुन्हा|दर)|छिड़काव.{0,70}(?:दिन|हफ़्त|बार|दोहर))/iu;
const GUARANTEE = /\b(?:guarantee|guaranteed|assured|sure profit)\b|निश्चित\s*नफा|पक्का\s*फायदा|गारंटी|निश्चित\s*लाभ|गारंटीड|खात्रीशीर\s*नफा|हमीचा\s*नफा/iu;
const MONEY = /₹|\b(?:inr|rs\.?|rupees?)\b|रु\.?|रुप(?:ये|ए)/iu;
export function containsUnverifiedProductAdvice(s) { return PRODUCT_OR_ACTIVE.test(String(s || '')) || MIXING.test(String(s || '')); }
export function containsProductOrBrand(s) { return PRODUCT_OR_ACTIVE.test(String(s || '')) || IMPERATIVE_BRAND.test(String(s || '')); }
export function containsMixingAdvice(s) { return MIXING.test(String(s || '')); }
export function containsSpraySchedule(s) { return SPRAY_SCHEDULE.test(String(s || '')); }
export function containsGuarantee(s) { return GUARANTEE.test(String(s || '')); }
export function containsMoneyAmount(s) { return MONEY.test(String(s || '')); }
export function cleanText(s, lang = 'mr') {
  const t = String(s ?? '');
  return looksLikeDose(t) ? (NOTE[lang] || NOTE.mr) : t;
}
export const cleanList = (a, lang) => (Array.isArray(a) ? a : []).map((x) => cleanText(x, lang)).filter(Boolean);
