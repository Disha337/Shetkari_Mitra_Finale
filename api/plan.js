import { send } from './_gemini.js';

export const TIMEOUT_MS = 30000;

const ONION_ICAR_SOURCE = {
  name: 'ICAR, Directorate of Knowledge Management in Agriculture', year: 2022,
  url: 'https://icar.gov.in/en/node/18537',
};
const ONION_SOIL_SOURCE = {
  name: 'ICAR Rabi Agro-Advisory for Farmers 2021–22', year: 2022,
  url: 'https://www.icar.gov.in/sites/default/files/2022-09/Rabi-Agro-Advisory-2021-22_0.pdf#page=162',
};
const HECTARES_PER_ACRE = 0.40468564224;
const MH_DISTRICT = /maharashtra|पुणे|pune|नाशिक|nashik|ahmednagar|अहमदनगर|अहिल्यानगर|solapur|सोलापूर|dhule|धुळे|jalgaon|जळगाव|satara|सातारा|sangli|सांगली|kolhapur|कोल्हापूर|aurangabad|छत्रपती संभाजीनगर|nagpur|नागपूर|amravati|अमरावती|akola|अकोला|baramati|बारामती|beed|बीड|latur|लातूर|parbhani|परभणी|hingoli|हिंगोली|nanded|नांदेड|wardha|वर्धा|yavatmal|यवतमाळ|buldhana|बुलढाणा|washim|वाशिम|gondia|गोंदिया|bhandara|भंडारा|chandrapur|चंद्रपूर|gadchiroli|गडचिरोली|palghar|पालघर|thane|ठाणे|raigad|रायगड|ratnagiri|रत्नागिरी|sindhudurg|सिंधुदुर्ग|mumbai|मुंबई/iu;

