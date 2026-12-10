import { addDays, todayISO } from './dateUtils.js';
import { loadWeatherCache, saveWeatherCache, getLocation, fetchWeather } from './weather.js';
import { t } from '../i18n/index.js';

const FRESH_MS = 30 * 60 * 1000;
const MAX_STALE_MS = 24 * 60 * 60 * 1000;
const WORK = /spray|spraying|sprayer|फवार|स्प्रे|छिड़क|spritz|irrigat|water|watering|पाण|सिंचन|सिंचाई|harvest|harvesting|काढण|कापणी|कटाई|sow|sowing|पेरण|बुवाई|बोना|weed|weeding|निंद|तण|plough|plow|नांगर|transplant|लावण|रोप/u;
const WEATHER = /weather|forecast|rain|rainy|wind|windy|temperature|हवामान|पाऊस|पावस|वारा|हवा|तापमान|मौसम|बारिश|हवाएँ|हवा/u;
const CROPS = [
  ['cotton', /cotton|कापूस|कापस|कपास/u], ['sugarcane', /sugarcane|ऊस|उसाला|गन्ना|गन्ने/u],
  ['maize', /maize|corn|मका|मक्य|मकई/u], ['jowar', /jowar|sorghum|ज्वारी|ज्वार/u],
  ['wheat', /wheat|गहू|गेहूं/u], ['soybean', /soybean|सोयाबीन/u],
  ['onion', /onion|कांदा|कांद्य|प्याज|प्याज़/u], ['tomato', /tomato|टोमॅटो|टमाटर/u],
];
export function detectWeatherWorkQuestion(input) {
  const text = String(input || '').trim().toLowerCase();
  if (!WORK.test(text)) return null;
  const afterTomorrow = /day after tomorrow|परवा|परसों/u.test(text);
  const today = /today|आज/u.test(text);
  const tomorrow = /tomorrow|उद्या|कल/u.test(text);
  const hasWeather = WEATHER.test(text);
  if (!afterTomorrow && !today && !tomorrow && !hasWeather) return null;
  const dayOffset = afterTomorrow ? 2 : today ? 0 : 1;
  const crop = CROPS.find(([, re]) => re.test(text))?.[0] || null;
  return { dayOffset, dayKey: dayOffset === 0 ? 'weather.today' : dayOffset === 1 ? 'weather.tomorrow' : 'weather.dayAfterTomorrow', crop };
}

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
function completeDay(d) { return d && finite(d.rain) && finite(d.precipitation) && finite(d.wind) && finite(d.min) && finite(d.max); }
const toLocation = (w) => ({ lat: w?.lat, lon: w?.lon, label: w?.label, source: w?.source });

/** Read the saved Open-Meteo cache, refresh old entries when coordinates are known, and never invent a location or value. */
export async function getWeatherWorkForecast(intent, deps = {}) {
  const nowFn = deps.now || Date.now; const now = nowFn(); const todayFn = deps.today || todayISO;
  const readCache = deps.loadCache || loadWeatherCache; const writeCache = deps.saveCache || saveWeatherCache;
  const locate = deps.getLocation || getLocation; const fetchWx = deps.fetchWeather || fetchWeather;
  let cache = readCache(); let w = cache?.w || null; let savedAt = cache?.savedAt || null; let stale = false;
  if (w && finite(w.lat) && finite(w.lon) && savedAt && now - savedAt > FRESH_MS) {
    let fresh; try { fresh = await fetchWx(toLocation(w)); } catch { fresh = { ok: false }; }
    if (fresh?.ok) { w = fresh; savedAt = now; writeCache(fresh, undefined, now); }
    else stale = true;
  }
  if (!w) {
    let location;
    try { location = await locate(); } catch { return { ok: false, reason: 'location' }; }
    if (!location || !finite(location.lat) || !finite(location.lon) || !String(location.label || '').trim()) return { ok: false, reason: 'location' };
    let fresh; try { fresh = await fetchWx(location); } catch { fresh = { ok: false }; }
    if (!fresh?.ok) return { ok: false, reason: 'weather' };
    w = fresh; savedAt = now; writeCache(fresh, undefined, now);
  }
  if (!String(w.label || '').trim()) return { ok: false, reason: 'location' };
  if (!savedAt) return { ok: false, reason: 'weather' };
  const ageMs = Math.max(0, now - savedAt);
  if (stale && ageMs > MAX_STALE_MS) return { ok: false, reason: 'weather' };
  const date = addDays(todayFn(), intent.dayOffset);
  const day = (w.days || []).find((d) => d.date === date);
  if (!completeDay(day)) return { ok: false, reason: 'forecast' };
  const hourly = (w.hourly || []).filter((h) => String(h.time || '').slice(0, 10) === date && finite(h.temp) && finite(h.rainChance) && finite(h.wind));
  const forecast = {
    source: 'Open-Meteo', location: w.label, date, day_label_key: intent.dayKey, age_minutes: Math.floor(ageMs / 60000), stale,
    crop: intent.crop,
    daily: { rain_probability_percent: day.rain, rainfall_mm: day.precipitation, maximum_wind_kmh: day.wind, minimum_temperature_c: day.min, maximum_temperature_c: day.max },
    two_hour_steps: hourly.map((h) => ({ time: h.time, temperature_c: h.temp, rain_chance_percent: h.rainChance, wind_kmh: h.wind })),
  };
  const metadata = { date, dayKey: intent.dayKey, location: w.label, ageMinutes: forecast.age_minutes, stale };
  return hourly.length ? { ok: true, forecast, metadata } : { ok: false, reason: 'hourly', forecast, metadata };
}

export function fallbackWeatherWorkAnswer(forecast, lang = 'mr') {
  const d = forecast.daily;
  const times = forecast.two_hour_steps.filter((h) => h.wind_kmh <= 10).map((h) => `${h.time.slice(11, 16)} (${h.wind_kmh} ${t(lang, 'weather.kmh')})`);
  const context = {
    date: forecast.date, rain: d.rain_probability_percent, rainfall: d.rainfall_mm, wind: d.maximum_wind_kmh,
    min: d.minimum_temperature_c, max: d.maximum_temperature_c,
  };
  const lines = [t(lang, 'weatherWork.daily', context)];
  lines.push(times.length ? t(lang, 'weatherWork.calmTimes', { times: times.join(', ') }) : t(lang, 'weatherWork.noCalmTimes'));
  const less = d.rain_probability_percent >= 40 || d.maximum_wind_kmh >= 15 || d.maximum_temperature_c >= 35;
  lines.push(t(lang, less ? 'weatherWork.lessSuitable' : 'weatherWork.moreSuitable'));
  if (!forecast.crop) lines.push(t(lang, 'weatherWork.askCrop'));
  lines.push(t(lang, 'weatherWork.expertReminder'));
  return lines.join(' ');
}

export function weatherWorkMetaLabel(metadata, tr) {
  return tr('weatherWork.forecastMeta', { day: tr(metadata.dayKey), date: metadata.date, location: metadata.location, minutes: metadata.ageMinutes });
}
