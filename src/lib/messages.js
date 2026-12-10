import { daysBetween } from './dateUtils.js';
export const CROP_MR = { cotton: 'कापूस', maize: 'मका', sugarcane: 'ऊस', jowar: 'ज्वारी', wheat: 'गहू', soybean: 'सोयाबीन', tomato: 'टोमॅटो', onion: 'कांदा', brinjal: 'वांगी', other: 'इतर पीक' };
export const ACT_MR = { sowing: 'पेरणी', irrigation: 'पाणी', fertilizer: 'खत', spraying: 'फवारणी', weeding: 'निंदणी', harvesting: 'काढणी', ploughing: 'नांगरणी', labour: 'मजुरीचे काम', other: 'इतर काम' };
export const ORD_MR = { 1: 'पहिली', 2: 'दुसरी', 3: 'तिसरी', 4: 'चौथी' };
export const M = {
  notFound: 'या पिकासाठी नोंद सापडली नाही.',
  emptyDiary: 'तुमच्या वहीत अजून नोंद नाही.',
  askCrop: 'कोणत्या पिकाला?',
  askActivity: 'कोणते काम केले? (पेरणी, पाणी, खत, फवारणी, निंदणी, काढणी)',
  askYesNo: 'कृपया "हो" किंवा "नाही" म्हणा.',
};
export function dateLabel(iso, today) {
  const n = daysBetween(iso, today);
  if (n === 0) return 'आज';
  if (n === 1) return 'काल';
  return `${iso} (${n} दिवसांपूर्वी)`;
}
export function describeEntry(e, today) {
  const ord = e.ordinal ? `${ORD_MR[e.ordinal] || e.ordinal + 'वी'} ` : '';
  return `${CROP_MR[e.crop]}, ${ord}${ACT_MR[e.activity]}, ${dateLabel(e.date, today)}`;
}
export const confirmText = (e, today) => `नोंद: ${describeEntry(e, today)}. बरोबर आहे का?`;
