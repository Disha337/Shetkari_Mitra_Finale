import { describe, it, expect } from 'vitest';
import { loadReminder, saveReminder, reminderDue, markShown, markOptOut } from '../lib/reminder.js';
const H = 3600e3, NOW = new Date(2026, 11, 7, 10, 0, 0).getTime();
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const e = (hoursAgo, extra = {}) => ({ id: 'x', createdAt: NOW - hoursAgo * H, ...extra });
describe('48-hour reminder', () => {
  it('not due when the last entry is under 48 h old', () => expect(reminderDue({ entries: [e(47)], state: { firstOpen: NOW - 500 * H }, now: NOW })).toBe(false));
  it('due when the last entry is 48 h or older', () => { expect(reminderDue({ entries: [e(48)], state: { firstOpen: NOW - 500 * H }, now: NOW })).toBe(true); expect(reminderDue({ entries: [e(100), e(60)], state: {}, now: NOW })).toBe(true); });
  it('uses the NEWEST entry', () => expect(reminderDue({ entries: [e(100), e(1)], state: {}, now: NOW })).toBe(false));
  it('demo/sample entries do not count as a diary entry', () => expect(reminderDue({ entries: [e(1, { sample: true })], state: { firstOpen: NOW - 100 * H }, now: NOW })).toBe(true));
  it('first-time user: opening the app is not an entry, so counted from first open', () => {
    expect(reminderDue({ entries: [], state: { firstOpen: NOW - 10 * H }, now: NOW })).toBe(false); expect(reminderDue({ entries: [], state: { firstOpen: NOW - 49 * H }, now: NOW })).toBe(true);
  });
  it('opt-out stops it for good', () => { const st = markOptOut({ firstOpen: 0 }, NOW); expect(st.optOut).toBe(true); expect(reminderDue({ entries: [], state: st, now: NOW + 1000 * H })).toBe(false); });
  it('at most once a day, due again the next day', () => {
    const st = markShown({ firstOpen: 0 }, NOW); expect(reminderDue({ entries: [], state: st, now: NOW + 2 * H })).toBe(false); expect(reminderDue({ entries: [], state: st, now: NOW + 24 * H })).toBe(true);
  });
  it('persists first open and state in localStorage; opening again does not reset the clock', () => {
    const ls = mem(); const a = loadReminder(ls, 1000); expect(a.firstOpen).toBe(1000); const b = loadReminder(ls, 9999); expect(b.firstOpen).toBe(1000);
    saveReminder(markOptOut(b, NOW), ls); expect(loadReminder(ls, NOW).optOut).toBe(true);
  });
  it('survives broken storage', () => { const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } }; expect(() => loadReminder(bad, 5)).not.toThrow(); expect(saveReminder({}, bad)).toBe(false); });
});
