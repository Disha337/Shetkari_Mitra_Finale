import { describe, it, expect, vi } from 'vitest';
import { detectWeatherWorkQuestion, fallbackWeatherWorkAnswer, getWeatherWorkForecast } from '../lib/weatherWork.js';
import { createAssistant } from '../lib/assistant.js';

const today = '2026-12-09';
const hours = (date = '2026-12-10') => [
  { time: `${date}T08:00`, temp: 24.5, rainChance: 10, wind: 6 },
  { time: `${date}T10:00`, temp: 27, rainChance: 20, wind: 8 },
  { time: `${date}T12:00`, temp: 30, rainChance: 70, wind: 18 },
];
const weather = ({ daily = {}, hourly = hours() } = {}) => ({
  ok: true, lat: 18.15, lon: 74.58, label: 'Baramati, Pune', source: 'manual',
  days: [{ date: '2026-12-10', rain: 70, precipitation: 4.5, wind: 18, min: 21, max: 32, ...daily }], hourly,
});
const cacheFor = (w, savedAt = 1_000_000) => ({ w, savedAt });
const cacheDeps = (w, savedAt = 1_000_000, overrides = {}) => ({
  now: () => savedAt + 5 * 60_000, today: () => today, loadCache: () => cacheFor(w, savedAt), saveCache: vi.fn(),
  getLocation: vi.fn(), fetchWeather: vi.fn(), ...overrides,
});
const mkAssistant = ({ getWeatherForecast, ai }) => createAssistant({ flow: { handle: vi.fn(), reset() {} }, ai, getLang: () => 'en', getWeatherForecast });

describe('deterministic weather-work intent', () => {
  it.each([
    ['Can I spray on onion tomorrow?', 'en', 1, 'onion'],
    ['उद्या कांद्यावर फवारणी करू शकतो का?', 'mr', 1, 'onion'],
    ['कल प्याज पर स्प्रे कर सकता हूँ?', 'hi', 1, 'onion'],
    ['आज पाणी द्यावे का?', 'mr', 0, null],
  ])('detects activity, day and optional crop for %s', (text, _lang, dayOffset, crop) => expect(detectWeatherWorkQuestion(text)).toMatchObject({ dayOffset, crop }));
  it('defaults weather-related field work without a day to tomorrow and keeps crop null when absent', () => {
    expect(detectWeatherWorkQuestion('Should I spray based on the weather?')).toMatchObject({ dayOffset: 1, crop: null });
    expect(detectWeatherWorkQuestion('What is tomorrow weather?')).toBeNull();
  });
});

describe('forecast selection and code fallback (mocked Open-Meteo responses)', () => {
  it('uses the saved day forecast and preserves every daily/hourly value', async () => {
    const w = weather(); const c = await getWeatherWorkForecast(detectWeatherWorkQuestion('Can I spray onion tomorrow?'), cacheDeps(w));
    expect(c.ok).toBe(true); expect(c.forecast).toMatchObject({ source: 'Open-Meteo', location: 'Baramati, Pune', date: '2026-12-10', crop: 'onion', daily: { rain_probability_percent: 70, rainfall_mm: 4.5, maximum_wind_kmh: 18, minimum_temperature_c: 21, maximum_temperature_c: 32 } });
    expect(c.forecast.two_hour_steps).toEqual([{ time: '2026-12-10T08:00', temperature_c: 24.5, rain_chance_percent: 10, wind_kmh: 6 }, { time: '2026-12-10T10:00', temperature_c: 27, rain_chance_percent: 20, wind_kmh: 8 }, { time: '2026-12-10T12:00', temperature_c: 30, rain_chance_percent: 70, wind_kmh: 18 }]);
  });
  it('does not guess a location or call the weather provider if GPS is unavailable', async () => {
    const fetchWeather = vi.fn(); const c = await getWeatherWorkForecast(detectWeatherWorkQuestion('Can I spray tomorrow?'), { today: () => today, loadCache: () => null, getLocation: async () => { throw new Error('denied'); }, fetchWeather });
    expect(c).toEqual({ ok: false, reason: 'location' }); expect(fetchWeather).not.toHaveBeenCalled();
  });
  it('tries refreshing stale cached coordinates and marks the exact cached data stale if refresh fails', async () => {
    const w = weather(); const savedAt = 1_000_000; const fetchWeather = vi.fn(async () => ({ ok: false }));
    const c = await getWeatherWorkForecast(detectWeatherWorkQuestion('spray onion tomorrow'), { now: () => savedAt + 2 * 3600_000, today: () => today, loadCache: () => cacheFor(w, savedAt), saveCache: vi.fn(), getLocation: vi.fn(), fetchWeather });
    expect(fetchWeather).toHaveBeenCalledWith({ lat: 18.15, lon: 74.58, label: 'Baramati, Pune', source: 'manual' });
    expect(c.ok).toBe(true); expect(c.metadata.stale).toBe(true); expect(c.forecast.daily.rain_probability_percent).toBe(70);
  });
  it('returns a daily-only code fallback when the target day has no hourly steps', async () => {
    const c = await getWeatherWorkForecast(detectWeatherWorkQuestion('spray onion tomorrow'), cacheDeps(weather({ hourly: [] })));
    expect(c).toMatchObject({ ok: false, reason: 'hourly', forecast: { daily: { maximum_wind_kmh: 18 }, two_hour_steps: [] } });
    const answer = fallbackWeatherWorkAnswer(c.forecast, 'en'); expect(answer).toContain('70%'); expect(answer).toContain('4.5 mm'); expect(answer).toContain('18 km/h'); expect(answer).toContain('21 to 32'); expect(answer).toContain('agriculture officer or KVK');
  });
  it('code summary distinguishes calm steps while retaining a high rain/wind caution', () => {
    const answer = fallbackWeatherWorkAnswer({ crop: null, date: '2026-12-10', daily: { rain_probability_percent: 70, rainfall_mm: 4.5, maximum_wind_kmh: 18, minimum_temperature_c: 21, maximum_temperature_c: 32 }, two_hour_steps: hours().map((h) => ({ time: h.time, temperature_c: h.temp, rain_chance_percent: h.rainChance, wind_kmh: h.wind })) }, 'en');
    expect(answer).toContain('less suitable'); expect(answer).toContain('08:00 (6 km/h)'); expect(answer).toContain('Which crop');
  });
});

