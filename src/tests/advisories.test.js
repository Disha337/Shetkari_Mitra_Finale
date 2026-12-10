import { describe, it, expect } from 'vitest';
import { ADVISORIES, matchAdvisories } from '../data/advisories.js';

describe('advisory table safety', () => {
  it('ships the five requested starter entries as unverified with empty active lists and no source claims', () => {
    expect(ADVISORIES.map((entry) => `${entry.crop}:${entry.problem}`)).toEqual(['maize:fall armyworm', 'gram:gram pod borer', 'onion:onion thrips', 'cotton:cotton bollworm', 'tomato:tomato fruit borer']);
    for (const entry of ADVISORIES) expect(entry).toMatchObject({ actives: [], verified: false, source: { name: null, year: null, page: null, url: null }, reviewedBy: null, lastChecked: null });
  });
  it('returns only matching crop and problem entries, and nothing for a nonmatching problem', () => {
    expect(matchAdvisories('कांद्यावर thrips दिसत आहेत').map((entry) => entry.crop)).toEqual(['onion']);
    expect(matchAdvisories('Maize fall armyworm damage').map((entry) => entry.crop)).toEqual(['maize']);
    expect(matchAdvisories('onion aphid').map((entry) => entry.crop)).toEqual([]);
  });
});
