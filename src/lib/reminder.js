// In-app diary reminder. Shown only when the app is opened; a web app cannot notify a closed phone.
const KEY = 'shetkari.reminder.v1';
const H48 = 48 * 3600 * 1000;
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function loadReminder(ls = globalThis.localStorage, now = Date.now()) {
  let s = {};
  try { s = JSON.parse(ls.getItem(KEY) || '{}') || {}; } catch { s = {}; }
  if (!s.firstOpen) { s.firstOpen = now; saveReminder(s, ls); }
  return s;
}
export function saveReminder(s, ls = globalThis.localStorage) { try { ls.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
/**
 * Eligible when: not opted out, not already shown today, and no REAL saved diary entry for 48 h.
 * Baseline = newest entry's createdAt, or the first time the app was opened if there are none.
 * Demo/sample entries do not count. Opening the app is never an entry.
 */
export function reminderDue({ entries = [], state = {}, now = Date.now() }) {
  if (state.optOut) return false;
  if (state.lastShown && state.lastShown === dayKey(now)) return false;
  const real = entries.filter((e) => !e.sample && Number.isFinite(e.createdAt));
  const base = real.length ? Math.max(...real.map((e) => e.createdAt)) : (state.firstOpen ?? now);
  return now - base >= H48;
}
export const markShown = (state, now = Date.now()) => ({ ...state, lastShown: dayKey(now) });
export const markOptOut = (state, now = Date.now()) => ({ ...markShown(state, now), optOut: true });
