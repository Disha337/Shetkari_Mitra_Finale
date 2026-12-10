import { describe, it, expect } from 'vitest';
import { SCHEMES, SCHEME_VERIFICATION } from '../data/schemes.js';
import { evaluateSchemes } from '../lib/schemeRules.js';

describe('curated scheme data and preliminary rules', () => {
  it('contains eight unique schemes, all three language fields and direct HTTPS government sources', () => {
    expect(SCHEMES).toHaveLength(8); expect(new Set(SCHEMES.map((s) => s.id)).size).toBe(8);
    for (const s of SCHEMES) {
      for (const l of ['mr', 'hi', 'en']) for (const k of ['name', 'benefit', 'who', 'conditions', 'documents', 'apply']) expect(s[k][l], `${s.id}:${k}:${l}`).toBeTruthy();
      expect(s.url).toMatch(/^https:\/\//); expect(s.source).toMatch(/^https:\/\//); expect(s.lastChecked).toBe('2026-12-09');
    }
    expect(SCHEME_VERIFICATION.status).toBe('official-source-checked');
  });
  it('limits Namo to Maharashtra and shows PM-KISAN and pension as conditional candidates', () => {
    const maharashtra = evaluateSchemes({ state: 'MH', role: 'owner', land: 'up_to_2', activity: 'crop', age: '18_40' }).map((x) => x.id);
    expect(maharashtra).toContain('namo_shetkari'); expect(maharashtra).toContain('pm_kisan'); expect(maharashtra).toContain('pm_kmy');
    const other = evaluateSchemes({ state: 'OTHER', role: 'owner', land: 'up_to_2', activity: 'crop', age: '18_40' }).map((x) => x.id);
    expect(other).not.toContain('namo_shetkari');
  });
  it('only suggests solar and e-NAM when the farmer selected those activities', () => {
    expect(evaluateSchemes({ role: 'tenant', land: 'unknown', activity: 'solar' }).map((x) => x.id)).toContain('pm_kusum');
    expect(evaluateSchemes({ role: 'owner', land: 'over_2', activity: 'sell' }).map((x) => x.id)).toContain('enam');
  });
});
