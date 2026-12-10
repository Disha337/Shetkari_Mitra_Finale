import { t } from '../i18n/index.js';
const WKEY = 'shetkari.weather.v1';
export const UNAVAILABLE = t('mr', 'weather.unavailable');
export const getLocation = (geo = globalThis.navigator?.geolocation) => new Promise((res, rej) => {
  if (!geo) return rej(new Error('nogeo'));
  geo.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, label: `${p.coords.latitude.toFixed(2)}, ${p.coords.longitude.toFixed(2)}`, source: 'gps' }), rej, { timeout: 8000 });
});
export async function lookupPlace(query, lang = 'mr', fetchImpl = globalThis.fetch, timeoutMs = 8000) {
  const q = String(query || '').trim().slice(0, 100); if (q.length < 2) return { ok: false, error: 'short_query' };
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=${encodeURIComponent(lang)}&format=json`;
    const r = await fetchImpl(u, { signal: ctl.signal }); if (!r.ok) return { ok: false, error: 'unavailable' };
    const j = await r.json(); const p = j.results?.[0]; if (!p || !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) return { ok: false, error: 'not_found' };
    return { ok: true, location: { lat: p.latitude, lon: p.longitude, label: [p.name, p.admin1, p.country].filter(Boolean).join(', '), source: 'manual' } };
  } catch { return { ok: false, error: 'unavailable' }; } finally { clearTimeout(tm); }
}
export async function fetchWeather({ lat, lon, label = null, source = null }, fetchImpl = globalThis.fetch, timeoutMs = 6000) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m&forecast_hours=24&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&forecast_days=7&timezone=auto`;
    const r = await fetchImpl(u, { signal: ctl.signal });
    if (!r.ok) throw new Error('http');
    const j = await r.json();
    const h = j.hourly || {}; const times = h.time || []; const start = Math.max(0, times.findIndex((x) => x >= j.current.time));
    const hourly = times.map((time, i) => ({ time, temp: h.temperature_2m?.[i] ?? null, humidity: h.relative_humidity_2m?.[i] ?? null, rainChance: h.precipitation_probability?.[i] ?? null, precipitation: h.precipitation?.[i] ?? null, code: h.weather_code?.[i] ?? null, wind: h.wind_speed_10m?.[i] ?? null }))
      .filter((_, i) => i >= start && i < start + 24).filter((_, i) => i % 2 === 0);
    const probs = hourly.map((x) => x.rainChance).filter((x) => typeof x === 'number');
    // Keep compatibility with minimal provider responses that omit hourly timestamps.
    if (!probs.length && Array.isArray(h.precipitation_probability)) {
      const available = h.precipitation_probability.filter((x) => typeof x === 'number');
      if (available.length) probs.push(Math.max(...available));
    }
    const d = j.daily; const days = d?.time ? d.time.map((date, i) => ({ date, code: d.weather_code?.[i] ?? null, max: d.temperature_2m_max?.[i] ?? null, min: d.temperature_2m_min?.[i] ?? null,
      rain: d.precipitation_probability_max?.[i] ?? null, precipitation: d.precipitation_sum?.[i] ?? null, wind: d.wind_speed_10m_max?.[i] ?? null })) : [];
    return { ok: true, lat, lon, label, source, time: j.current.time, temp: j.current.temperature_2m, humidity: j.current.relative_humidity_2m ?? null, precipitation: j.current.precipitation ?? null, wind: j.current.wind_speed_10m, code: j.current.weather_code ?? null,
      rain: probs.length ? Math.max(...probs) : null, hourly, days };
  } catch { return { ok: false }; } finally { clearTimeout(tm); }
}
/** WMO weather code -> i18n key. */
export function conditionKey(code) {
  if (code == null) return 'wx.unknown';
  if (code === 0 || code === 1) return 'wx.clear';
  if (code <= 3) return 'wx.partly';
  if (code === 45 || code === 48) return 'wx.fog';
  if (code >= 51 && code <= 57) return 'wx.drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'wx.rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'wx.snow';
  if (code >= 95) return 'wx.storm';
  return 'wx.unknown';
}
/** General caution cues only. Never a guarantee that spraying is safe. */
export function advice(w, lang = 'mr') {
  const a = [];
  if (w.rain != null) a.push(t(lang, w.rain >= 40 ? 'wx.rainHigh' : 'wx.rainLow', { n: w.rain }));
  a.push(t(lang, w.wind >= 15 ? 'wx.windHigh' : 'wx.windLow', { n: w.wind }));
  a.push(t(lang, w.temp >= 35 ? 'wx.hot' : 'wx.temp', { n: w.temp }));
  a.push(t(lang, 'wx.label'));
  return a.join(' ');
}
const MAX_STALE_MS = 24 * 3600 * 1000;
export function saveWeatherCache(w, ls = globalThis.localStorage, now = Date.now()) { try { ls.setItem(WKEY, JSON.stringify({ w, savedAt: now })); } catch { /* ignore */ } }
export function loadWeatherCache(ls = globalThis.localStorage) { try { const c = JSON.parse(ls.getItem(WKEY) || 'null'); return c?.w && c.savedAt ? c : null; } catch { return null; } }
/** Pure: decide what to show. state: fresh | stale | unavailable. Never invents data. */
export function weatherView(result, cache, now = Date.now()) {
  if (result?.ok) return { state: 'fresh', w: result, at: now };
  if (cache && now - cache.savedAt <= MAX_STALE_MS) return { state: 'stale', w: cache.w, at: cache.savedAt };
  return { state: 'unavailable' };
}
