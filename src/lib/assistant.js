/**
 * Question controller (no React). Rule-based flow first; Gemini only when the flow has nothing to say.
 * Guards: empty text is ignored; while one submission is running further ones are ignored (no double submit).
 * Nothing here ever auto-submits: callers decide when to call submit().
 */
import { AI_OFF } from './ai.js';
import { parse, parseConfirmation } from './parser.js';
import { todayISO } from './dateUtils.js';
import { detectWeatherWorkQuestion, fallbackWeatherWorkAnswer } from './weatherWork.js';
import { detectCropPlanningQuestion, cropIdFromName } from './cropPlanning.js';
import { isNewFinancialStatement, parseLedgerText } from './financeParser.js';
function relevantCropContext(context, parsed) {
  if (!context) return undefined;
  const crop = parsed.crop || cropIdFromName(parsed.text);
  return {
    today: context.today, season: context.season,
    location: context.location || null,
    crop: crop || null,
    recentActivities: crop ? (context.recentActivities || []).filter((row) => row.crop === crop).slice(0, 4).map(({ crop: activityCrop, activity, date }) => ({ crop: activityCrop, activity, date })) : [],
    ...(context.weather?.location ? { weather: { location: context.weather.location, savedMinutesAgo: context.weather.savedMinutesAgo, temperatureC: context.weather.temperatureC, rainChancePercent: context.weather.rainChancePercent, windKmh: context.weather.windKmh } } : {}),
    recentConversation: (context.recentConversation || []).filter((turn) => cropIdFromName(turn?.text) === crop).slice(-12).map(({ role, text }) => ({ role, text: String(text || '').slice(0, 500) })),
    followUpAnswers: Array.isArray(context.followUpAnswers) ? context.followUpAnswers.slice(-3) : [],
  };
}
function cropPlanningContext(context) {
  if (!context) return undefined;
  const allowed = ['today', 'season', 'location', 'district', 'landArea', 'soilType', 'waterAvailability', 'proposedSowingDate', 'previousCrop', 'followUpAnswers'];
  return Object.fromEntries(allowed.filter((key) => context[key] !== undefined).map((key) => [key, context[key]]));
}
export function createAssistant({ flow, ai, getLang = () => 'mr', getWeatherForecast }) {
  let busy = false;
  let advisor = null;
  const startAdvisor = async ({ prompt, context, request, source = 'ai', weatherMeta = null, onAiStart }) => {
    onAiStart?.();
    const result = await request(context);
    if (!result.ok) return { source: 'ai-failed', error: result.error };
    const followUpQuestion = result.followUpQuestion || result.followUpQuestions?.[0];
    if (followUpQuestion) {
      advisor = { prompt, answers: [], question: followUpQuestion, request, source, weatherMeta, draft: null, state: 'answer' };
      return { source: 'ai-followup', reply: followUpQuestion, awaiting: 'slot' };
    }
    const reply = Array.isArray(result.crops) ? { ...result, recordedFinanceByCrop: context?.recordedFinanceByCrop || {} } : `${result.answer || ''}${result.advisoryNote ? ` ${result.advisoryNote}` : ''}${result.registrationNote ? ` ${result.registrationNote}` : ''}`.trim();
    return { source: Array.isArray(result.crops) ? 'plan' : source, reply, weatherMeta, structuredAnswer: result.structuredAnswer || null, followUps: result.followUps || [] };
  };
  const continueAdvisor = async (text, context, onAiStart) => {
    if (/^(?:cancel|stop|रद्द|बंद|रोकें|रोक दो)$/iu.test(text)) { advisor = null; return { source: 'rule', reply: { key: 'advisor.cancelled' } }; }
    if (advisor.state === 'confirm') {
      const confirm = parseConfirmation(text);
      if (confirm === 'no') { advisor = null; return { source: 'rule', reply: { key: 'advisor.cancelled' } }; }
      if (confirm === 'yes') { const done = { source: advisor.source, reply: advisor.draft, weatherMeta: advisor.weatherMeta }; advisor = null; return done; }
      return { source: 'advisor-confirm', reply: { key: 'advisor.confirmYesNo' }, awaiting: 'yesno' };
    }
    const current = advisor; const answers = [...current.answers, { question: current.question, answer: text.slice(0, 300) }];
    const nextContext = { ...context, followUpAnswers: answers };
    onAiStart?.();
    const result = await current.request(nextContext);
    if (!result.ok) { advisor = null; return { source: 'ai-failed', error: result.error }; }
    const followUpQuestion = result.followUpQuestion || result.followUpQuestions?.[0];
    if (followUpQuestion) {
      if (answers.length >= 3) { advisor = null; return { source: 'ai-failed', error: 'followup_limit' }; }
      advisor = { ...current, answers, question: followUpQuestion };
      return { source: 'ai-followup', reply: followUpQuestion, awaiting: 'slot' };
    }
    const draft = Array.isArray(result.crops) ? { ...result, recordedFinanceByCrop: context?.recordedFinanceByCrop || {} } : `${result.answer || ''}${result.advisoryNote ? ` ${result.advisoryNote}` : ''}${result.registrationNote ? ` ${result.registrationNote}` : ''}`.trim();
    advisor = { ...current, answers, draft, state: 'confirm' };
    const details = answers.map((item, index) => `${index + 1}. ${item.question} — ${item.answer}`).join('\n');
    return { source: 'advisor-confirm', reply: { key: 'advisor.confirmAnswers', details }, awaiting: 'yesno' };
  };
  return {
    get busy() { return busy; },
    resetAdvisor() { advisor = null; },
    async submit(raw, { conf = 1, onAiStart, context } = {}) {
      const text = String(raw ?? '').trim();
      if (!text) return { ignored: 'empty' };
      if (busy) return { ignored: 'busy' };
      busy = true;
      try {
        if (advisor) return await continueAdvisor(text, context, onAiStart);
        const today = todayISO();
        const parsedQuestion = { ...parse(text, today), text };
        if (isNewFinancialStatement(text, today)) {
          const draft = parseLedgerText(text, today);
          return { source: 'finance-entry', transcript: text, awaiting: 'yesno', card: { pending: { ...draft, amount: draft?.amount ?? '', crop: draft?.crop || '', confirmed: false } } };
        }
        // Past diary work and own-ledger questions are resolved from saved local records
        // before weather, planning, crop education, or Gemini routing can intercept them.
        if (['entry', 'recall'].includes(parsedQuestion.intent)) return { ...flow.handle(text, conf), source: 'rule' };
        const weatherWork = detectWeatherWorkQuestion(text);
        if (weatherWork) {
          const forecastContext = await getWeatherForecast?.(weatherWork);
          if (!forecastContext?.ok && !forecastContext?.forecast) return { source: 'weather-unavailable', reason: forecastContext?.reason || 'location' };
          const lang = getLang();
          const weatherMeta = forecastContext.metadata || null;
          if (forecastContext.ok && forecastContext.forecast?.two_hour_steps?.length) {
            const request = (farmContext) => {
              const answeredCrop = farmContext?.followUpAnswers?.map((item) => cropIdFromName(item.answer)).find(Boolean);
              const forecast = answeredCrop && !forecastContext.forecast.crop ? { ...forecastContext.forecast, crop: answeredCrop } : forecastContext.forecast;
              return ai.askWeather(text, forecast, lang);
            };
            const result = await startAdvisor({ prompt: text, context, request, source: 'weather-ai', weatherMeta, onAiStart });
            return result.source === 'ai-failed' ? { source: 'weather-fallback', reply: fallbackWeatherWorkAnswer(forecastContext.forecast, lang), weatherMeta } : result;
          }
          return { source: 'weather-fallback', reply: fallbackWeatherWorkAnswer(forecastContext.forecast, lang), weatherMeta };
        }
        if (parsedQuestion.intent === 'weather') return { ...flow.handle(text, conf), source: 'rule' };
        const planningIntent = detectCropPlanningQuestion(text);
        if (planningIntent) {
          const lang = getLang();
          const request = (farmContext) => ai.plan(text, cropPlanningContext(farmContext || context) || {}, lang, planningIntent);
          return startAdvisor({ prompt: text, context, source: 'plan', request, onAiStart });
        }
        if (conf < 0.6) return { ...flow.handle(text, conf), source: 'rule' };
        const cropRelated = ['crop_question', 'crop_protection', 'practice_question'].includes(parsedQuestion.intent) || Boolean(cropIdFromName(text));
        const privacyContext = cropRelated ? relevantCropContext(context, parsedQuestion) : undefined;
        const request = (ctx) => {
          const scopedContext = cropRelated ? relevantCropContext(ctx || context, parsedQuestion) : undefined;
          return ai.ask(text, getLang(), ...(scopedContext ? [scopedContext] : []));
        };
        const answer = await startAdvisor({ prompt: text, context: privacyContext, request, onAiStart });
        if (answer.source !== 'ai-failed') return answer;
        // A failed crop-problem request must stay an error with the retry action;
        // a local fallback cannot stand in for the requested Gemini guidance.
        if (cropRelated) return answer;
        if (!AI_OFF.includes(answer.error)) return answer;
        const fallback = flow.handle(text, conf);
        return { ...fallback, source: 'rule-fallback', aiOff: true };
      } finally { busy = false; }
    },
  };
}
