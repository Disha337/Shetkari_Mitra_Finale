// Structured agronomy data per crop. EVERY field starts unavailable (value:null). Nothing numeric is stored.
// A value may only be added with a real `source` and status 'verified' | 'unverified'.
// Regional fields accept byRegion:{konkan|north|western|marathwada|vidarbha:{value,source,status}}.
import { CROPS } from './crops.js';
import { DATA } from './agronomyData.js';
export const FIELDS = ['soil', 'climate', 'sowingSeason', 'sowingWindow', 'landPreparation', 'seedTreatment', 'varieties', 'seedRate',
  'spacing', 'fertilizerManagement', 'irrigation', 'weedManagement', 'growthStages', 'harvesting', 'commonPests', 'commonDiseases', 'nutrientDeficiencies'];
export const REGIONAL = new Set(['sowingWindow', 'varieties', 'seedRate', 'fertilizerManagement', 'irrigation', 'commonPests', 'commonDiseases']);
const blank = (f) => ({ value: null, source: null, status: 'unavailable', ...(REGIONAL.has(f) ? { byRegion: {} } : {}) });
const AGRONOMY = Object.fromEntries(CROPS.map((c) => {
  const o = Object.fromEntries(FIELDS.map((f) => [f, blank(f)]));
  o.sowingSeason = { value: c.season, source: 'Shetkari Mitra internal classification (crops.js); not from a university source', status: 'unverified' };
  for (const [k, patch] of Object.entries(DATA[c.id] || {})) o[k] = { ...o[k], ...patch };
  return [c.id, o];
}));
export const getAgronomy = (id) => AGRONOMY[id] || null;
export const isPopulated = (f) => f.value !== null || Object.values(f.byRegion || {}).some((r) => r.value !== null);
