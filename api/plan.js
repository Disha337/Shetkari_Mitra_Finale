import { send } from './_gemini.js';

export const TIMEOUT_MS = 30000;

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
  const district = String(body.context?.district || '').trim(); const landArea = String(body.context?.landArea || '').trim();
  const soil = String(body.context?.soilType || '').trim(); const water = String(body.context?.waterAvailability || '').trim();
  const askDistrictArea = !district || !landArea;
  const askSoilWater = !soil || !water;
  const questions = {
    mr: ['तुमचा जिल्हा कोणता आणि कांदा लागवडीसाठी किती क्षेत्र आहे?', 'मातीचा प्रकार कोणता आणि पाणी किती उपलब्ध आहे?'],
    hi: ['आपका जिला कौन सा है और प्याज के लिए कितनी जमीन है?', 'मिट्टी का प्रकार क्या है और पानी कितना उपलब्ध है?'],
    en: ['Which district is your farm in, and how much land will you plant?', 'What is the soil type, and how much water is available?'],
  }[lang];
  const missingQuestion = answers.length === 0 ? (askDistrictArea ? questions[0] : askSoilWater ? questions[1] : null) : answers.length === 1 && askSoilWater ? questions[1] : null;
  const caveats = {
    mr: 'या अॅपमध्ये सध्या कांद्यासाठी पडताळलेला जिल्हानिहाय लागवड खर्च, उत्पादन किंवा चालू अधिकृत बाजारभाव उपलब्ध नाही. त्यामुळे खर्च, उत्पादन, किंमत किंवा उत्पन्नाचा अंदाज देत नाही. निर्णयापूर्वी स्थानिक कृषी अधिकारी किंवा KVK कडून खात्री करा.',
    hi: 'इस ऐप में अभी प्याज की जिला-स्तरीय सत्यापित लागत, उपज या वर्तमान आधिकारिक बाजार भाव उपलब्ध नहीं हैं। इसलिए लागत, उपज, कीमत या आमदनी का अनुमान नहीं दिया जा सकता। निर्णय से पहले स्थानीय कृषि अधिकारी या KVK से पुष्टि करें।',
    en: 'This app has no verified district-level onion cultivation cost, yield, or current official market price data. It cannot estimate cost, yield, price, or income. Confirm local crop suitability with an agriculture officer or KVK before deciding.',
  }[lang];
  return send(res, 200, { ok: true, crops: [], caveats, followUpQuestions: missingQuestion && answers.length < 2 ? [missingQuestion] : [] });
}
