import { cleanText } from './aiSafety.js';
export const TIMEOUT = { ask: 60000, plan: 30000, photo: 90000 };
// Errors that mean "the AI service is simply not there" (no key / static hosting): show a calm note, not a failure.
export const AI_OFF = ['no_key', 'http404', 'http405'];
export function createAI({ fetchImpl = (...a) => globalThis.fetch(...a), online = () => globalThis.navigator?.onLine !== false } = {}) {
  const active = new Map();
  async function post(path, body, ms) {
    if (!online()) return { ok: false, error: 'offline' };
    const ctl = new AbortController(); const id = `${path}:${Date.now()}:${Math.random()}`; active.set(id, ctl); const tm = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetchImpl(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
      let j = null; try { j = await r.json(); } catch { /* invalid or empty response */ }
      if (r.ok && j?.ok) return j;
      if (r.ok && !j) return { ok: false, error: 'invalid_response' };
      return { ok: false, error: j?.error && r.status !== 404 ? j.error : `http${r.status}` };
    } catch (e) { return { ok: false, error: e?.name === 'AbortError' ? (ctl.signal.reason === 'cancelled' ? 'cancelled' : 'timeout') : 'network' }; } finally { clearTimeout(tm); active.delete(id); }
  }
  return {
    async ask(text, lang, context) {
      const j = await post('/api/parse', { text, language: lang, ...(context ? { context } : {}) }, TIMEOUT.ask);
      if (!j.ok) return j;
      if (typeof j.answer !== 'string') return { ok: false, error: 'invalid_response' };
      if (!j.answer.trim() && !j.followUpQuestion) return { ok: false, error: 'empty' };
      return { ok: true, answer: cleanText(j.answer, lang), ...(j.structuredAnswer ? { structuredAnswer: j.structuredAnswer, followUps: j.structuredAnswer.followUps || [] } : {}), ...(j.followUpQuestion ? { followUpQuestion: j.followUpQuestion } : {}), ...(j.advisoryNote ? { advisoryNote: j.advisoryNote } : {}), ...(j.registrationNote ? { registrationNote: j.registrationNote } : {}) };
    },
    async askWeather(text, forecast, lang, context) {
      const j = await post('/api/weather-answer', { text, forecast, language: lang, ...(context ? { context } : {}) }, TIMEOUT.ask);
      return j.ok ? { ok: true, answer: cleanText(j.answer, lang), followUpQuestion: j.followUpQuestion } : j;
    },
    async plan(text, context, lang, planning) {
      const j = await post('/api/plan', { text, context, language: lang, waterSituation: planning.waterSituation, goal: planning.goal }, TIMEOUT.plan);
      return j.ok ? { ok: true, crops: j.crops, caveats: j.caveats, followUpQuestions: j.followUpQuestions, unavailable: j.unavailable } : j;
    },
    async photo(payload) { return post('/api/crop-photo', payload, TIMEOUT.photo); },
    cancelAll() { for (const ctl of active.values()) ctl.abort('cancelled'); },
  };
}
