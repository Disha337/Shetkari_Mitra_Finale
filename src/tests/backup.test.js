import { describe, it, expect } from 'vitest';
import { createBackupPayload, parseBackupText, restoreBackup, BACKUP_FORMAT } from '../lib/backup.js';
import { createStore, DEMO_DIARY_KEY } from '../lib/storage.js';
import { createLedger, DEMO_LEDGER_KEY } from '../lib/ledger.js';

const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key), data }; };
const goodBackup = () => ({ format: BACKUP_FORMAT, version: 1, exportedAt: '2026-12-10T00:00:00.000Z',
  diary: [{ id: 'diary-1', crop: 'onion', activity: 'irrigation', date: '2026-12-09', ordinal: null, note: 'Irrigated', createdAt: 10 }],
  ledger: [{ id: 'ledger-1', type: 'income', amount: 30000, note: 'Onion sale', date: '2026-12-09', crop: 'onion', category: 'crop_sale', confirmed: true, quantity: 10, unit: 'quintal', pricePerUnit: 3000, createdAt: 11 }],
});

describe('local record backup and restore', () => {
  it('exports real and demo rows with the demo flag, excluding pending, incomplete and cancelled rows', () => {
    const payload = createBackupPayload(
      { list: () => [{ id: 'd1', crop: 'onion', activity: 'irrigation', date: '2026-12-09', sample: false }, { id: 'demo', crop: 'cotton', activity: 'inspection', date: '2026-12-08', sample: true }] },
      { list: () => [
        { id: 'saved', type: 'expense', amount: 3, date: '2026-12-09', crop: 'onion', category: 'fertilizer', confirmed: true, sample: false },
        { id: 'sample', type: 'income', amount: 5, date: '2026-12-09', crop: 'cotton', category: 'crop_sale', confirmed: true, sample: true },
        { id: 'pending', type: 'expense', amount: 9, confirmed: false }, { id: 'cancelled', type: 'expense', amount: 1, confirmed: true, status: 'cancelled' },
      ] }, '2026-12-10T00:00:00.000Z');
    expect(payload.diary.map((r) => r.id)).toEqual(['d1', 'demo']); expect(payload.diary.find((r) => r.id === 'demo').demo).toBe(true);
    expect(payload.ledger.map((r) => r.id)).toEqual(['saved', 'sample']); expect(payload.ledger.find((r) => r.id === 'sample').demo).toBe(true);
    expect(parseBackupText(JSON.stringify(payload))).toMatchObject({ ok: true });
  });

  it('validates JSON and rejects malformed, pending, sample, and invalid-date imports', () => {
    expect(parseBackupText('{')).toMatchObject({ ok: false, error: 'json' });
    for (const patch of [
      { diary: [{ ...goodBackup().diary[0], sample: true }] },
      { ledger: [{ ...goodBackup().ledger[0], confirmed: false }] },
      { ledger: [{ ...goodBackup().ledger[0], status: 'pending' }] },
      { diary: [{ ...goodBackup().diary[0], date: '2026-02-31' }] },
      { ledger: [{ ...goodBackup().ledger[0], category: 'fertilizer' }] },
    ]) expect(parseBackupText(JSON.stringify({ ...goodBackup(), ...patch })).ok).toBe(false);
  });

  it('requires explicit confirmation before replacing real records and preserves separate demo storage', () => {
    const diaryLs = memory(); const ledgerLs = memory(); const demoDiaryLs = memory(); const demoLedgerLs = memory();
    const store = createStore(diaryLs); const ledger = createLedger(ledgerLs);
    const demoStore = createStore(demoDiaryLs, DEMO_DIARY_KEY); const demoLedger = createLedger(demoLedgerLs, DEMO_LEDGER_KEY);
    store.add({ crop: 'cotton', activity: 'inspection', date: '2026-12-01', note: 'real old' });
    ledger.add({ type: 'income', amount: 800, date: '2026-12-01', crop: 'cotton', category: 'crop_sale', confirmed: true });
    demoStore.add({ crop: 'maize', activity: 'irrigation', date: '2026-12-02', sample: true });
    demoLedger.add({ type: 'expense', amount: 90, date: '2026-12-02', crop: 'maize', category: 'seeds', confirmed: true, sample: true });
    const backup = goodBackup();
    const preview = restoreBackup(backup, { store, ledger });
    expect(preview).toMatchObject({ ok: true, needsConfirmation: true, counts: { diary: 1, ledger: 1 } });
    expect(store.list()[0].crop).toBe('cotton'); expect(ledger.list()[0].amount).toBe(800);
    expect(restoreBackup(backup, { store, ledger, confirmed: true })).toMatchObject({ ok: true, restored: { diary: 1, ledger: 1 } });
    expect(store.list()[0]).toMatchObject({ id: 'diary-1', crop: 'onion', sample: false });
    expect(ledger.list()[0]).toMatchObject({ id: 'ledger-1', amount: 30000, confirmed: true, sample: false, quantity: 10, unit: 'quintal', pricePerUnit: 3000 });
    expect(demoStore.list()).toHaveLength(1); expect(demoLedger.list()).toHaveLength(1);
    expect(demoStore.replaceAll(backup.diary)).toBe(false); expect(demoLedger.replaceAll(backup.ledger)).toBe(false);
  });

  it('round-trips demo flags into demo storage while leaving real records separate', () => {
    const realDiaryLs = memory(); const realLedgerLs = memory(); const demoDiaryLs = memory(); const demoLedgerLs = memory();
    const store = createStore(realDiaryLs); const ledger = createLedger(realLedgerLs);
    const demoStore = createStore(demoDiaryLs, DEMO_DIARY_KEY); const demoLedger = createLedger(demoLedgerLs, DEMO_LEDGER_KEY);
    store.add({ crop: 'cotton', activity: 'sowing', date: '2026-12-01' });
    demoStore.add({ crop: 'onion', activity: 'irrigation', date: '2026-12-02', demo: true });
    demoLedger.add({ type: 'expense', amount: 100, date: '2026-12-02', crop: 'onion', category: 'seeds', confirmed: true, demo: true });
    const payload = createBackupPayload({ list: () => [...store.list(), ...demoStore.list()] }, { list: () => [...ledger.list(), ...demoLedger.list()] }, '2026-12-10T00:00:00.000Z');
    expect(payload.diary.find((row) => row.demo)).toBeTruthy(); expect(payload.ledger.find((row) => row.demo)).toBeTruthy();
    expect(restoreBackup(payload, { store, ledger, demoStore, demoLedger, confirmed: true })).toMatchObject({ ok: true });
    expect(store.list().every((row) => !row.demo)).toBe(true); expect(demoStore.list().every((row) => row.demo)).toBe(true);
    expect(demoLedger.list().every((row) => row.demo)).toBe(true);
  });
});
