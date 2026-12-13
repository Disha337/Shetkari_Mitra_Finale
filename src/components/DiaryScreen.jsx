import React, { useEffect, useRef, useState } from 'react';
import { addDays, todayISO } from '../lib/dateUtils.js';
import { listen, getSR, speech } from '../lib/speech.js';
import { CROPS, ACTS, cropName, actName, ordLabel, dateText, filterByCrop } from '../lib/format.js';
import { parse } from '../lib/parser.js';
import { parseLedgerText, parseLocalAmount, parseCorrectionAmount, computeIncomeTotal } from '../lib/financeParser.js';
import { classifyConfirmation, createSaveOnce, amountForSpeech, applyFinanceVoiceCorrection } from '../lib/voiceConfirmation.js';
import { VoiceConfirmationControls } from './VoiceConfirmationControls.jsx';
import { totals } from '../lib/ledger.js';
import { filterLedger, cropBreakdown, topCropRows, ledgerObservations } from '../lib/ledgerSummary.js';

const LEDGER_CROPS = ['cotton', 'sugarcane', 'maize', 'jowar', 'wheat', 'soybean', 'onion', 'tomato', 'brinjal', 'vegetable', 'other'];
const EXPENSE_CATEGORIES = ['seeds', 'fertilizer', 'pesticide', 'labour', 'irrigation', 'transport', 'machinery', 'fuel', 'other'];
const INCOME_CATEGORIES = ['crop_sale', 'other'];
const inr = (n) => `${Number(n || 0) < 0 ? '-₹' : '₹'}${Math.abs(Number(n || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function EntryRow({ e, tr, lang, store, refresh }) {
  const [mode, setMode] = useState('view'); const [d, setD] = useState(e);
  if (mode === 'edit') return (<div className="entry col">
    <label className="fld">{tr('diary.crop')}<select value={d.crop} onChange={(x) => setD({ ...d, crop: x.target.value })}>{CROPS.map((c) => <option key={c} value={c}>{cropName(lang, c)}</option>)}</select></label>
    <label className="fld">{tr('diary.activity')}<select value={d.activity} onChange={(x) => setD({ ...d, activity: x.target.value })}>{ACTS.map((a) => <option key={a} value={a}>{actName(lang, a)}</option>)}</select></label>
    <label className="fld">{tr('diary.date')}<input type="date" value={d.date} onChange={(x) => setD({ ...d, date: x.target.value })} /></label>
    <label className="fld">{tr('diary.note')}<textarea rows={2} value={d.note || ''} onChange={(x) => setD({ ...d, note: x.target.value })} /></label>
    <div className="row"><button type="button" className="b" disabled={!d.date} onClick={() => { store.update(e.id, d); refresh(); setMode('view'); }}>{tr('diary.save')}</button><button type="button" className="b light" onClick={() => { setD(e); setMode('view'); }}>{tr('diary.cancel')}</button></div></div>);
  return (<div className="entry col">
    <div><b>{cropName(lang, e.crop)} — {ordLabel(lang, e.ordinal)} {actName(lang, e.activity)}</b> {(e.demo || e.sample) && <span className="tag">{tr('demo.tag')}</span>}<br /><small>{dateText(lang, e.date, todayISO())}</small>{e.note && <p>{e.note}</p>}</div>
    {mode === 'del' ? <div className="row"><span className="grow">{tr('diary.deleteAsk')}</span><button type="button" className="b no" onClick={() => { store.remove(e.id); refresh(); }}>{tr('common.yes')}</button><button type="button" className="b light" onClick={() => setMode('view')}>{tr('common.no')}</button></div>
      : <div className="row"><button type="button" className="b light" onClick={() => setMode('edit')}>✏️ {tr('diary.edit')}</button><button type="button" className="b light" onClick={() => setMode('del')}>🗑️ {tr('diary.delete')}</button></div>}
  </div>);
}

function DiaryCapture({ store, refresh, tr, lang }) {
  const [text, setText] = useState(''); const [pending, setPending] = useState(null); const [status, setStatus] = useState('idle'); const [error, setError] = useState(''); const [aiBusy, setAiBusy] = useState(false); const [retryable, setRetryable] = useState(false);
  const stop = useRef(null); const saving = useRef(false); const aiController = useRef(null);
  const useLocalFallback = (p, raw) => {
    if (p.intent !== 'entry') return false;
    setPending({ crop: p.crop || '', activity: p.activity || '', date: p.date || todayISO(), dateFound: p.dateFound, ordinal: p.ordinal, note: String(raw).trim().slice(0, 160), raw: String(raw).trim().slice(0, 300) }); setStatus('confirm'); return true;
  };
  const review = async (raw) => {
    if (aiController.current || !raw.trim()) return;
    setError(''); setRetryable(false); const p = parse(raw, todayISO());
    if (p.intent === 'entry' && p.crop && p.activity) {
      setPending({ crop: p.crop, activity: p.activity, date: p.date || todayISO(), dateFound: p.dateFound, ordinal: p.ordinal, note: String(raw).trim().slice(0, 160), raw: String(raw).trim().slice(0, 300) }); setStatus('confirm'); return;
    }
    const controller = new AbortController(); aiController.current = controller; setAiBusy(true); let timedOut = false;
    try {
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 60000); let response; let payload;
      try { response = await fetch('/api/entry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: raw, language: lang }), signal: controller.signal }); payload = await response.json().catch(() => null); }
      finally { clearTimeout(timer); }
      if (!response.ok || !payload?.ok || !payload.result) { setRetryable(['timeout', 'overloaded', 'network', 'empty', 'bad_json'].includes(payload?.error)); useLocalFallback(p, raw); setError(tr('diary.aiFailed')); return; }
      const ai = payload.result;
      if (ai.kind !== 'activity') { useLocalFallback(p, raw); setError(tr('diary.aiUnclear')); return; }
      const ruleDate = p.intent === 'entry' && p.dateFound ? p.date : null;
      const dateFound = Boolean(ruleDate || ai.date_offset_days !== null);
      setPending({ crop: p.intent === 'entry' ? (p.crop || ai.crop || '') : (ai.crop || ''), activity: p.intent === 'entry' ? (p.activity || '') : '', date: ruleDate || (ai.date_offset_days !== null ? addDays(todayISO(), ai.date_offset_days) : todayISO()), dateFound, ordinal: p.ordinal, note: String(raw).trim().slice(0, 160), raw: String(raw).trim().slice(0, 300) }); setStatus('confirm');
    } catch (e) { if (timedOut || e?.name !== 'AbortError') { setRetryable(true); useLocalFallback(p, raw); setError(tr('diary.aiFailed')); } }
    finally { if (aiController.current === controller) { aiController.current = null; setAiBusy(false); } }
  };
  const cancelAI = () => { aiController.current?.abort(); aiController.current = null; setAiBusy(false); setError(''); setRetryable(false); };
  const startVoice = () => {
    if (!getSR()) { setError(tr('home.noSpeech')); return; }
    stop.current?.(); setText(''); setPending(null); setError(''); setStatus('listening');
    stop.current = listen({ lang, onInterim: (v) => setText(v), onResult: (v) => { setText(v); setStatus('idle'); review(v); }, onError: () => { setStatus('idle'); setError(tr('err.other')); } });
  };
  const edit = (key, value) => setPending((p) => ({ ...p, [key]: value }));
  const save = () => { if (saving.current || !pending?.crop || !pending?.activity || !pending?.date) return; saving.current = true; setStatus('saving'); store.add(pending); refresh(); setPending(null); setText(''); setStatus('idle'); saving.current = false; };
  return <section className="card" aria-label={tr('diary.capture')}>
    <h3>{tr('diary.capture')}</h3><label className="fld">{tr('diary.voiceOrText')}<textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('diary.example')} /></label>
    <div className="row"><button type="button" className="b" disabled={status === 'listening' || status === 'saving' || aiBusy} onClick={startVoice}>🎤 {status === 'listening' ? tr('state.listening') : tr('diary.speak')}</button><button type="button" className="b light" disabled={!text.trim() || status === 'saving' || aiBusy} onClick={() => review(text)}>{tr('diary.review')}</button></div>
    {aiBusy && <div className="working" role="status"><p>{tr('diary.aiWorking')}</p><button type="button" className="b no" onClick={cancelAI}>{tr('diary.aiCancel')}</button></div>}
    {error && <p className="small err" role="alert">{error}</p>}{retryable && !aiBusy && error === tr('diary.aiFailed') && <button type="button" className="b light" onClick={() => review(text)}>{tr('diary.aiRetry')}</button>}
    {pending && <div className="card confirm"><p><b>{tr('diary.confirmTitle')}</b></p><p className="small">{tr('diary.originalText')}: {pending.raw}</p>
      <label className="fld">{tr('diary.crop')}<select value={pending.crop} onChange={(e) => edit('crop', e.target.value)}><option value="">{tr('diary.choose')}</option>{CROPS.map((c) => <option key={c} value={c}>{cropName(lang, c)}</option>)}</select></label>
      <label className="fld">{tr('diary.activity')}<select value={pending.activity} onChange={(e) => edit('activity', e.target.value)}><option value="">{tr('diary.choose')}</option>{ACTS.map((a) => <option key={a} value={a}>{actName(lang, a)}</option>)}</select></label>
      <label className="fld">{tr('diary.date')}<input type="date" value={pending.date} onChange={(e) => edit('date', e.target.value)} /></label>
      <label className="fld">{tr('diary.note')}<textarea rows={2} value={pending.note} onChange={(e) => edit('note', e.target.value)} /></label>
      {!pending.dateFound && <p className="small">{tr('diary.dateDefaultNotice')}</p>}
      <div className="row"><button type="button" className="b" disabled={!pending.crop || !pending.activity || !pending.date || status === 'saving'} onClick={save}>{status === 'saving' ? tr('diary.saving') : `✅ ${tr('diary.save')}`}</button><button type="button" className="b no" onClick={() => { setPending(null); setStatus('idle'); }}>{tr('diary.cancel')}</button></div>
    </div>}
  </section>;
}

export function selectTransactionRows(records = [], { period = 'month', crop = '', type = 'all', today = todayISO() } = {}) {
  return filterLedger(records, { period, crop, today })
    .filter((row) => type === 'all' || row.type === type)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
}

function LedgerPanel({ ledger, recs, entries = [], refresh, tr, lang, demoMode, voiceConfirmationEnabled = false, initialLedgerText, onInitialLedgerTextConsumed }) {
  const [type, setType] = useState('expense'); const [amount, setAmount] = useState(''); const [note, setNote] = useState(''); const [date, setDate] = useState(todayISO()); const [quantity, setQuantity] = useState(''); const [unit, setUnit] = useState(''); const [pricePerUnit, setPricePerUnit] = useState('');
  const [crop, setCrop] = useState('other'); const [category, setCategory] = useState('other'); const [pending, setPending] = useState(null); const [voiceText, setVoiceText] = useState(initialLedgerText || '');
  const [err, setErr] = useState(''); const [saving, setSaving] = useState(false); const [aiBusy, setAiBusy] = useState(false); const [retryable, setRetryable] = useState(false); const [del, setDel] = useState(null); const [period, setPeriod] = useState('month'); const [filterCrop, setFilterCrop] = useState(''); const [transactionType, setTransactionType] = useState('all'); const [captureOpen, setCaptureOpen] = useState(Boolean(initialLedgerText)); const [editId, setEditId] = useState(null); const [editForm, setEditForm] = useState(null);
  const [view, setView] = useState('summary'); const [transactionLimit, setTransactionLimit] = useState(10); const [showAllExpenseCrops, setShowAllExpenseCrops] = useState(false); const [showAllIncomeCrops, setShowAllIncomeCrops] = useState(false); const [expandedCrop, setExpandedCrop] = useState(''); const [showAllCropExpense, setShowAllCropExpense] = useState(false); const [showAllCropIncome, setShowAllCropIncome] = useState(false);
  const stop = useRef(null); const saveLock = useRef(createSaveOnce()); const aiController = useRef(null); const voiceId = useRef(0); const [pendingVoiceKey, setPendingVoiceKey] = useState('');
  useEffect(() => { if (!initialLedgerText) return; setCaptureOpen(true); setVoiceText(initialLedgerText); onInitialLedgerTextConsumed?.(); }, [initialLedgerText, onInitialLedgerTextConsumed]);
  const filtered = filterLedger(recs, { period, crop: filterCrop, today: todayISO() });
  const tot = totals(filtered); const rs = selectTransactionRows(recs, { period, crop: filterCrop, type: transactionType, today: todayISO() });
  const visibleTransactions = rs.slice(0, transactionLimit);
  const labels = Object.fromEntries(LEDGER_CROPS.map((c) => [c, tr(c === 'other' ? 'crop.other' : `crop.${c}`)]));
  const breakdowns = cropBreakdown(filtered, { crops: labels, categories: Object.fromEntries([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => [c, tr(`ledger.category.${c}`)])), sale: tr('ledger.sale') });
  const expenseChartRows = topCropRows(breakdowns, 'expense', showAllExpenseCrops).filter((r) => r.expenseTotal > 0);
  const incomeChartRows = topCropRows(breakdowns, 'income', showAllIncomeCrops).filter((r) => r.incomeTotal > 0);
  const overviewRows = [...new Map([...expenseChartRows, ...incomeChartRows].map((row) => [row.crop, row])).values()].sort((a, b) => b.expenseTotal + b.incomeTotal - a.expenseTotal - a.incomeTotal || a.crop.localeCompare(b.crop));
  const activities = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 12);
  const observations = ledgerObservations(filtered, LEDGER_CROPS, labels, Object.fromEntries([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => [c, tr(`ledger.category.${c}`)])));
  const amountValue = (value) => { const parsed = parseLocalAmount(String(value ?? '')); return parsed ?? Number(String(value ?? '').replaceAll(',', '')); };
  const saveConfirmed = () => { if (saveLock.current.used) return { done: true }; if (!pending || !['expense', 'income'].includes(pending.type) || !(amountValue(pending.amount) > 0) || !pending.crop || !pending.date || pending.amountMismatch) return null; setSaving(true); const r = saveLock.current.run(() => ledger.add({ ...pending, amount: amountValue(pending.amount), quantity: pending.quantity ? Number(pending.quantity) : undefined, pricePerUnit: pending.pricePerUnit ? Number(pending.pricePerUnit) : undefined, confirmed: true }));
    if (!r) { saveLock.current.reset(); setErr(tr('ledger.saveFailed')); } else { setPending(null); setAmount(''); setNote(''); setQuantity(''); setUnit(''); setPricePerUnit(''); setVoiceText(''); refresh(); if (voiceConfirmationEnabled && !speech.muted) void speech.speak(tr(pending.type === 'income' ? 'ledger.savedIncome' : 'ledger.savedExpense'), lang); }
    setSaving(false); return r ? { done: true } : { failed: true }; };
  const financeVoiceResult = (transcript) => {
    const decision = classifyConfirmation(transcript);
    if (decision === 'yes') { const saved = saveConfirmed(); return saved?.failed ? { done: true } : saved || { prompt: tr('voiceConfirm.saveFailed') }; }
    if (decision === 'cancel') { void speech.speak(tr('ledger.cancelledNotSaved'), lang); setPending(null); return { done: true }; }
    const updated = applyFinanceVoiceCorrection(pending, transcript, todayISO());
    if (updated) {
      setPending(updated);
      return { prompt: tr('voiceConfirm.financePrompt', { type: tr(`ledger.${updated.type}`), amount: amountForSpeech(updated.amount, lang), crop: tr(updated.crop === 'other' ? 'crop.other' : `crop.${updated.crop}`), category: tr(`ledger.category.${updated.category || 'other'}`), date: updated.date === todayISO() ? tr('diary.today') : updated.date }), resetAttempts: true };
    }
    if (decision === 'no') { void speech.speak(tr('ledger.cancelledNotSaved'), lang); setPending(null); return { done: true }; }
    return { prompt: decision === 'change' ? tr('voiceConfirm.askCorrection') : tr('voiceConfirm.retry') };
  };
  const saveEdit = () => { if (!editId || !editForm || !(amountValue(editForm.amount) > 0) || !editForm.crop || !editForm.date) return; const saved = ledger.update(editId, { ...editForm, amount: amountValue(editForm.amount) }); if (!saved) { setErr(tr('ledger.badAmount')); return; } setEditId(null); setEditForm(null); refresh(); };
  const prepare = (candidate) => { setErr(''); if (!candidate || (candidate.type && !['expense', 'income'].includes(candidate.type))) { setErr(tr('ledger.notFinance')); return; } saveLock.current.reset(); voiceId.current += 1; setPendingVoiceKey(String(voiceId.current)); setPending({ ...candidate, type: candidate.type || '', amount: candidate.amount || '', crop: candidate.crop || '', confirmed: false }); };
  const extractText = async (raw) => {
    if (aiController.current || !raw.trim()) return;
    const p = parseLedgerText(raw, todayISO());
    if (p?.type) { prepare(p); if (!p.amount && !p.crop) setErr(tr('ledger.needAmountAndCrop')); else if (!p.amount) setErr(tr('ledger.needAmount')); else if (!p.crop) setErr(tr('ledger.needCrop')); return; }
    const spokenAmount = parseLocalAmount(raw);
    if (spokenAmount) { const details = parse(raw, todayISO()); prepare({ type: '', amount: spokenAmount, crop: details.crop || '', category: 'other', date: details.date || todayISO(), dateFound: details.dateFound, note: String(raw).trim().slice(0, 120), sourceText: String(raw).trim().slice(0, 300) }); setErr(tr('ledger.needType')); return; }
    const controller = new AbortController(); aiController.current = controller; setAiBusy(true); setErr(''); setRetryable(false);
    let timedOut = false;
    try {
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 60000);
      let response; let payload;
      try { response = await fetch('/api/entry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: raw, language: lang }), signal: controller.signal }); payload = await response.json().catch(() => null); }
      finally { clearTimeout(timer); }
      if (!response.ok || !payload?.ok || !payload.result) { setRetryable(['timeout', 'overloaded', 'network', 'empty', 'bad_json'].includes(payload?.error)); if (p) prepare(p); setErr(tr('ledger.aiFailed')); return; }
      const ai = payload.result;
      if (!['expense', 'income'].includes(ai.kind)) { if (p) prepare(p); setErr(tr('ledger.aiUnclear')); return; }
      const ruleDate = p?.dateFound ? p.date : null;
      const dateFound = Boolean(ruleDate || ai.date_offset_days !== null);
      const date = ruleDate || (ai.date_offset_days !== null ? addDays(todayISO(), ai.date_offset_days) : todayISO());
      const saleQuantity = p?.quantity ?? ai.quantity ?? ''; const saleUnit = p?.unit ?? ai.unit ?? ''; const salePrice = p?.pricePerUnit ?? ai.price_per_unit_inr ?? '';
      prepare({ ...(p || {}), type: p?.type || ai.kind, amount: computeIncomeTotal(p?.amount ?? ai.amount_inr, saleQuantity, saleUnit, salePrice) ?? '', crop: p?.crop || ai.crop || '', category: p?.category && p.category !== 'other' ? p.category : (ai.category || p?.category || 'other'), quantity: saleQuantity, unit: saleUnit, pricePerUnit: salePrice, date, dateFound, note: String(raw).trim().slice(0, 120), sourceText: String(raw).trim().slice(0, 300), confidence: ai.confidence });
    } catch (e) { if (timedOut) { setRetryable(true); if (p) prepare(p); setErr(tr('ledger.aiFailed')); } else if (e?.name !== 'AbortError') { setRetryable(true); if (p) prepare(p); setErr(tr('ledger.aiFailed')); } }
    finally { if (aiController.current === controller) { aiController.current = null; setAiBusy(false); } }
  };
  const cancelAI = () => { aiController.current?.abort(); aiController.current = null; setAiBusy(false); setErr(''); setRetryable(false); };
  const parseVoiceText = () => extractText(voiceText);
  const [captureVoiceState, setCaptureVoiceState] = useState('idle');
  const voice = () => { if (!getSR()) { setCaptureVoiceState('fallback'); setErr(tr('home.noSpeech')); return; } setVoiceText(''); setPending(null); setErr(''); speech.stop(); stop.current?.(); setCaptureVoiceState('listening'); stop.current = listen({ lang, onInterim: setVoiceText, onStart: () => setCaptureVoiceState('listening'), onResult: (v) => { setVoiceText(v); setCaptureVoiceState('processing'); void extractText(v).finally(() => setCaptureVoiceState('idle')); }, onError: (kind) => { setCaptureVoiceState('fallback'); setErr(tr(kind === 'denied' ? 'voiceConfirm.denied' : kind === 'unsupported' ? 'voiceConfirm.unsupported' : 'voiceConfirm.fallback')); } }); };
  const hasDemoRecords = recs.some((row) => row.demo === true || row.sample === true);
  const speakSummary = () => speech.speak(`${tr('ledger.totalIncome')} ${inr(tot.income)}. ${tr('ledger.totalExpense')} ${inr(tot.expense)}. ${tr('ledger.recordedDifference')} ${inr(tot.balance)}. ${tr('ledger.recordCount', { n: tot.count })}.${hasDemoRecords ? ` ${tr('demo.includedInTotals')}` : ''}`, lang);
  const categories = pending?.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const trCrop = (id) => tr(id === 'other' ? 'crop.other' : `crop.${id}`);
  if (view === 'farm') return <>
    <div className="finance-page-heading"><button type="button" className="b light" onClick={() => setView('summary')}>{tr('common.back')}</button><h2>{tr('ledger.farmSummary')}</h2></div>
    {hasDemoRecords && <p className="tag" role="status">{tr('demo.includedInTotals')}</p>}
    <section className="card"><div className="khrow"><span>{tr('ledger.totalIncome')}</span><b className="inc">{inr(tot.income)}</b></div><div className="khrow"><span>{tr('ledger.totalExpense')}</span><b className="exp">{inr(tot.expense)}</b></div>
      <div className="khrow tot"><span>{tr('ledger.recordedDifference')}</span><b>{inr(tot.balance)}</b></div>
      <p className="small">{tot.balance > 0 ? tr('ledger.recordedSurplus') : tot.balance < 0 ? tr('ledger.recordedDeficit') : tr('ledger.recordedEven')}</p>
      <p className="small">{tr('ledger.recordCount', { n: tot.count })}. {tr('ledger.incomplete')}</p>
      <button type="button" className="b light" onClick={speakSummary}>🔊 {tr('ledger.listen')}</button>
    </section>
    <section className="card"><h3>{tr('ledger.activities')}</h3>{activities.length ? activities.map((e) => <div className="entry" key={e.id}><b>{trCrop(e.crop)} · {tr(`act.${e.activity}`)}</b><span>{e.date}</span>{(e.demo || e.sample) && <span className="tag">{tr('demo.tag')}</span>}</div>) : <p className="small">{tr('diary.empty')}</p>}</section>
  </>;
  return <>
    <section className="card khata" aria-label={tr('ledger.khata')}><h2>📘 {tr('ledger.khata')}</h2>
      {hasDemoRecords && <p className="tag" role="status">{tr('demo.includedInTotals')}</p>}
      <div className="seg" role="group" aria-label={tr('ledger.period')}>
        {['week', 'month', 'year'].map((p) => <button key={p} type="button" aria-pressed={period === p} className={period === p ? 'on' : ''} onClick={() => { setPeriod(p); setTransactionLimit(10); }}>{tr(`ledger.${p}`)}</button>)}
      </div><label className="fld">{tr('ledger.cropFilter')}<select value={filterCrop} onChange={(e) => { setFilterCrop(e.target.value); setTransactionLimit(10); }}><option value="">{tr('diary.all')}</option>{LEDGER_CROPS.map((c) => <option key={c} value={c}>{trCrop(c)}</option>)}</select></label>
      <button type="button" className="b light" onClick={() => setView('farm')}>{tr('ledger.farmSummary')}</button>
    </section>
    <button type="button" className="b big" onClick={() => setCaptureOpen((open) => !open)}>＋ {tr('ledger.addRecord')}</button>
    {captureOpen && <section className="card"><h3>{tr('ledger.voiceOrText')}</h3><label className="fld">{tr('ledger.sayIt')}<textarea rows={2} value={voiceText} onChange={(e) => setVoiceText(e.target.value)} placeholder={tr('ledger.example')} /></label>
      <div className="row"><button type="button" className="b" disabled={aiBusy} onClick={voice}>🎤 {tr('ledger.speak')}</button><button type="button" className="b light" disabled={!voiceText.trim() || aiBusy} onClick={parseVoiceText}>{tr('ledger.review')}</button></div>
      {captureVoiceState !== 'idle' && <p className="small" role="status">{tr(`voiceConfirm.${captureVoiceState}`)}</p>}
      {aiBusy && <div className="working" role="status"><p>{tr('ledger.aiWorking')}</p><button type="button" className="b no" onClick={cancelAI}>{tr('ledger.aiCancel')}</button></div>}
      {err && <p className="small err" role="alert">{err}</p>}{!aiBusy && retryable && err === tr('ledger.aiFailed') && <button type="button" className="b light" onClick={parseVoiceText}>{tr('ledger.aiRetry')}</button>}
    </section>}
    <section className="card"><div className="finance-tiles"><article><span>{tr('ledger.totalIncome')}</span><b className="inc">{inr(tot.income)}</b></article><article><span>{tr('ledger.totalExpense')}</span><b className="exp">{inr(tot.expense)}</b></article><article><span>{tr('ledger.recordedDifference')}</span><b>{inr(tot.balance)}</b></article></div><p className="small">{tr('ledger.recordCount', { n: tot.count })}</p><p className="small">{tr('ledger.incomplete')}</p><button type="button" className="b light" onClick={speakSummary}>🔊 {tr('ledger.listen')}</button></section>
    <section className="card"><h3>{tr('ledger.cropBreakdown')}</h3>{breakdowns.some((r) => r.expenseTotal > 0 || r.incomeTotal > 0) ? <>
      <div className="crop-chart" role="list" aria-label={tr('ledger.chartAlt')}>
        {overviewRows.map((row) => { const max = Math.max(1, ...overviewRows.flatMap((item) => [item.expenseTotal, item.incomeTotal])); return <div className="crop-chart-row" role="listitem" key={row.crop}>
          <b className="crop-chart-name">{row.cropLabel}</b><div className="crop-chart-pair"><div className="crop-bar-line"><span>{tr('ledger.expense')}</span><span className="crop-bar-track"><i className="crop-bar expense-bar" style={{ width: `${row.expenseTotal ? Math.max(1, row.expenseTotal / max * 100) : 0}%` }} /></span><b>{inr(row.expenseTotal)}</b></div><div className="crop-bar-line"><span>{tr('ledger.income')}</span><span className="crop-bar-track"><i className="crop-bar income-bar" style={{ width: `${row.incomeTotal ? Math.max(1, row.incomeTotal / max * 100) : 0}%` }} /></span><b>{inr(row.incomeTotal)}</b></div></div></div>; })}
      </div>
      {breakdowns.filter((r) => r.expenseTotal > 0).length > 5 && <button type="button" className="b light chart-toggle" onClick={() => setShowAllExpenseCrops((value) => !value)}>{tr(showAllExpenseCrops ? 'ledger.showTopCrops' : 'ledger.showAllExpenseCrops')}</button>}
      {breakdowns.filter((r) => r.incomeTotal > 0).length > 5 && <button type="button" className="b light chart-toggle" onClick={() => setShowAllIncomeCrops((value) => !value)}>{tr(showAllIncomeCrops ? 'ledger.showTopCrops' : 'ledger.showAllIncomeCrops')}</button>}
      <p className="small">{tr('ledger.chartTextAlternative', { crops: breakdowns.filter((r) => r.expenseTotal > 0 || r.incomeTotal > 0).map((r) => `${r.cropLabel}: ${tr('ledger.expense')} ${inr(r.expenseTotal)}, ${tr('ledger.income')} ${inr(r.incomeTotal)}`).join('; ') })}</p>
      <div className="crop-details"><h3>{tr('ledger.cropDetails')}</h3>{breakdowns.filter((r) => r.expenseTotal > 0 || r.incomeTotal > 0).map((row) => <article className="crop-detail" key={row.crop}>
        <button type="button" className="crop-detail-toggle" aria-expanded={expandedCrop === row.crop} onClick={() => { setExpandedCrop((old) => old === row.crop ? '' : row.crop); setShowAllCropExpense(false); setShowAllCropIncome(false); }}><span>{row.cropLabel}</span><span>{tr('ledger.totalExpense')}: {inr(row.expenseTotal)} · {tr('ledger.totalIncome')}: {inr(row.incomeTotal)}</span></button>
        {expandedCrop === row.crop && <div className="crop-detail-content"><div className="khrow tot"><b>{tr('ledger.recordedDifference')}</b><b>{inr(row.difference)}</b></div><p className="small">{tr('ledger.recordedDifferenceDisclaimer')}</p>
          {row.largestCategory && <p className="small">{tr('ledger.categoryShareMarked', { category: row.largestCategory.label, amount: inr(row.largestCategory.amount), share: row.largestCategory.percentage })}</p>}
          {[{ key: 'expense', items: [...row.expenseItems].sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date)), showAll: showAllCropExpense, setShowAll: setShowAllCropExpense }, { key: 'income', items: [...row.incomeItems].sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date)), showAll: showAllCropIncome, setShowAll: setShowAllCropIncome }].map((group) => { const visible = group.showAll ? group.items : group.items.slice(0, 5); const maximum = Math.max(1, ...group.items.map((item) => item.amount)); return <section className="crop-item-section" key={group.key}><h4>{tr(group.key === 'expense' ? 'ledger.expenseItems' : 'ledger.saleItems')}</h4>{group.items.length ? <>
            {visible.map((item) => <div className="crop-item-row" key={item.id}><span>{item.label}{item.date ? ` · ${item.date}` : ''}{item.description ? ` · ${item.description}` : ''}{item.quantity != null ? ` · ${item.quantity} ${tr(`ledger.unit.${item.unit || 'kg'}`)}` : ''}{item.pricePerUnit != null ? ` · ${tr('ledger.pricePerUnit')}: ${inr(item.pricePerUnit)}` : ''}</span><span className="crop-item-track"><i className={`crop-bar ${group.key === 'expense' ? 'expense-bar' : 'income-bar'}`} style={{ width: `${Math.max(1, item.amount / maximum * 100)}%` }} /></span><b>{inr(item.amount)}</b></div>)}
            {group.items.length > 5 && <button type="button" className="b light chart-toggle" onClick={() => group.setShowAll((value) => !value)}>{tr(group.showAll ? 'ledger.showTopItems' : 'ledger.showAllItems')}</button>}
          </> : <p className="small">{tr('ledger.chartEmpty')}</p>}</section>; })}
          <button type="button" className="b light listen-crop" onClick={() => speech.speak(`${row.cropLabel}. ${tr('ledger.totalExpense')}: ${inr(row.expenseTotal)}. ${tr('ledger.totalIncome')}: ${inr(row.incomeTotal)}. ${tr('ledger.recordedDifference')}: ${inr(row.difference)}.`, lang)}>🔊 {tr('ledger.listenCrop')}</button>
        </div>}
      </article>)}</div>
    </> : <p className="small">{tr('ledger.chartEmpty')}</p>}</section>
    <section className="card"><div className="advice"><b>{tr('ledger.observations')}</b>{!observations.hasRecords ? <p>{tr('ledger.noObservationData')}</p> : <>
      {observations.highestExpenseCrop && <p>{tr('ledger.noteHighestCrop', { crop: observations.highestExpenseCrop.label, amount: inr(observations.highestExpenseCrop.amount) })}</p>}
      {observations.largestCategory && <p>{tr('ledger.noteCategoryShare', { category: observations.largestCategory.label, amount: inr(observations.largestCategory.amount), share: observations.largestCategory.share })}</p>}
      {!!observations.recordedLossCrops.length && <p>{tr('ledger.noteRecordedLoss', { crops: observations.recordedLossCrops.map((c) => c.label).join(', ') })}</p>}
      {!!observations.expenseWithoutIncomeCrops.length && <p>{tr('ledger.noteNoIncome', { crops: observations.expenseWithoutIncomeCrops.map((c) => c.label).join(', ') })}</p>}
      {!!observations.noRecordsCrops.length && <p>{tr('ledger.noteNoRecords', { crops: observations.noRecordsCrops.map((c) => c.label).join(', ') })}{observations.remainingNoRecordCropCount > 0 && ` ${tr('ledger.noteNoRecordsMore', { n: observations.remainingNoRecordCropCount })}`}</p>}
      <p>{tr('ledger.considerRecording')}</p>
    </>}</div></section>
    <details className="card manual-details"><summary>{tr('ledger.manualEntry')}</summary><div className="seg" role="group">{['expense', 'income'].map((k) => <button key={k} type="button" aria-pressed={type === k} className={type === k ? 'on' : ''} onClick={() => { setType(k); setCategory('other'); }}>{tr(`ledger.${k}`)}</button>)}</div>
      <label className="fld">{tr('ledger.amount')}<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      {type === 'income' && <><label className="fld">{tr('ledger.quantity')}<input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label><label className="fld">{tr('ledger.unit')}<select value={unit} onChange={(e) => setUnit(e.target.value)}><option value="">{tr('diary.choose')}</option>{['kg', 'quintal', 'tonne', 'bag'].map((u) => <option key={u} value={u}>{tr(`ledger.unit.${u}`)}</option>)}</select></label><label className="fld">{tr('ledger.pricePerUnit')}<input inputMode="decimal" value={pricePerUnit} onChange={(e) => setPricePerUnit(e.target.value)} /></label></>}
      <label className="fld">{tr('ledger.crop')}<select value={crop} onChange={(e) => setCrop(e.target.value)}>{LEDGER_CROPS.map((c) => <option key={c} value={c}>{trCrop(c)}</option>)}</select></label>
      <label className="fld">{tr('ledger.category')}<select value={category} onChange={(e) => setCategory(e.target.value)}>{(type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => <option key={c} value={c}>{tr(`ledger.category.${c}`)}</option>)}</select></label>
      <label className="fld">{tr('ledger.note')}<input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} /></label><label className="fld">{tr('ledger.date')}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <button type="button" className="b" disabled={!date || !((type === 'income' ? computeIncomeTotal(amountValue(amount), quantity, unit, pricePerUnit) : amountValue(amount)) > 0)} onClick={() => prepare({ type, amount: type === 'income' ? computeIncomeTotal(amountValue(amount), quantity, unit, pricePerUnit) : amountValue(amount), crop, category, note, date, ...(type === 'income' ? { quantity, unit, pricePerUnit } : {}) })}>{tr('ledger.review')}</button>
    </details>
    {pending && <section className="card confirm"><h3>{tr('voiceConfirm.reviewHeading')}</h3><p className="small">{pending.type ? tr('voiceConfirm.financePrompt', { type: tr(`ledger.${pending.type}`), amount: amountForSpeech(pending.amount, lang), crop: trCrop(pending.crop || 'other'), category: tr(`ledger.category.${pending.category || 'other'}`), date: `${pending.date === todayISO() ? tr('diary.today') : pending.date || ''}${pending.dateFound === false ? ` — ${tr('ledger.dateDefaultNotice')}` : ''}` }) : tr('ledger.needType')}</p>{pending.sourceText && <p className="small">{tr('diary.originalText')}: {pending.sourceText}</p>}{err && <p className="small err" role="alert">{err}</p>}
      <div className="fld"><span>{tr('ledger.type')}</span><div className="seg type-choice" role="group" aria-label={tr('ledger.type')}>{['expense', 'income'].map((kind) => <button key={kind} type="button" aria-pressed={pending.type === kind} className={pending.type === kind ? 'on' : ''} onClick={() => setPending({ ...pending, type: kind, category: 'other' })}>{tr(`ledger.${kind}`)}</button>)}</div></div>
      <label className="fld">{tr('ledger.amount')}<input inputMode="decimal" value={pending.amount ?? ''} onChange={(e) => setPending({ ...pending, amount: e.target.value, amountMismatch: false })} /></label>
      {pending.type === 'income' && <><label className="fld">{tr('ledger.quantity')}<input inputMode="decimal" value={pending.quantity ?? ''} onChange={(e) => setPending({ ...pending, quantity: e.target.value })} /></label><label className="fld">{tr('ledger.unit')}<select value={pending.unit ?? ''} onChange={(e) => setPending({ ...pending, unit: e.target.value })}><option value="">{tr('diary.choose')}</option>{['kg', 'quintal', 'tonne', 'bag'].map((u) => <option key={u} value={u}>{tr(`ledger.unit.${u}`)}</option>)}</select></label><label className="fld">{tr('ledger.pricePerUnit')}<input inputMode="decimal" value={pending.pricePerUnit ?? ''} onChange={(e) => setPending({ ...pending, pricePerUnit: e.target.value })} /></label></>}
      {pending.amountMismatch && <p className="small err" role="alert">{tr('ledger.amountMismatch')}</p>}
      <label className="fld">{tr('ledger.crop')}<select value={pending.crop || ''} onChange={(e) => setPending({ ...pending, crop: e.target.value })}><option value="">{tr('diary.choose')}</option>{LEDGER_CROPS.map((c) => <option key={c} value={c}>{trCrop(c)}</option>)}</select></label>
      <label className="fld">{tr('ledger.category')}<select value={categories.includes(pending.category) ? pending.category : 'other'} onChange={(e) => setPending({ ...pending, category: e.target.value })}>{categories.map((c) => <option key={c} value={c}>{tr(`ledger.category.${c}`)}</option>)}</select></label>
      <label className="fld">{tr('ledger.note')}<input value={pending.note || ''} maxLength={120} onChange={(e) => setPending({ ...pending, note: e.target.value })} /></label>
      <label className="fld">{tr('ledger.date')}<input type="date" value={pending.date || ''} onChange={(e) => setPending({ ...pending, date: e.target.value, dateFound: true })} /></label>
      {pending.dateFound === false && <p className="small">{tr('ledger.dateDefaultNotice')}</p>}
      <div className="row">
        <VoiceConfirmationControls
          enabled={voiceConfirmationEnabled}
          ready={!!pending && ['expense', 'income'].includes(pending.type) && amountValue(pending.amount) > 0 && !!pending.crop && !!pending.date && !pending.amountMismatch}
          autoKey={pendingVoiceKey} lang={lang} tr={tr}
          prompt={pending.type ? tr('voiceConfirm.financePrompt', {
            type: tr(`ledger.${pending.type}`), amount: amountForSpeech(pending.amount, lang), crop: trCrop(pending.crop || 'other'),
            category: tr(`ledger.category.${pending.category || 'other'}`),
            date: `${pending.date === todayISO() ? tr('diary.today') : pending.date || ''}${pending.dateFound === false ? ` — ${tr('ledger.dateDefaultNotice')}` : ''}`,
          }) : tr('ledger.needType')}
          retryPrompt={tr('voiceConfirm.retry')} onResult={financeVoiceResult}
        />
        <button type="button" className="b" disabled={saving || !['expense', 'income'].includes(pending.type) || !(amountValue(pending.amount) > 0) || !pending.crop || !pending.date || pending.amountMismatch} onClick={saveConfirmed}>{saving ? tr('diary.saving') : `✅ ${tr('ledger.confirmSave')}`}</button>
        <button type="button" className="b no" disabled={saving} onClick={() => setPending(null)}>{tr('diary.cancel')}</button>
      </div>
    </section>}
    {err && !captureOpen && <p className="small err" role="alert">{err}</p>}
    <section className="card"><h3>{tr('ledger.transactions')}</h3><div className="fld"><span>{tr('ledger.type')}</span><div className="seg type-choice" role="group" aria-label={tr('ledger.type')}>{['all', 'expense', 'income'].map((kind) => <button key={kind} type="button" aria-pressed={transactionType === kind} className={transactionType === kind ? 'on' : ''} onClick={() => { setTransactionType(kind); setTransactionLimit(10); }}>{tr(kind === 'all' ? 'ledger.allTypes' : `ledger.${kind}`)}</button>)}</div></div>{rs.length ? <>{visibleTransactions.map((r) => (<div key={r.id} className="entry col"><div className="khrow"><span>{r.date} · {tr(`ledger.${r.type}`)} · {trCrop(r.crop || 'other')} · {tr(`ledger.category.${r.category || 'other'}`)}{r.note ? ` · ${r.note}` : ''}{r.quantity != null ? ` · ${r.quantity} ${tr(`ledger.unit.${r.unit || 'kg'}`)}` : ''}{r.pricePerUnit != null ? ` · ${tr('ledger.pricePerUnit')}: ${inr(r.pricePerUnit)}` : ''} {(r.demo || r.sample) && <span className="tag">{tr('demo.tag')}</span>}</span><b className={r.type === 'income' ? 'inc' : 'exp'}>{inr(r.amount)}</b></div>
      {editId === r.id && editForm ? <><div className="seg">{['expense', 'income'].map((k) => <button key={k} type="button" aria-pressed={editForm.type === k} className={editForm.type === k ? 'on' : ''} onClick={() => setEditForm({ ...editForm, type: k, category: 'other' })}>{tr(`ledger.${k}`)}</button>)}</div><label className="fld">{tr('ledger.amount')}<input inputMode="decimal" value={editForm.amount} onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}/></label><label className="fld">{tr('ledger.crop')}<select value={editForm.crop} onChange={(e) => setEditForm({ ...editForm, crop: e.target.value })}>{LEDGER_CROPS.map((c) => <option key={c} value={c}>{trCrop(c)}</option>)}</select></label><label className="fld">{tr('ledger.category')}<select value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}>{(editForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => <option key={c} value={c}>{tr(`ledger.category.${c}`)}</option>)}</select></label><label className="fld">{tr('ledger.note')}<input value={editForm.note || ''} onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}/></label><label className="fld">{tr('ledger.date')}<input type="date" value={editForm.date} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}/></label><div className="row"><button type="button" className="b" onClick={saveEdit}>{tr('diary.save')}</button><button type="button" className="b light" onClick={() => { setEditId(null); setEditForm(null); }}>{tr('diary.cancel')}</button></div></>
        : <div className="row"><button type="button" className="b light" onClick={() => { setEditId(r.id); setEditForm({ ...r }); setDel(null); }}>✏️ {tr('diary.edit')}</button>{del === r.id ? <><span className="grow">{tr('diary.deleteAsk')}</span><button type="button" className="b no" onClick={() => { ledger.remove(r.id); setDel(null); refresh(); }}>{tr('common.yes')}</button><button type="button" className="b light" onClick={() => setDel(null)}>{tr('common.no')}</button></> : <button type="button" className="b light" onClick={() => setDel(r.id)}>🗑️ {tr('diary.delete')}</button>}</div>}</div>))}{rs.length > 10 && <div className="row list-paging">{transactionLimit < rs.length && <button type="button" className="b light" onClick={() => setTransactionLimit((n) => n + 10)}>{tr('diary.showMore')}</button>}{transactionLimit > 10 && <button type="button" className="b light" onClick={() => setTransactionLimit(10)}>{tr('diary.showLess')}</button>}</div>}</> : <p>{tr('ledger.empty')}</p>}</section>
  </>;
}

export function DiaryScreen({ entries, store, ledger, ledgerRecs, refresh, refreshLedger, tr, lang, tab, setTab, demoMode = false, hasDemoData = false, demoNoticeVisible = true, onDismissDemoNotice, voiceConfirmationEnabled = false, initialLedgerText = '', onInitialLedgerTextConsumed }) {
  const [crop, setCrop] = useState(''); const [date, setDate] = useState(''); const [query, setQuery] = useState(''); const [entryLimit, setEntryLimit] = useState(10);
  const list = [...filterByCrop(entries, crop)].filter((e) => (!date || e.date === date) && (!query || `${e.note || ''} ${e.activity} ${e.crop}`.toLowerCase().includes(query.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  return (<>
    <h2>📒 {tr('diary.title')}</h2>
    <div className="seg tabs" role="tablist"><button type="button" role="tab" aria-selected={tab === 'entries'} className={tab === 'entries' ? 'on' : ''} onClick={() => setTab('entries')}>{tr('diary.tabEntries')}</button><button type="button" role="tab" aria-selected={tab === 'ledger'} className={tab === 'ledger' ? 'on' : ''} onClick={() => setTab('ledger')}>{tr('diary.tabLedger')}</button></div>
    {hasDemoData && demoNoticeVisible && <p className="banner demo-notice" role="status">{tr('demo.notice')} <button className="linkbtn" type="button" onClick={onDismissDemoNotice}>{tr('common.dismiss')}</button></p>}
    {tab === 'ledger' ? <LedgerPanel ledger={ledger} recs={ledgerRecs} entries={entries} refresh={refreshLedger} tr={tr} lang={lang} demoMode={demoMode} voiceConfirmationEnabled={voiceConfirmationEnabled} initialLedgerText={initialLedgerText} onInitialLedgerTextConsumed={onInitialLedgerTextConsumed} /> : <>
      <DiaryCapture store={store} refresh={refresh} tr={tr} lang={lang} />
      <details className="card diary-filters"><summary>{tr('diary.filters')}</summary>
        <label className="fld">{tr('diary.search')}<select value={crop} onChange={(e) => setCrop(e.target.value)}><option value="">{tr('diary.all')}</option>{CROPS.map((c) => <option key={c} value={c}>{cropName(lang, c)}</option>)}</select></label>
        <label className="fld">{tr('diary.searchText')}<input value={query} onChange={(e) => setQuery(e.target.value)} /></label><label className="fld">{tr('diary.dateFilter')}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </details>
      <section className="card">{!entries.length ? <p>{tr('diary.empty')}</p> : !list.length ? <p>{tr('diary.noMatch')}</p> : <>{list.slice(0, entryLimit).map((e) => <EntryRow key={e.id + e.crop + e.activity + e.date} e={e} tr={tr} lang={lang} store={store} refresh={refresh} />)}{list.length > 10 && <div className="row list-paging">{entryLimit < list.length && <button type="button" className="b light" onClick={() => setEntryLimit((n) => n + 10)}>{tr('diary.showMore')}</button>}{entryLimit > 10 && <button type="button" className="b light" onClick={() => setEntryLimit(10)}>{tr('diary.showLess')}</button>}</div>}</>}</section>
    </>}
  </>);
}
