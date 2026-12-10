import { describe, it, expect } from 'vitest';
import { fetchWeather, lookupPlace, weatherView, conditionKey, advice, saveWeatherCache, loadWeatherCache, UNAVAILABLE } from '../lib/weather.js';
import { DICT } from '../i18n/index.js';
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const hourlyTimes = Array.from({ length: 36 }, (_, i) => `${i < 24 ? '2026-12-09' : '2026-12-10'}T${String(i % 24).padStart(2, '0')}:00`);
const body = { current: { time: '2026-12-09T06:00', temperature_2m: 31, relative_humidity_2m: 58, precipitation: 0, wind_speed_10m: 9, weather_code: 3 }, hourly: { time: hourlyTimes, temperature_2m: hourlyTimes.map(() => 30), relative_humidity_2m: hourlyTimes.map(() => 55), precipitation_probability: hourlyTimes.map((_, i) => i ? 55 : 10), precipitation: hourlyTimes.map(() => 0), weather_code: hourlyTimes.map(() => 3), wind_speed_10m: hourlyTimes.map(() => 9) },
  daily: { time: ['2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13','2026-12-14','2026-12-15'], weather_code: [3, 61, 0, 2, 3, 1, 0], temperature_2m_max: [33, 30, 32, 31, 30, 31, 32], temperature_2m_min: [22, 21, 20, 21, 19, 20, 20], precipitation_sum: [0, 2, 0, 0, 1, 0, 0], precipitation_probability_max: [20, 70, 10, 20, 30, 10, 10], wind_speed_10m_max: [12, 18, 9, 11, 10, 8, 9] } };
describe('weather available', () => {
  it('parses current, two-hour forecast, humidity, wind and all seven dates', async () => {
    const w = await fetchWeather({ lat: 1, lon: 2, label: 'Baramati', source: 'manual' }, async () => ({ ok: true, json: async () => body }));
    expect(w).toMatchObject({ ok: true, temp: 31, humidity: 58, wind: 9, rain: 55, code: 3, label: 'Baramati' }); expect(w.days).toHaveLength(7); expect(w.days[1]).toMatchObject({ date: '2026-12-10', max: 30, min: 21, rain: 70, code: 61 }); expect(w.hourly).toHaveLength(12); expect(w.hourly[0].time).toBe('2026-12-09T06:00');
  });
  it('tolerates a response without daily data', async () => { const b = { current: body.current, hourly: body.hourly }; const w = await fetchWeather({ lat: 1, lon: 2 }, async () => ({ ok: true, json: async () => b })); expect(w.ok).toBe(true); expect(w.days).toEqual([]); });
  it('condition labels exist in every language', () => { for (const c of [0, 2, 45, 53, 63, 73, 96, null, 999]) for (const l of ['mr', 'hi', 'en']) expect(DICT[l][conditionKey(c)]).toBeTruthy(); expect(conditionKey(0)).toBe('wx.clear'); expect(conditionKey(81)).toBe('wx.rain'); });
});
describe('weather unavailable / stale (honest states)', () => {
  it('failed fetch and no cache -> unavailable, nothing invented', async () => {
    const r = await fetchWeather({ lat: 1, lon: 2 }, async () => ({ ok: false })); expect(r.ok).toBe(false); expect(weatherView(r, null)).toEqual({ state: 'unavailable' }); expect(UNAVAILABLE).toContain('उपलब्ध नाही');
  });
  it('failed fetch with a recent cache -> stale with the saved time', () => { const ls = mem(); saveWeatherCache({ ok: true, temp: 30 }, ls, 1000); const v = weatherView({ ok: false }, loadWeatherCache(ls), 1000 + 3600e3); expect(v).toMatchObject({ state: 'stale', at: 1000 }); expect(v.w.temp).toBe(30); });
  it('cache older than 24 h is not shown', () => { expect(weatherView({ ok: false }, { w: { temp: 1 }, savedAt: 0 }, 25 * 3600e3).state).toBe('unavailable'); });
  it('success is fresh', () => expect(weatherView({ ok: true, temp: 1 }, null, 5)).toMatchObject({ state: 'fresh', at: 5 }));
  it('corrupt cache is ignored', () => { const ls = { getItem: () => '{bad' }; expect(loadWeatherCache(ls)).toBeNull(); });
});
describe('manual place search', () => {
  it('looks up a village name with Open-Meteo geocoding and the selected language', async () => {
    let url; const r = await lookupPlace('Baramati', 'mr', async (u) => { url = u; return { ok: true, json: async () => ({ results: [{ latitude: 18.15, longitude: 74.58, name: 'Baramati', admin1: 'Pune', country: 'India' }] }) }; });
    expect(decodeURIComponent(url)).toContain('language=mr'); expect(r).toMatchObject({ ok: true, location: { lat: 18.15, lon: 74.58, label: 'Baramati, Pune, India', source: 'manual' } });
  });
  it('reports unknown places without inventing coordinates', async () => { expect(await lookupPlace('zzzzplace', 'en', async () => ({ ok: true, json: async () => ({ results: [] }) }))).toMatchObject({ ok: false, error: 'not_found' }); });
});
describe('cautions never guarantee safety', () => {
  it('mentions wind drift, rain wash-off, label and local guidance; no "safe to spray" promise', () => {
    const w = { temp: 36, wind: 20, rain: 60 };
    expect(advice(w, 'en')).toMatch(/drift/); expect(advice(w, 'en')).toMatch(/wash/); expect(advice(w, 'en')).toMatch(/label/); expect(advice(w, 'mr')).toContain('लेबल'); expect(advice(w, 'hi')).toContain('लेबल');
    for (const l of ['mr', 'hi', 'en']) expect(advice({ temp: 25, wind: 5, rain: 5 }, l).toLowerCase()).not.toMatch(/safe to spray|सुरक्षित आहे|सुरक्षित है/);
  });
});
