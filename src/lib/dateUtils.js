const parts = (s) => { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; };
const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => new Date(...parts(s));
export const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const daysBetween = (a, b) => Math.round((Date.UTC(...parts(b)) - Date.UTC(...parts(a))) / 864e5);
export const todayISO = () => toISO(new Date());

const MONTHS = { 'जानेवारी': 1, 'फेब्रुवारी': 2, 'मार्च': 3, 'एप्रिल': 4, 'मे': 5, 'जून': 6, 'जुलै': 7,
  'ऑगस्ट': 8, 'सप्टेंबर': 9, 'ऑक्टोबर': 10, 'नोव्हेंबर': 11, 'डिसेंबर': 12 };
const NUMW = { 'एक': 1, 'दोन': 2, 'तीन': 3, 'चार': 4, 'पाच': 5, 'सहा': 6, 'सात': 7, 'आठ': 8, 'नऊ': 9, 'दहा': 10 };

/** tokens: normalized (ASCII digits). Returns { date: 'YYYY-MM-DD', found } */
export function parseDate(tokens, today) {
  const text = tokens.join(' ');
  const ago = text.match(/(\d+|एक|दोन|तीन|चार|पाच|सहा|सात|आठ|नऊ|दहा)\s+दिवस\S*/);
  if (ago) {
    const n = /^\d+$/.test(ago[1]) ? Number(ago[1]) : NUMW[ago[1]];
    return { date: addDays(today, -n), found: true };
  }
  for (let i = 1; i < tokens.length; i++) {
    if (MONTHS[tokens[i]] && /^\d{1,2}$/.test(tokens[i - 1])) {
      const [ty] = parts(today);
      const mk = (y) => toISO(new Date(y, MONTHS[tokens[i]] - 1, Number(tokens[i - 1])));
      let iso = mk(ty);
      if (iso > today) iso = mk(ty - 1);
      return { date: iso, found: true };
    }
  }
  if (tokens.includes('परवा')) return { date: addDays(today, -2), found: true };
  if (tokens.some((t) => t === 'काल' || t === 'yesterday')) return { date: addDays(today, -1), found: true };
  if (tokens.some((t) => t === 'आज' || t === 'आजच' || t === 'today')) return { date: today, found: true };
  return { date: today, found: false };
}