/** Convert the cited official yield range and calculate revenue only with a real supplied market quote. */
export function buildOnionEvidence({ district, season, landAreaAcres, marketQuote = null, language = 'mr' }) {
  const seasonName = String(season || '').toLowerCase();
  const isMaharashtra = Boolean(district && MH_DISTRICT.test(String(district)));
  const isRabi = /rabi|रब्बी/u.test(seasonName);
  if (!isMaharashtra || !isRabi) return null;
  const tonnesPerHa = { min: 30, max: 32 };
  const yieldPerAcre = {
    min: Number((tonnesPerHa.min * HECTARES_PER_ACRE).toFixed(2)),
    max: Number((tonnesPerHa.max * HECTARES_PER_ACRE).toFixed(2)),
  };
  const ageMs = marketQuote ? Date.now() - Date.parse(marketQuote.asOf) : Infinity;
  const quoteIsCurrent = marketQuote && Number.isFinite(marketQuote.pricePerQuintal)
    && marketQuote.pricePerQuintal > 0 && marketQuote.source?.name && marketQuote.source?.url
    && Number.isFinite(Date.parse(marketQuote.asOf)) && ageMs >= 0 && ageMs <= 7 * 86400000;
  const grossRevenue = quoteIsCurrent && Number.isFinite(landAreaAcres) && landAreaAcres > 0
    ? { min: Math.round(tonnesPerHa.min * HECTARES_PER_ACRE * 10 * marketQuote.pricePerQuintal * landAreaAcres), max: Math.round(tonnesPerHa.max * HECTARES_PER_ACRE * 10 * marketQuote.pricePerQuintal * landAreaAcres), currency: 'INR' }
    : null;
  const copy = {
    en: { name: 'Onion (Bhima Lal, Rabi)', suitability: 'ICAR identifies Bhima Lal for Rabi cultivation in Maharashtra. District-level suitability still depends on local temperature, drainage, soil and irrigation; confirm with KVK.', soil: 'ICAR describes well-drained, deep, friable loam/alluvial soil with moisture-holding capacity and pH 6.0–7.5 as generally suitable for onion.', assumptions: 'This published benchmark is for Bhima Lal Rabi; actual farm yield depends on weather, crop management, soil and water.', risk: 'Local suitability and price vary by district, date and market quality.' },
    hi: { name: 'प्याज (भीमा लाल, रबी)', suitability: 'ICAR ने महाराष्ट्र में रबी के लिए भीमा लाल किस्म की पहचान की है। जिला-स्तरीय उपयुक्तता स्थानीय तापमान, जल-निकास, मिट्टी और सिंचाई पर निर्भर है; KVK से पुष्टि करें।', soil: 'ICAR के अनुसार अच्छी जल-निकासी वाली गहरी, भुरभुरी दोमट/जलोढ़ मिट्टी और नमी धारण क्षमता प्याज के लिए सामान्यतः उपयुक्त है; pH 6.0–7.5।', assumptions: 'यह प्रकाशित संदर्भ भीमा लाल रबी किस्म के लिए है; खेत की वास्तविक उपज मौसम, प्रबंधन, मिट्टी और पानी से बदलती है।', risk: 'स्थानीय उपयुक्तता और भाव जिला, तारीख और गुणवत्ता के अनुसार बदलते हैं।' },
    mr: { name: 'कांदा (भिमा लाल, रब्बी)', suitability: 'ICAR ने महाराष्ट्रातील रब्बी हंगामासाठी भिमा लाल वाणाची शिफारस केली आहे. जिल्हानिहाय योग्यता स्थानिक तापमान, निचरा, माती व पाण्यावर अवलंबून आहे; KVK कडून खात्री करा.', soil: 'ICAR नुसार चांगला निचरा असलेली खोल, भुसभुशीत पोयट्याची/गाळाची माती व ओलावा धरून ठेवणारी जमीन कांद्यास साधारण योग्य; pH 6.0–7.5.', assumptions: 'हा प्रकाशित दर्जा भिमा लाल रब्बी वाणासाठी आहे; प्रत्यक्ष उत्पादन हवामान, व्यवस्थापन, माती व पाण्यामुळे बदलते.', risk: 'स्थानिक योग्यता व भाव जिल्हा, तारीख आणि मालाच्या दर्जानुसार बदलतात.' },
  }[language] || null;
  return {
    cropId: 'onion', name: copy.name,
    suitability: copy.suitability,
    soilNote: copy.soil,
    yield: { tonnesPerHa, tonnesPerAcre: yieldPerAcre, variety: language === 'en' ? 'Bhima Lal' : language === 'hi' ? 'भीमा लाल' : 'भिमा लाल', season: language === 'hi' ? 'रबी' : language === 'mr' ? 'रब्बी' : 'Rabi', source: ONION_ICAR_SOURCE, asOf: '2022' },
    cost: null, costSource: null,
    marketPrice: quoteIsCurrent ? { pricePerQuintal: marketQuote.pricePerQuintal, source: marketQuote.source, asOf: marketQuote.asOf } : null,
    grossRevenue,
    missing: [
      language === 'en' ? 'No current verified district-level cultivation cost data is integrated.' : language === 'hi' ? 'जिला-स्तरीय सत्यापित खेती लागत उपलब्ध नहीं है।' : 'जिल्हानिहाय पडताळलेला लागवड खर्च उपलब्ध नाही.',
      ...(!quoteIsCurrent ? [language === 'en' ? 'No current verified mandi price is available, so gross revenue cannot be calculated.' : language === 'hi' ? 'आज का सत्यापित मंडी भाव उपलब्ध नहीं है; कुल बिक्री-मूल्य नहीं निकाला जा सकता।' : 'आजचा पडताळलेला बाजारभाव उपलब्ध नाही; एकूण विक्री-मूल्य मोजता येत नाही.'] : []),
      copy.assumptions,
    ],
    assumptions: [copy.assumptions],
    risks: [copy.risk],
    source: ONION_SOIL_SOURCE,
  };
}