describe('weather answer routing', () => {
  it('collects and confirms a missing crop before final weather advice', async () => {
    const forecast = { source: 'Open-Meteo', location: 'Baramati', date: '2026-12-10', day_label_key: 'weather.tomorrow', age_minutes: 3, stale: false, crop: null, daily: { rain_probability_percent: 10, rainfall_mm: 0, maximum_wind_kmh: 5, minimum_temperature_c: 20, maximum_temperature_c: 28 }, two_hour_steps: [{ time: '2026-12-10T08:00', temperature_c: 22, rain_chance_percent: 0, wind_kmh: 4 }] };
    const ai = { askWeather: vi.fn().mockResolvedValueOnce({ ok: true, answer: '', followUpQuestion: 'Which crop is this for?' }).mockResolvedValueOnce({ ok: true, answer: 'Conditions look more suitable. Follow the label and consult KVK.' }) };
    const a = mkAssistant({ getWeatherForecast: async () => ({ ok: true, forecast, metadata: { date: forecast.date, dayKey: forecast.day_label_key, location: forecast.location, ageMinutes: 3, stale: false } }), ai });
    expect(await a.submit('Can I spray tomorrow?')).toMatchObject({ source: 'ai-followup', awaiting: 'slot' });
    expect(await a.submit('Onion')).toMatchObject({ source: 'advisor-confirm', awaiting: 'yesno' });
    expect(ai.askWeather.mock.calls[1][1].crop).toBe('onion');
    expect((await a.submit('yes')).source).toBe('weather-ai');
  });
  it('sends spray questions to Gemini with the provided forecast and falls back to computed text on failure', async () => {
    const forecast = { source: 'Open-Meteo', location: 'Baramati', date: '2026-12-10', day_label_key: 'weather.tomorrow', age_minutes: 3, stale: false, crop: 'onion', daily: { rain_probability_percent: 70, rainfall_mm: 4.5, maximum_wind_kmh: 18, minimum_temperature_c: 21, maximum_temperature_c: 32 }, two_hour_steps: [{ time: '2026-12-10T08:00', temperature_c: 24.5, rain_chance_percent: 10, wind_kmh: 6 }] };
    const ai = { askWeather: vi.fn(async () => ({ ok: false, error: 'timeout' })) };
    const a = mkAssistant({ getWeatherForecast: async () => ({ ok: true, forecast, metadata: { date: forecast.date, dayKey: forecast.day_label_key, location: forecast.location, ageMinutes: 3, stale: false } }), ai });
    const r = await a.submit('Can I spray onion tomorrow?'); expect(ai.askWeather).toHaveBeenCalledWith('Can I spray onion tomorrow?', forecast, 'en'); expect(r.source).toBe('weather-fallback'); expect(r.reply).toContain('70%'); expect(r.reply).toContain('less suitable');
  });
  it('does not call Gemini when location or forecast data is unavailable', async () => {
    const ai = { askWeather: vi.fn() }; const a = mkAssistant({ getWeatherForecast: async () => ({ ok: false, reason: 'location' }), ai });
    expect(await a.submit('Can I spray onion tomorrow?')).toMatchObject({ source: 'weather-unavailable', reason: 'location' }); expect(ai.askWeather).not.toHaveBeenCalled();
  });
});
