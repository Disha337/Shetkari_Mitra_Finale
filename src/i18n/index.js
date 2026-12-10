import mr from './mr.js'; import hi from './hi.js'; import en from './en.js';
export const LANGS = ['mr', 'hi', 'en'];
export const DICT = { mr, hi, en };
export const SPEECH_LANG = { mr: 'mr-IN', hi: 'hi-IN', en: 'en-IN' };
const LKEY = 'shetkari.lang.v1';
/** t('mr','key',{n:3}); falls back to Marathi, then the key itself. */
export function t(lang, key, vars) {
  let s = DICT[lang]?.[key] ?? DICT.mr[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
export function loadLang(ls = globalThis.localStorage) {
  try { const v = ls?.getItem(LKEY); return LANGS.includes(v) ? v : 'mr'; } catch { return 'mr'; }
}
export function saveLang(lang, ls = globalThis.localStorage) {
  if (!LANGS.includes(lang)) return false;
  try { ls?.setItem(LKEY, lang); return true; } catch { return false; }
}
