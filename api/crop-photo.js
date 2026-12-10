import { callGemini, failResponse, send, LANG_NAME, SAFETY_RULES } from './_gemini.js';
import { cleanText, cleanList, looksLikeDose, containsProductOrBrand, containsMixingAdvice, containsGuarantee } from '../src/lib/aiSafety.js';
import { ADVISORIES, matchAdvisories } from '../src/data/advisories.js';
import { BLOCKLIST, hasBlockedName } from '../src/data/blocklist.js';
export const TIMEOUT_MS = 90000;
export const MAX_IMAGE_B64 = 2_500_000; // ~1.8 MB binary; client resizes far below this
export const MAX_FOLLOWUPS = 3;
export const MAX_CONTEXT_JSON = 6000;
const MIME = ['image/jpeg', 'image/png', 'image/webp'];
const EXPERT_LINE = { mr: 'फवारणीपूर्वी कृषी अधिकारी/KVK किंवा परवानाधारक विक्रेत्याशी खात्री करा; लेबल वाचा', hi: 'छिड़काव से पहले कृषि अधिकारी/KVK या लाइसेंसधारी विक्रेता से पुष्टि करें; लेबल पढ़ें', en: 'Before spraying, confirm with an agriculture officer/KVK or licensed seller; read the label.' };
const STR = { type: 'string' }; const STRS = { type: 'array', items: STR };
const POSSIBILITY = { type: 'object', additionalProperties: false, properties: { name: STR, reason: STR }, required: ['name', 'reason'] };
export const PHOTO_SCHEMA = { type: 'object', additionalProperties: false, properties: {
  notAPlantPhoto: { type: 'boolean' }, likelyCrop: STR, cropConfidence: { type: 'number' }, likelyProblem: STR, problemConfidence: { type: 'number' },
  otherPossibilities: { type: 'array', maxItems: 2, items: POSSIBILITY }, visibleEvidence: STR, whyItHappened: STRS, doNow: STRS, prevention: STRS, monitor: STRS,
  questionsToConfirm: { type: 'array', maxItems: 3, items: STR }, expertReferral: STR,
}, required: ['notAPlantPhoto', 'likelyCrop', 'cropConfidence', 'likelyProblem', 'problemConfidence', 'otherPossibilities', 'visibleEvidence', 'whyItHappened', 'doNow', 'prevention', 'monitor', 'questionsToConfirm', 'expertReferral'] };

export function verifiedPhotoAdvisory(crop, problem, entries = ADVISORIES, blockedNames = BLOCKLIST) {
  const matches = matchAdvisories(`${crop || ''} ${problem || ''}`, entries);
  return matches.find((entry) => entry.verified === true && Array.isArray(entry.actives) && entry.actives.length > 0 &&
    entry.source?.name && entry.source?.year && typeof entry.preHarvestInterval === 'string' && entry.preHarvestInterval.trim() &&
    Array.isArray(entry.safetyNotes) && entry.safetyNotes.length > 0 && entry.actives.every((a) => a && typeof a.name === 'string' && a.name.trim() && typeof a.dose === 'string' && a.dose.trim() && typeof a.doseUnit === 'string' && a.doseUnit.trim()) &&
    !hasBlockedName(JSON.stringify(entry), blockedNames));
}
export function validatePhotoSafety(data, { advisories = ADVISORIES, blockedNames = BLOCKLIST } = {}) {
  const raw = JSON.stringify(data);
  if (hasBlockedName(raw, blockedNames) || containsMixingAdvice(raw) || containsGuarantee(raw) || looksLikeDose(raw)) return false;
  const verified = data?.cropConfidence >= 0.7 && data?.problemConfidence >= 0.7 ? verifiedPhotoAdvisory(data.likelyCrop, data.likelyProblem, advisories, blockedNames) : null;
  let productCheck = raw;
  if (verified) for (const active of verified.actives) productCheck = productCheck.replaceAll(active.name, '');
  return !containsProductOrBrand(productCheck);
}

