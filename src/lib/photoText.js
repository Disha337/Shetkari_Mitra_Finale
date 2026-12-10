import { t } from '../i18n/index.js';
const first = (a, n) => (Array.isArray(a) ? a : []).slice(0, n);
export function appendPhotoAnswer(followUps, question, answer, max = 3) {
  const rows = Array.isArray(followUps) ? followUps : [];
  if (rows.length >= max || !String(answer || '').trim()) return rows.slice(0, max);
  return [...rows.slice(0, max - 1), { q: String(question || '').slice(0, 240), a: String(answer).trim().slice(0, 800) }];
}
/** Short spoken version of a photo result (the full text is always shown on screen). */
export function spokenPhoto(r, lang) {
  if (r.notAPlantPhoto) return t(lang, 'photo.notPlant');
  const crop = r.likelyCrop && r.likelyCrop.toLowerCase() !== 'unknown' ? t(lang, 'photo.spokenCrop', { crop: r.likelyCrop, confidence: Math.round((r.cropConfidence || 0) * 100) }) : '';
  return [crop, r.likelyProblem, r.visibleEvidence, ...first(r.whyItHappened, 1), ...first(r.doNow, 1), ...first(r.prevention, 1), ...first(r.monitor, 1), r.expertReferral || t(lang, 'photo.kvk')].filter(Boolean).join(' ');
}
/** One-line memory of an answer for follow-up context (bounded). */
export const summarizePhoto = (r) => [r.likelyCrop, r.likelyProblem, r.visibleEvidence, ...first(r.doNow, 2)].filter(Boolean).join(' ').slice(0, 700);
