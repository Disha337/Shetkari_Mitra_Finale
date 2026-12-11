const KEY = 'shetkari.diary.v1';
export const DEMO_DIARY_KEY = 'shetkari.demo.diary.v1';
/** localStorage wrapped in try/catch with in-memory fallback; `persistent` drives a visible UI note. */
export function createStore(ls, key = KEY) {
  let mem = []; let ok = true;
  try { ls = ls ?? globalThis.localStorage; ls.setItem('__t', '1'); ls.removeItem('__t'); } catch { ok = false; }
  const read = () => {
    let a; try { a = ok ? JSON.parse(ls.getItem(key) || '[]') : mem; } catch { return []; }
    if (!Array.isArray(a)) return [];
    // Move legacy sample entries out of the real diary once; preserve genuine saved records.
    if (key === KEY && ok && a.some((e) => e?.sample)) {
      try {
        const demo = JSON.parse(ls.getItem(DEMO_DIARY_KEY) || '[]');
        const oldSamples = a.filter((e) => e?.sample); const real = a.filter((e) => !e?.sample);
        ls.setItem(DEMO_DIARY_KEY, JSON.stringify([...(Array.isArray(demo) ? demo : []), ...oldSamples.map((row) => ({ ...row, demo: true }))]));
        ls.setItem(KEY, JSON.stringify(real)); a = real;
      } catch { /* leave the original value untouched if migration storage fails */ }
    }
    return a.map((e) => ({ note: '', ...e }));
  };
  const write = (a) => { if (!ok) { mem = a; return false; } try { ls.setItem(key, JSON.stringify(a)); return true; } catch { ok = false; mem = a; return false; } };
  const mk = (e, sample = false, i = 0) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    crop: e.crop, activity: e.activity, date: e.date, ordinal: e.ordinal ?? null, note: String(e.note || '').trim().slice(0, 160), sample, demo: e.demo === true || sample, createdAt: Date.now() + i });
  return {
    get persistent() { return ok; },
    list: read,
    add(e) { if (key === DEMO_DIARY_KEY && e.demo !== true && e.sample !== true) return null; const entry = { ...mk(e), sample: !!e.sample, demo: e.demo === true || e.sample === true }; write([...read(), entry]); return entry; },
    replaceAll(entries) {
      if (!Array.isArray(entries) || (key !== DEMO_DIARY_KEY && entries.some((e) => e.demo === true || e.sample === true)) || (key === DEMO_DIARY_KEY && entries.some((e) => e.demo !== true && e.sample !== true))) return false;
      const replacement = entries.map((e, i) => ({ ...mk(e, e.sample === true || e.demo === true, i), ...(typeof e.id === 'string' && e.id ? { id: e.id } : {}), sample: e.sample === true || e.demo === true, demo: e.demo === true || e.sample === true, ...(Number.isFinite(e.createdAt) ? { createdAt: e.createdAt } : {}) }));
      return write(replacement);
    },
    clear() { write([]); },
    update(id, patch) { const a = read(); const i = a.findIndex((e) => e.id === id); if (i < 0) return null;
      const { crop = a[i].crop, activity = a[i].activity, date = a[i].date, note = a[i].note || '' } = patch; a[i] = { ...a[i], crop, activity, date, note: String(note).trim().slice(0, 160) }; write(a); return a[i]; },
    remove(id) { const a = read(); const n = a.filter((e) => e.id !== id); if (n.length === a.length) return false; write(n); return true; },
    addDemo(today, addDays) {
      if (key !== DEMO_DIARY_KEY) return false;
      if (read().some((e) => e.sample)) return false;
      const demo = [
        { crop: 'sugarcane', activity: 'irrigation', date: '2026-12-09' },
        { crop: 'cotton', activity: 'inspection', date: '2026-12-08' },
        { crop: 'maize', activity: 'inspection', date: '2026-12-07' },
        { crop: 'jowar', activity: 'weeding', date: '2026-12-06' },
        { crop: 'wheat', activity: 'sowing', date: '2026-12-05' },
        { crop: 'vegetable', activity: 'irrigation', date: '2026-12-04' },
      ].map((e, i) => ({ ...mk({ ...e, sample: true }, true, i), sample: true }));
      write([...read(), ...demo]); return true;
    },
  };
}