export default async function handler(req, res, deps = {}) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 600) : '';
  const lang = ['mr', 'hi', 'en'].includes(body.language) ? body.language : 'mr';
  let contextJson = '';
  try { contextJson = JSON.stringify(body.context ?? {}); } catch { return send(res, 400, { ok: false, error: 'context' }); }
  if (contextJson.length > 9000) return send(res, 413, { ok: false, error: 'context_too_large' });
  if (!text) return send(res, 400, { ok: false, error: 'empty' });
  const answers = Array.isArray(body.context?.followUpAnswers) ? body.context.followUpAnswers : [];
  const suppliedDetails = answers.map((item) => String(item?.answer || '')).join(' ');
  const plannedDate = String(body.context?.proposedSowingDate || '').match(/^\d{4}-(\d{2})-\d{2}$/);
  const plannedMonth = plannedDate ? Number(plannedDate[1]) : null;
  const effectiveSeason = plannedMonth ? ([6, 7, 8, 9, 10].includes(plannedMonth) ? 'kharif' : [11, 12, 1, 2].includes(plannedMonth) ? 'rabi' : 'summer') : body.context?.season || '';
  const district = String(body.context?.district || body.context?.location || suppliedDetails || '').trim();
  const areaMatch = suppliedDetails.match(/[0-9०-९]+(?:[.,][0-9०-९]+)?\s*(?:acres?|एकर|एकड़)/iu);
  const landArea = String(body.context?.landArea || areaMatch?.[0] || '').trim();
  const soil = String(body.context?.soilType || '').trim(); const water = String(body.context?.waterAvailability || '').trim();
  const askDistrictArea = !district || !landArea;
  const askSoilWater = !soil || !water;
  const questions = {
    mr: ['तुमचा जिल्हा कोणता आणि कांदा लागवडीसाठी किती क्षेत्र आहे?', 'मातीचा प्रकार कोणता आणि पाणी किती उपलब्ध आहे?'],
    hi: ['आपका जिला कौन सा है और प्याज के लिए कितनी जमीन है?', 'मिट्टी का प्रकार क्या है और पानी कितना उपलब्ध है?'],
    en: ['Which district is your farm in, and how much land will you plant?', 'What is the soil type, and how much water is available?'],
  }[lang];
  const missingQuestion = answers.length === 0 ? (askDistrictArea ? questions[0] : askSoilWater ? questions[1] : null) : answers.length === 1 && askSoilWater ? questions[1] : null;
  const asksOnion = /onion|कांद|प्याज|kanda|kandy/iu.test(text);
  const evidence = asksOnion ? buildOnionEvidence({ district, season: effectiveSeason, landAreaAcres: Number.parseFloat(landArea), language: lang }) : null;
  const crop = evidence ? { ...evidence, cropId: evidence.cropId } : null;
  const caveats = {
    mr: 'फक्त ICAR चा 2022 मधील भिमा लाल रब्बी वाणाचा प्रकाशित उत्पादन-दर्जा उपलब्ध आहे. खर्च व आजचा पडताळलेला बाजारभाव या प्रणालीत उपलब्ध नाही; म्हणून एकरी खर्च किंवा एकूण विक्री-मूल्य मोजलेले नाही. हा स्थानिक उत्पादनाचा अंदाज नाही. जिल्हानिहाय योग्यता KVK कडून तपासा.',
    hi: 'केवल ICAR का 2022 में प्रकाशित भीमा लाल रबी किस्म का उपज संदर्भ उपलब्ध है। सत्यापित लागत और आज का मंडी भाव इस प्रणाली में उपलब्ध नहीं हैं; इसलिए लागत या कुल बिक्री-मूल्य नहीं निकाला गया। यह खेत की उपज का पूर्वानुमान नहीं है। जिला-स्तरीय उपयुक्तता KVK से जाँचें।',
    en: 'Only ICAR’s 2022 published yield benchmark for the Bhima Lal Rabi variety is available. Verified cultivation cost and a current mandi quote are not integrated, so cost and gross revenue are not calculated. This is not a farm-specific yield forecast. Confirm district suitability with KVK.',
  }[lang];
  const unavailable = crop ? crop.missing : {
    mr: asksOnion ? ['या ठिकाण/हंगामासाठी कांद्याची पडताळलेली योग्यता उपलब्ध नाही.', 'विश्वसनीय खर्च, उत्पादन, आजचा बाजारभाव किंवा एकूण विक्री-मूल्य मोजता येत नाही.'] : ['या आवृत्तीत फक्त एका कांदा वाणाचा आणि हंगामाचा पडताळलेला संदर्भ आहे; इतर पिकांची शिफारस करता येत नाही.', 'पिकानुसार खर्च, उत्पादन, आजचा बाजारभाव किंवा एकूण विक्री-मूल्य मोजता येत नाही.'],
    hi: asksOnion ? ['इस स्थान/मौसम के लिए प्याज की सत्यापित उपयुक्तता उपलब्ध नहीं है।', 'विश्वसनीय लागत, उपज, आज का मंडी भाव या कुल बिक्री-मूल्य नहीं निकाला जा सकता।'] : ['इस संस्करण में केवल एक प्याज किस्म और मौसम का सत्यापित संदर्भ है; अन्य फसलों की सिफारिश नहीं की जा सकती।', 'फसल-विशिष्ट लागत, उपज, आज का मंडी भाव या कुल बिक्री-मूल्य नहीं निकाला जा सकता।'],
    en: asksOnion ? ['Verified onion suitability data is unavailable for this location/season.', 'Reliable cost, yield, current mandi price and gross revenue cannot be calculated.'] : ['This release has a verified benchmark only for one onion variety and season; it cannot recommend other crops.', 'Reliable crop-specific cost, yield, current mandi price and gross revenue cannot be calculated.'],
  }[lang];
  return send(res, 200, { ok: true, crops: crop ? [crop] : [], caveats, followUpQuestions: missingQuestion && answers.length < 2 ? [missingQuestion] : [], unavailable });
}
