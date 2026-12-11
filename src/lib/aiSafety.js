// Safety post-filter for AI text. Gemini must never give doses, mixes or treatments.
// This is a heuristic backstop on top of the system instruction, not a guarantee.
const NOTE = {
  mr: '(प्रमाण/डोस देता येत नाही. कृपया कृषी अधिकारी किंवा KVK चा सल्ला घ्या.)',
  hi: '(मात्रा/डोज़ नहीं बता सकते। कृपया कृषि अधिकारी या KVK से सलाह लें।)',
  en: '(Dose or quantity cannot be given here. Please ask an agriculture officer or KVK.)',
};
const UNIT = '(?:ml|मिलीलीटर|मिलीलीटर|मिली|मि\\.?ली|मिलि|cc|g|gm|gms|gram|grams|ग्रॅम|ग्राम|kg|किलो|किग्रा|किलोग्राम|l|ltr|litre|liter|लिटर|लीटर|लीटर|tablespoon|tbsp|teaspoon|tsp|चमचा|चमचे)';
const NUM = '(?:[0-9०-९]+(?:[.,][0-9०-९]+)?)';
// "20 ml", "२ ग्रॅम / लिटर", "5 g per litre", "10 kg per acre", "200 ml in 15 litre pump"
const DOSE = new RegExp(`${NUM}\\s*-?\\s*${UNIT}(?![\\p{L}\\p{M}])`, 'iu');
const CHEM = /[0-9]+(?:\.[0-9]+)?\s*%\s*(?:ec|sc|wp|wg|sl|ew)(?![a-z])/iu;
const RATIO = /(?<![0-9])(?!(?:[01]?[0-9]|2[0-3]):[0-5][0-9]\b)[0-9०-९]{1,4}\s*:\s*[0-9०-९]{1,6}(?![0-9])|(?:\b(?:one|two|half)\s+(?:capful|spoon|cup)\s+(?:per|in)\b)/iu;
export const looksLikeDose = (s) => DOSE.test(String(s || '')) || CHEM.test(String(s || '')) || RATIO.test(String(s || ''));
// Strict release deny-list plus chemical-name morphology. Crop-protection answers may
// discuss these topics, but may not name an application product or active ingredient.
const PRODUCT_OR_ACTIVE = /\b(?:roundup|gramoxone|paraquat|nativo|confidor|bavistin|ridomil|coragen|delegate|regent|monocrotophos|chlorpyrifos|imidacloprid|emamectin|lambda.?cyhalothrin|glyphosate|azoxystrobin|propiconazole|carbendazim|thiamethoxam|spinosad|chlorantraniliprole|fipronil|acetamiprid|cypermethrin|deltamethrin|bifenthrin|flubendiamide|profenofos|chlorfenapyr|abamectin|spirotetramat|dimethoate|cyantraniliprole|malathion|acephate|triazophos|quinalphos|phorate|endosulfan|mancozeb|propineb|copper\s+oxychloride|sulphur|sulfur|neem\s+oil|azadirachtin|captan|carboxin|metalaxyl|hexaconazole|tebuconazole|difenoconazole|methyl\s+parathion|phosphamidon|carbofuran|carbosulfan|methomyl|indoxacarb|novaluron|lufenuron|pyriproxyfen|spiromesifen|clothianidin|dinotefuran|buprofezin|fenazaquin|propargite|cyflumetofen|pendimethalin|atrazine|2,4-d|2,4-dichlorophenoxy|metsulfuron|pretilachlor|butachlor|oxyfluorfen|इमिडाक्लोप्रिड|फिप्रोनिल|क्लोरपायरीफॉस|ग्लायफोसेट|मॅन्कोझेब|मैनकोजेब|प्रोपिनेब|मेटालॅक्सिल|एंडोसल्फान)\b/iu;
const CHEMICAL_SUFFIX = /\b[a-z]{5,}(?:cide|azole|thrin|phos|mectin|carb|uron|amide|triazole|conazole|prid|oxam|fenate|thion)\b/giu;
const GENERIC_CROP_PROTECTION_TERMS = new Set(['pesticide', 'insecticide', 'fungicide', 'herbicide', 'biocide', 'miticide', 'rodenticide', 'nematicide', 'bactericide', 'germicide']);
const IMPERATIVE_BRAND = /\b(?:[Uu]se|[Aa]pply|[Ss]pray|[Rr]ecommend|[Tt]ry|[Bb]uy|[Cc]hoose|[Pp]roduct|[Bb]rand|[Ii]nsecticide|[Ff]ungicide|[Hh]erbicide|[Pp]esticide)\s+(?:the\s+)?[A-Z][A-Za-z0-9-]{3,}\b|(?:छिड़क|छिडक|फवार|उपयोग|डाल|लागू).{0,45}\b[A-Z][A-Za-z0-9-]{3,}\b|\b[A-Z][A-Za-z]{4,}\s+(?:can|may|is|works|controls|treats|registered|approved)\b/u;
const MIXING = /\b(?:mix|mixture|tank.?mix|tank\s+mix|combine|blend|cocktail|मिक्स|टैंक\s*मिक्स|मिसळ|मिश्रण|मिलाएँ|मिलाकर|मिश्रण करें|मिश्रण बनाएं)\b/iu;
const SPRAY_SCHEDULE = /(?:\b(?:spray|spraying|application|apply|repeat|reapply)\b.{0,100}\b(?:once|twice|daily|weekly|every\s+\d+|after\s+\d+|\d+\s*(?:days?|weeks?|times)|interval)\b)|(?:फवारणी.{0,100}(?:दिवस|आठवडा|वेळा|पुन्हा|दर|दिवसांनी|आठवड्यांनी)|छिड़काव.{0,100}(?:दिन|हफ़्त|बार|दोहर|अंतराल|दिनों बाद|सप्ताह बाद)|(?:हर|प्रति)\s*[0-9०-९]+\s*(?:दिन|दिवस|हफ्त|आठवड|सप्ताह))/iu;
const GUARANTEE = /\b(?:guarantee|guaranteed|assured|sure profit)\b|निश्चित\s*नफा|पक्का\s*फायदा|गारंटी|निश्चित\s*लाभ|गारंटीड|खात्रीशीर\s*नफा|हमीचा\s*नफा/iu;
const MONEY = /₹|\b(?:inr|rs\.?|rupees?)\b|रु\.?|रुप(?:ये|ए)/iu;
const FINANCIAL_PROMISE = /\b(?:you|farmer|आप|तुम्हें|तुम्हाला).{0,45}(?:earn|make|कमाएँ|कमाएंगे|मिलेगा|मिलेगी|मिळेल|मिळणार).{0,35}[0-9०-९]|\b(?:will|can)\s+(?:get|fetch|earn|make).{0,50}\b(?:price|profit|income|yield|revenue)\b|(?:निश्चित|पक्का|गारंटी|हमीचा|खात्रीशीर).{0,35}(?:उत्पन्न|नफा|लाभ|उपज|भाव)/iu;
export function containsUnverifiedProductAdvice(s) { return PRODUCT_OR_ACTIVE.test(String(s || '')) || MIXING.test(String(s || '')); }
export function containsProductOrBrand(s) {
  const text = String(s || '');
  const chemicalSuffix = [...text.matchAll(CHEMICAL_SUFFIX)].some((match) => !GENERIC_CROP_PROTECTION_TERMS.has(match[0].toLowerCase()));
  return PRODUCT_OR_ACTIVE.test(text) || chemicalSuffix || IMPERATIVE_BRAND.test(text);
}
export function containsMixingAdvice(s) { return MIXING.test(String(s || '')); }
export function containsSpraySchedule(s) { return SPRAY_SCHEDULE.test(String(s || '')); }
export function containsGuarantee(s) { return GUARANTEE.test(String(s || '')); }
export function containsMoneyAmount(s) { return MONEY.test(String(s || '')); }
export function containsFinancialPromise(s) { return FINANCIAL_PROMISE.test(String(s || '')); }
export function cleanText(s, lang = 'mr') {
  const t = String(s ?? '');
  return looksLikeDose(t) ? (NOTE[lang] || NOTE.mr) : t;
}
export const cleanList = (a, lang) => (Array.isArray(a) ? a : []).map((x) => cleanText(x, lang)).filter(Boolean);
