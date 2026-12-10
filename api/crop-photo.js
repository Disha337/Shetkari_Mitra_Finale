import { callGemini, failResponse, send, LANG_NAME, SAFETY_RULES } from './_gemini.js';
import { cleanText, cleanList } from '../src/lib/aiSafety.js';
export const TIMEOUT_MS = 90000;
export const MAX_IMAGE_B64 = 2_500_000; // ~1.8 MB binary; client resizes far below this
export const MAX_FOLLOWUPS = 3;
const MIME = ['image/jpeg', 'image/png', 'image/webp'];
const EXPERT_LINE = { mr: 'फवारणीपूर्वी कृषी अधिकारी/KVK किंवा परवानाधारक विक्रेत्याशी खात्री करा; लेबल वाचा', hi: 'छिड़काव से पहले कृषि अधिकारी/KVK या लाइसेंसधारी विक्रेता से पुष्टि करें; लेबल पढ़ें', en: 'Before spraying, confirm with an agriculture officer/KVK or licensed seller; read the label.' };
const STR = { type: 'string' }; const ARR = { type: 'array', items: STR };
const SCHEMA = { type: 'object', properties: { notAPlantPhoto: { type: 'boolean' }, likelyCrop: STR, cropConfidence: { type: 'number' }, problemConfidence: { type: 'number' }, observations: ARR, possibleExplanations: ARR, uncertainty: STR, safeNextSteps: ARR, productTypes: ARR, expertConfirmation: STR, referral: STR },
  required: ['notAPlantPhoto', 'likelyCrop', 'cropConfidence', 'problemConfidence', 'observations', 'possibleExplanations', 'uncertainty', 'safeNextSteps', 'productTypes', 'expertConfirmation', 'referral'] };

/** POST { image(base64, no prefix), mimeType, language, note?, followUps?:[{q,a}], question? } */
export default async function handler(req, res, deps = {}) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const lang = ['mr', 'hi', 'en'].includes(b.language) ? b.language : 'mr';
  const image = String(b.image || '').replace(/^data:[^,]*,/, '');
  if (!image || !/^[A-Za-z0-9+/=\s]+$/.test(image)) return send(res, 400, { ok: false, error: 'bad_image' });
  if (image.length > MAX_IMAGE_B64) return send(res, 413, { ok: false, error: 'too_large' });
  if (!MIME.includes(b.mimeType)) return send(res, 400, { ok: false, error: 'bad_type' });
  const follow = (Array.isArray(b.followUps) ? b.followUps : []).slice(0, MAX_FOLLOWUPS);
  if (Array.isArray(b.followUps) && b.followUps.length > MAX_FOLLOWUPS) return send(res, 429, { ok: false, error: 'followup_limit' });
  const question = String(b.question || '').trim().slice(0, 400);
  const note = String(b.note || '').trim().slice(0, 400);
  const history = follow.map((f) => `Q: ${String(f.q || '').slice(0, 400)}\nA: ${String(f.a || '').slice(0, 800)}`).join('\n');
  const prompt = [
    'Look at this crop photo taken by a farmer.',
    note && `Farmer note: ${note}`,
    history && `Earlier follow-ups:\n${history}`,
    question && `Follow-up question: ${question}`,
    'Describe only visible evidence. Give a likely crop and crop confidence from 0 to 1, or unknown with confidence 0. Give confidence from 0 to 1 in the leading possible problem explanation; explanations are not a diagnosis. Give non-chemical next steps first. Include general product types only if both crop and problem confidence are at least 0.7; otherwise use an empty list. Never give quantities, mixing, schedules or brands. Require confirmation from a qualified agriculture expert before spraying.',
  ].filter(Boolean).join('\n');
  const system = `${SAFETY_RULES} Answer in ${LANG_NAME[lang]} only. Be short. Return JSON matching the schema. If the photo is not a plant or crop, set notAPlantPhoto true.`;
  const input = [{ type: 'text', text: prompt }, { type: 'image', data: image.replace(/\s/g, ''), mime_type: b.mimeType }];
  const r = await callGemini({ input, system, schema: SCHEMA, timeoutMs: TIMEOUT_MS, ...deps });
  if (!r.ok) return failResponse(res, r);
  const d = r.data || {};
  if (typeof d !== 'object' || Array.isArray(d) || typeof d.notAPlantPhoto !== 'boolean' || !Array.isArray(d.observations) || !Array.isArray(d.possibleExplanations) || !Array.isArray(d.safeNextSteps) || !Array.isArray(d.productTypes) || typeof d.likelyCrop !== 'string' || typeof d.cropConfidence !== 'number' || typeof d.problemConfidence !== 'number' || typeof d.expertConfirmation !== 'string') return send(res, 502, { ok: false, error: 'bad_response' });
  const out = {
    notAPlantPhoto: !!d.notAPlantPhoto,
    likelyCrop: cleanText(d.likelyCrop, lang).slice(0, 120),
    cropConfidence: Math.max(0, Math.min(1, d.cropConfidence)),
    problemConfidence: Math.max(0, Math.min(1, d.problemConfidence)),
    observations: cleanList(d.observations, lang).slice(0, 6),
    possibleExplanations: cleanList(d.possibleExplanations, lang).slice(0, 5),
    uncertainty: cleanText(d.uncertainty, lang).slice(0, 500),
    safeNextSteps: cleanList(d.safeNextSteps, lang).slice(0, 6),
    // Keep product suggestions optional and deliberately brief. Never show one for an uncertain identification.
    productTypes: d.cropConfidence >= 0.7 && d.problemConfidence >= 0.7 && d.likelyCrop.toLowerCase() !== 'unknown' ? cleanList(d.productTypes, lang).slice(0, 2) : [],
    expertConfirmation: EXPERT_LINE[lang],
    referral: cleanText(d.referral, lang).slice(0, 500),
  };
  if (!out.observations.length && !out.notAPlantPhoto) return send(res, 502, { ok: false, error: 'empty' });
  return send(res, 200, { ok: true, result: out });
}
