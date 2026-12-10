import { callGemini, failResponse, send, LANG_NAME, SAFETY_RULES } from './_gemini.js';
import { cleanText } from '../src/lib/aiSafety.js';
export const TIMEOUT_MS = 60000;
const SCHEMA = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] };

/** POST { text, language } -> { ok:true, answer } | { ok:false, error } */
export default async function handler(req, res, deps = {}) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const text = String(body.text || '').trim().slice(0, 600);
  const lang = ['mr', 'hi', 'en'].includes(body.language) ? body.language : 'mr';
  if (!text) return send(res, 400, { ok: false, error: 'empty' });
  const system = `${SAFETY_RULES} Answer in ${LANG_NAME[lang]} only, in at most 4 short sentences. Return JSON {"answer": string}.`;
  const r = await callGemini({ input: text, system, schema: SCHEMA, timeoutMs: TIMEOUT_MS, ...deps });
  if (!r.ok) return failResponse(res, r);
  if (!r.data || typeof r.data !== 'object' || Array.isArray(r.data) || typeof r.data.answer !== 'string') return send(res, 502, { ok: false, error: 'bad_response' });
  const answer = cleanText(r.data?.answer, lang).slice(0, 1200).trim();
  if (!answer) return send(res, 502, { ok: false, error: 'empty' });
  return send(res, 200, { ok: true, answer });
}
