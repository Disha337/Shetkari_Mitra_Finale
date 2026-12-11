import { totals } from './ledger.js';

// This is an approximate Maharashtra crop-season guide chosen in code, not an official forecast.
export function maharashtraSeason(date) {
  const month = Number(String(date).slice(5, 7));
  if ([6, 7, 8, 9, 10].includes(month)) return 'kharif (approximate Maharashtra season)';
  if ([11, 12, 1, 2].includes(month)) return 'rabi (approximate Maharashtra season)';
  return 'summer/zaid (approximate Maharashtra season)';
}

export function buildAdvisorContext({ today, weatherCache = null, entries = [], ledger = [], turns = [] }) {
  const realEntries = entries.filter((row) => row?.demo !== true && row?.sample !== true);
  const saved = ledger.filter((row) => row?.demo !== true && row?.sample !== true && row?.confirmed !== false && row?.status !== 'pending' && row?.status !== 'cancelled');
  const crops = [...new Set([...realEntries.map((row) => row.crop), ...saved.map((row) => row.crop)].filter(Boolean))];
  const financeByCrop = Object.fromEntries(crops.map((crop) => {
    const records = saved.filter((row) => (row.crop || 'other') === crop);
    return [crop, totals(records)];
  }));
  const recentActivities = [...realEntries]
    .filter((row) => row && typeof row.date === 'string')
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 8)
    .map(({ crop, activity, date, note }) => ({ crop, activity, date, note: String(note || '').slice(0, 100) }));

  const weather = weatherCache?.w; const locationAllowed = weatherCache?.savedAt && weather?.label && ['gps', 'manual'].includes(weather.source);
  let weatherSummary = null;
  if (locationAllowed) {
    weatherSummary = {
      location: String(weather.label).slice(0, 100),
      savedMinutesAgo: Math.max(0, Math.floor((Date.now() - weatherCache.savedAt) / 60000)),
      temperatureC: Number.isFinite(weather.temp) ? weather.temp : null,
      rainChancePercent: Number.isFinite(weather.rain) ? weather.rain : null,
      windKmh: Number.isFinite(weather.wind) ? weather.wind : null,
      today: (weather.days || []).find((day) => day.date === today) || null,
    };
  }

  return {
    today,
    season: maharashtraSeason(today),
    location: weatherSummary?.location || null,
    weather: weatherSummary,
    crops,
    recentActivities,
    recordedFinanceByCrop: financeByCrop,
    recentConversation: turns.slice(-12).map(({ role, text }) => ({ role, text: String(text || '').slice(0, 500) })),
  };
}

/** Minimal, read-only context for crop-photo advice; never fetches weather or includes finances. */
export function buildPhotoContext({ today, weatherCache = null, entries = [] }) {
  const recentActivitiesByCrop = {};
  for (const row of [...entries].filter((x) => x && x.demo !== true && x.sample !== true && typeof x.crop === 'string' && typeof x.date === 'string')
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))) {
    const rows = recentActivitiesByCrop[row.crop] ||= [];
    if (rows.length < 5) rows.push({ activity: String(row.activity || '').slice(0, 80), date: row.date });
  }
  const cached = weatherCache?.w; const allowed = weatherCache?.savedAt && cached?.label && ['gps', 'manual'].includes(cached.source);
  const weather = allowed ? {
    location: String(cached.label).slice(0, 100), savedMinutesAgo: Math.max(0, Math.floor((Date.now() - weatherCache.savedAt) / 60000)),
    temperatureC: Number.isFinite(cached.temp) ? cached.temp : null, rainChancePercent: Number.isFinite(cached.rain) ? cached.rain : null,
    windKmh: Number.isFinite(cached.wind) ? cached.wind : null,
  } : null;
  return { today, recentActivitiesByCrop, weather };
}

/** Keep only the crop explicitly named in the farmer's photo note plus permitted weather. */
export function scopePhotoContext(context, crop) {
  if (!context) return undefined;
  return {
    today: context.today,
    weather: context.weather || null,
    recentActivitiesByCrop: crop ? { [crop]: (context.recentActivitiesByCrop?.[crop] || []).slice(0, 3) } : {},
  };
}