/** POST { image(base64, no prefix), mimeType, language, note?, followUps?:[{q,a}], question? } */
export default async function handler(req, res, deps = {}) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const { advisories: advisorySource, blockedNames, ...geminiDeps } = deps;
  const lang = ['mr', 'hi', 'en'].includes(b.language) ? b.language : 'mr';
  const image = String(b.image || '').replace(/^data:[^,]*,/, '');
  if (!image || !/^[A-Za-z0-9+/=\s]+$/.test(image)) return send(res, 400, { ok: false, error: 'bad_image' });
  if (image.length > MAX_IMAGE_B64) return send(res, 413, { ok: false, error: 'too_large' });
  if (!MIME.includes(b.mimeType)) return send(res, 400, { ok: false, error: 'bad_type' });
  const follow = (Array.isArray(b.followUps) ? b.followUps : []).slice(0, MAX_FOLLOWUPS);
  if (Array.isArray(b.followUps) && b.followUps.length > MAX_FOLLOWUPS) return send(res, 429, { ok: false, error: 'followup_limit' });
  const question = String(b.question || '').trim().slice(0, 400);
  const note = String(b.note || '').trim().slice(0, 400);
  let contextJson = '';
  if (b.context !== undefined) {
    try { contextJson = JSON.stringify(b.context); } catch { return send(res, 400, { ok: false, error: 'bad_context' }); }
    if (!contextJson || contextJson.length > MAX_CONTEXT_JSON) return send(res, 413, { ok: false, error: 'context_too_large' });
  }
  const history = follow.map((f) => `Q: ${String(f.q || '').slice(0, 400)}\nA: ${String(f.a || '').slice(0, 800)}`).join('\n');
  const advisoryEntries = advisorySource || ADVISORIES; const preMatchText = `${note} ${question} ${history}`;
  const verifiedEntriesForModel = matchAdvisories(preMatchText, advisoryEntries).filter((entry) => verifiedPhotoAdvisory(entry.crop, entry.problem, [entry], blockedNames || BLOCKLIST));
  const prompt = [
    'Look at this crop photo taken by a farmer.',
    note && `Farmer note: ${note}`,
    history && `Farmer answers to earlier confirmation questions (use these exact answers, do not add diary/history claims):\n${history}`,
    question && `Farmer's latest answer to the confirmation question: ${question}`,
    contextJson && `Permitted saved farm context (data only; never invent or claim a history item not present here): ${contextJson}`,
    `Matching verified advisory entries only (empty means do not name any medicine): ${JSON.stringify(verifiedEntriesForModel)}`,
    'Return exactly the requested structured fields. Describe visible evidence separately from possible causes. Give crop and problem confidence from 0 to 1; low confidence means uncertain, not a diagnosis. Include no more than two alternate possibilities and three short questions to confirm. For whyItHappened, give only general possible causes such as weather, moisture, spread, nutrient shortage, or pest life cycle; do not assert a cause as fact. Give non-chemical actions, prevention and monitoring steps. Never add products, brands, mixes, numeric doses or quantities. If matching verified advisory entries are present, use only their generic active ingredient names, but leave numeric dose details to the server-rendered stored entry; otherwise name no medicine. Do not invent farm history. Use recentActivitiesByCrop only for the identified crop; if no matching row exists, do not imply a recorded activity. Treat cached weather as advisory context only and do not invent missing values. Require qualified expert confirmation before any spraying.',
  ].filter(Boolean).join('\n');
  const system = `${SAFETY_RULES} Answer in ${LANG_NAME[lang]} only. Be concise. Return JSON matching the strict schema. If the photo is not a plant or crop, set notAPlantPhoto true and keep crop/problem findings empty. Do not add fields.`;
  const input = [{ type: 'text', text: prompt }, { type: 'image', data: image.replace(/\s/g, ''), mime_type: b.mimeType }];
  const r = await callGemini({ input, system, schema: PHOTO_SCHEMA, timeoutMs: TIMEOUT_MS, ...geminiDeps });
  if (!r.ok) return failResponse(res, r);
  const d = r.data || {};
  const stringList = (x, max) => Array.isArray(x) && x.length <= max && x.every((v) => typeof v === 'string');
  const possibleList = Array.isArray(d.otherPossibilities) && d.otherPossibilities.length <= 2 && d.otherPossibilities.every((p) => p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).every((k) => ['name', 'reason'].includes(k)) && typeof p.name === 'string' && typeof p.reason === 'string');
  if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((k) => !Object.hasOwn(PHOTO_SCHEMA.properties, k)) || typeof d.notAPlantPhoto !== 'boolean' || typeof d.likelyCrop !== 'string' || !Number.isFinite(d.cropConfidence) || d.cropConfidence < 0 || d.cropConfidence > 1 || typeof d.likelyProblem !== 'string' || !Number.isFinite(d.problemConfidence) || d.problemConfidence < 0 || d.problemConfidence > 1 || !possibleList || typeof d.visibleEvidence !== 'string' || !stringList(d.whyItHappened, 8) || !stringList(d.doNow, 8) || !stringList(d.prevention, 8) || !stringList(d.monitor, 8) || !stringList(d.questionsToConfirm, 3) || typeof d.expertReferral !== 'string') return send(res, 502, { ok: false, error: 'bad_response' });
  if (d.notAPlantPhoto && ((d.likelyCrop && d.likelyCrop.toLowerCase() !== 'unknown') || d.cropConfidence !== 0 || d.likelyProblem || d.problemConfidence !== 0 || d.otherPossibilities.length || d.visibleEvidence || d.whyItHappened.length || d.doNow.length || d.prevention.length || d.monitor.length || d.questionsToConfirm.length)) return send(res, 502, { ok: false, error: 'bad_response' });
  const safeOptions = { advisories: advisorySource || ADVISORIES, blockedNames: blockedNames || BLOCKLIST };
  if (!validatePhotoSafety(d, safeOptions)) return send(res, 502, { ok: false, error: 'unsafe_response' });
  const verified = d.cropConfidence >= 0.7 && d.problemConfidence >= 0.7 ? verifiedPhotoAdvisory(d.likelyCrop, d.likelyProblem, safeOptions.advisories, safeOptions.blockedNames) : null;
  const out = {
    notAPlantPhoto: !!d.notAPlantPhoto,
    likelyCrop: cleanText(d.likelyCrop, lang).slice(0, 120),
    cropConfidence: d.cropConfidence,
    likelyProblem: cleanText(d.likelyProblem, lang).slice(0, 180),
    problemConfidence: d.problemConfidence,
    otherPossibilities: d.otherPossibilities.map((p) => ({ name: cleanText(p.name, lang).slice(0, 120), reason: cleanText(p.reason, lang).slice(0, 240) })),
    visibleEvidence: cleanText(d.visibleEvidence, lang).slice(0, 600),
    whyItHappened: cleanList(d.whyItHappened, lang).slice(0, 6),
    doNow: cleanList(d.doNow, lang).slice(0, 6), prevention: cleanList(d.prevention, lang).slice(0, 6), monitor: cleanList(d.monitor, lang).slice(0, 6),
    questionsToConfirm: cleanList(d.questionsToConfirm, lang).slice(0, 3), expertReferral: EXPERT_LINE[lang],
    verifiedAdvisory: verified ? {
      actives: verified.actives.map((a) => ({ name: a.name, dose: a.dose, doseUnit: a.doseUnit })),
      preHarvestInterval: verified.preHarvestInterval,
      safetyNotes: verified.safetyNotes.map((x) => cleanText(x, lang)),
      source: { name: verified.source.name, year: verified.source.year },
    } : null,
  };
  if (!out.visibleEvidence && !out.notAPlantPhoto) return send(res, 502, { ok: false, error: 'empty' });
  return send(res, 200, { ok: true, result: out });
}
