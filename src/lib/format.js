import { t } from '../i18n/index.js';
import { daysBetween } from './dateUtils.js';
const ORD_MR = { 1: 'पहिली', 2: 'दुसरी', 3: 'तिसरी', 4: 'चौथी' };
export const CROPS = ['cotton', 'sugarcane', 'maize', 'jowar', 'wheat', 'soybean', 'onion', 'tomato', 'brinjal', 'vegetable', 'other'];
export const ACTS = ['sowing', 'irrigation', 'fertilizer', 'spraying', 'weeding', 'harvesting', 'ploughing', 'inspection', 'labour', 'other'];
export const cropName = (lang, id) => t(lang, `crop.${id}`);
export const actName = (lang, id) => t(lang, `act.${id}`);
export const ordLabel = (lang, n) => (!n ? '' : lang === 'mr' ? ORD_MR[n] || `${n}वी` : `#${n}`);
export function dateText(lang, iso, today) {
  const n = daysBetween(iso, today);
  if (n === 0) return t(lang, 'diary.today'); if (n === 1) return t(lang, 'diary.yesterday');
  return `${iso} (${t(lang, 'diary.daysAgo', { n })})`;
}
export const filterByCrop = (entries, crop) => entries.filter((e) => !crop || e.crop === crop);
