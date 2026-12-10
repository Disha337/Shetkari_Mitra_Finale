import { t } from '../i18n/index.js';
const first = (a, n) => (Array.isArray(a) ? a : []).slice(0, n);
/** Short spoken version of a photo result (the full text is always shown on screen). */
export function spokenPhoto(r, lang) {
  if (r.notAPlantPhoto) return t(lang, 'photo.notPlant');
  const crop = r.likelyCrop && r.likelyCrop.toLowerCase() !== 'unknown' ? t(lang, 'photo.spokenCrop', { crop: r.likelyCrop, confidence: Math.round((r.cropConfidence || 0) * 100) }) : '';
  return [crop, ...first(r.observations, 2), ...first(r.possibleExplanations, 2), r.uncertainty, ...first(r.safeNextSteps, 2), r.referral || t(lang, 'photo.kvk'), r.expertConfirmation].filter(Boolean).join(' ');
}
/** One-line memory of an answer for follow-up context (bounded). */
export const summarizePhoto = (r) => [...first(r.observations, 3), r.uncertainty].filter(Boolean).join(' ').slice(0, 700);
