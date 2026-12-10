/**
 * Question controller (no React). Rule-based flow first; Gemini only when the flow has nothing to say.
 * Guards: empty text is ignored; while one submission is running further ones are ignored (no double submit).
 * Nothing here ever auto-submits: callers decide when to call submit().
 */
import { AI_OFF } from './ai.js';
import { parse } from './parser.js';
import { todayISO } from './dateUtils.js';
import { detectWeatherWorkQuestion, fallbackWeatherWorkAnswer } from './weatherWork.js';
export function createAssistant({ flow, ai, getLang = () => 'mr', getWeatherForecast }) {
  let busy = false;
  return {
    get busy() { return busy; },
    async submit(raw, { conf = 1, onAiStart } = {}) {
      const text = String(raw ?? '').trim();
      if (!text) return { ignored: 'empty' };
      if (busy) return { ignored: 'busy' };
      busy = true;
      try {
        const weatherWork = detectWeatherWorkQuestion(text);
        if (weatherWork) {
          onAiStart?.();
          const context = await getWeatherForecast?.(weatherWork);
          if (!context?.ok && !context?.forecast) return { source: 'weather-unavailable', reason: context?.reason || 'location' };
          const lang = getLang();
          const weatherMeta = context.metadata || null;
          if (context.ok && context.forecast?.two_hour_steps?.length) {
            const result = await ai.askWeather(text, context.forecast, lang);
            if (result.ok) return { source: 'weather-ai', reply: [result.answer, result.followUpQuestion].filter(Boolean).join(' '), weatherMeta };
          }
          return { source: 'weather-fallback', reply: fallbackWeatherWorkAnswer(context.forecast, lang), weatherMeta };
        }
        const intent = parse(text, todayISO()).intent;
        // History, activity capture and weather remain deterministic. General crop/practice questions use Gemini first.
        const explicitHistory = /\b(?:when did i|when was|what did i|what .+ did i|did i (?:water|apply|spray|sow|harvest)|last time|latest)\b/i.test(text)
          || /मैंने.*(?:कब|क्या|कौन|किस).*(?:किया|डाला|दिया|दी|की|बोया)/u.test(text);
        const generalQuestion = /[?？]/u.test(text) && !['recall', 'weather', 'entry'].includes(intent) && !explicitHistory;
        if (conf >= 0.6 && (['crop_question', 'practice_question'].includes(intent) || generalQuestion)) {
          onAiStart?.();
          const answer = await ai.ask(text, getLang());
          if (answer.ok) return { reply: answer.answer, awaiting: null, card: null, source: 'ai' };
          if (!AI_OFF.includes(answer.error)) return { reply: null, awaiting: null, card: null, source: 'ai-failed', error: answer.error };
          const fallback = flow.handle(text, conf);
          return { ...fallback, source: 'rule-fallback', aiOff: true };
        }
        const r = flow.handle(text, conf);
        if (!r.unknown) return { ...r, source: 'rule' };
        onAiStart?.();
        const a = await ai.ask(text, getLang());
        if (a.ok) return { reply: a.answer, awaiting: null, card: null, source: 'ai' };
        if (AI_OFF.includes(a.error)) return { ...r, source: 'rule-fallback', aiOff: true };
        return { reply: null, awaiting: null, card: null, source: 'ai-failed', error: a.error };
      } finally { busy = false; }
    },
  };
}
