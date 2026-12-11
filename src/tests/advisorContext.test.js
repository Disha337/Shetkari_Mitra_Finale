import { describe, it, expect } from 'vitest';
import { buildAdvisorContext, buildPhotoContext, maharashtraSeason, scopePhotoContext } from '../lib/advisorContext.js';

describe('local farming advice context', () => {
  it.each([
    ['2026-07-01', 'kharif'], ['2026-12-01', 'rabi'], ['2026-04-01', 'summer/zaid'], ['2026-02-01', 'rabi'],
  ])('uses the documented approximate season for %s', (date, season) => expect(maharashtraSeason(date)).toContain(season));

  it('builds diary, confirmed per-crop finances, permitted weather and up to six recent in-memory exchanges', () => {
    const today = '2026-12-10';
    const context = buildAdvisorContext({
      today,
      weatherCache: { savedAt: Date.now(), w: { label: 'Baramati', source: 'manual', temp: 24, rain: 35, wind: 8, days: [{ date: today, min: 16, max: 30 }] } },
      entries: [{ crop: 'onion', activity: 'irrigation', date: today, createdAt: 2 }, { crop: 'cotton', activity: 'weeding', date: '2026-12-01', createdAt: 1 }],
      ledger: [
        { crop: 'onion', type: 'expense', amount: 700, confirmed: true },
        { crop: 'onion', type: 'income', amount: 1200, confirmed: true },
        { crop: 'onion', type: 'expense', amount: 5000, confirmed: false },
        { crop: 'cotton', type: 'expense', amount: 900, status: 'pending' },
      ],
      turns: Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'farmer', text: `turn ${i}` })),
    });
    expect(context).toMatchObject({ today, location: 'Baramati', weather: { temperatureC: 24, rainChancePercent: 35, windKmh: 8 } });
    expect(context.recordedFinanceByCrop.onion).toMatchObject({ income: 1200, expense: 700, count: 2 });
    expect(context.recordedFinanceByCrop.cotton).toMatchObject({ income: 0, expense: 0, count: 0 });
    expect(context.recentActivities[0]).toMatchObject({ crop: 'onion', activity: 'irrigation' });
    expect(context.recentConversation.map((turn) => turn.text)).toEqual(['turn 0', 'turn 1', 'turn 2', 'turn 3', 'turn 4', 'turn 5']);
  });

  it('does not add a location or weather summary without a previously permitted cached location', () => {
    const context = buildAdvisorContext({ today: '2026-12-10', weatherCache: { savedAt: Date.now(), w: { label: 'Unknown', source: 'unknown' } } });
    expect(context.location).toBeNull(); expect(context.weather).toBeNull();
  });

  it('builds minimal crop-grouped photo diary and permitted cached weather context only', () => {
    const today = '2026-12-10';
    const context = buildPhotoContext({ today, weatherCache: { savedAt: Date.now(), w: { label: 'Baramati', source: 'manual', temp: 24, rain: 20, wind: 9 } }, entries: [
      { crop: 'onion', activity: 'pesticide', date: today, note: 'spray logged' }, { crop: 'cotton', activity: 'weeding', date: '2026-12-01' },
    ] });
    expect(context).toMatchObject({ today, weather: { location: 'Baramati', temperatureC: 24, rainChancePercent: 20, windKmh: 9 }, recentActivitiesByCrop: { onion: [{ activity: 'pesticide', date: today }] } });
    expect(context).not.toHaveProperty('recordedFinanceByCrop');
    const scoped = scopePhotoContext(context, 'onion'); expect(scoped.recentActivitiesByCrop).toEqual({ onion: [{ activity: 'pesticide', date: today }] }); expect(JSON.stringify(scoped)).not.toContain('cotton');
    expect(scopePhotoContext(context, null).recentActivitiesByCrop).toEqual({});
    expect(buildPhotoContext({ today, weatherCache: { savedAt: Date.now(), w: { label: 'Baramati', source: 'unknown' } } }).weather).toBeNull();
  });
});
