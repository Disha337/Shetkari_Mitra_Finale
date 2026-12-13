import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createStore, DEMO_DIARY_KEY } from './lib/storage.js';
import { createFlow } from './lib/flow.js';
import { createLedger, DEMO_LEDGER_KEY } from './lib/ledger.js';
import { loadDemoData, resetDemoData, shouldAutoLoadDemo } from './lib/demoData.js';
import { createSaveOnce, loadVoiceConfirmation, saveVoiceConfirmation, classifyConfirmation, applyDiaryVoiceCorrection } from './lib/voiceConfirmation.js';
import { createAI } from './lib/ai.js';
import { aiFailureTranslationKey } from './lib/aiError.js';
import { createAssistant } from './lib/assistant.js';
import { addDays, todayISO } from './lib/dateUtils.js';
import { listen, getSR, speech } from './lib/speech.js';
import { getLocation, fetchWeather, lookupPlace, weatherView, loadWeatherCache, saveWeatherCache } from './lib/weather.js';
import { getWeatherWorkForecast } from './lib/weatherWork.js';
import { buildAdvisorContext, buildPhotoContext } from './lib/advisorContext.js';
import { appendConversationPair } from './lib/conversation.js';
import { createBackupPayload, restoreBackup } from './lib/backup.js';
import { loadReminder, saveReminder, reminderDue, markShown, markOptOut } from './lib/reminder.js';
import { t, loadLang, saveLang } from './i18n/index.js';
import { LangSwitch, NavBar, AnswerCard, ReminderCard, SpeechBar } from './components/common.jsx';
import { WeatherPanel } from './components/WeatherPanel.jsx';
import { ConfirmCard } from './components/ConfirmCard.jsx';
import { DiaryScreen } from './components/DiaryScreen.jsx';
import { CropPlanCard } from './components/CropPlanCard.jsx';
import { PhotoScreen } from './components/PhotoScreen.jsx';
import { SettingsScreen } from './components/SettingsScreen.jsx';
import { SchemesScreen } from './components/SchemesScreen.jsx';

export default function App() {
  const [lang, setLangState] = useState(() => loadLang());
  const [voiceConfirmationEnabled, setVoiceConfirmationEnabled] = useState(() => loadVoiceConfirmation());
  const setVoiceConfirmation = (enabled) => { saveVoiceConfirmation(enabled); setVoiceConfirmationEnabled(!!enabled); };
  const tr = useCallback((k, v) => t(lang, k, v), [lang]);
  const langRef = useRef(lang); langRef.current = lang;
  const setLang = (l) => { saveLang(l); setLangState(l); speech.stop(); };
  useEffect(() => { document.documentElement.lang = lang; document.title = t(lang, 'app.title'); }, [lang]);

  const realStore = useMemo(() => createStore(), []); const demoStore = useMemo(() => createStore(undefined, DEMO_DIARY_KEY), []);
  const realLedger = useMemo(() => createLedger(), []); const demoLedger = useMemo(() => createLedger(undefined, DEMO_LEDGER_KEY), []);
  const [demoMode, setDemoMode] = useState(false);
  const [, setDemoRevision] = useState(0);
  const hasDemoRecords = demoStore.list().some((row) => row.demo === true || row.sample === true) || demoLedger.list().some((row) => row.demo === true || row.sample === true);
  const [demoNoticeVisible, setDemoNoticeVisible] = useState(() => demoStore.list().some((row) => row.demo === true || row.sample === true) || demoLedger.list().some((row) => row.demo === true || row.sample === true));
  const combinedStore = useMemo(() => ({
    get persistent() { return realStore.persistent && demoStore.persistent; },
    list: () => [...realStore.list(), ...demoStore.list()],
    add: (record) => realStore.add(record),
    update: (id, patch) => demoStore.list().some((row) => row.id === id && (row.demo || row.sample)) ? demoStore.update(id, patch) : realStore.update(id, patch),
    remove: (id) => demoStore.list().some((row) => row.id === id && (row.demo || row.sample)) ? demoStore.remove(id) : realStore.remove(id),
    clear: () => realStore.clear(),
  }), [realStore, demoStore]);
  const combinedLedger = useMemo(() => ({
    list: () => [...realLedger.list(), ...demoLedger.list()],
    add: (record) => realLedger.add(record),
    update: (id, patch) => demoLedger.list().some((row) => row.id === id && (row.demo || row.sample)) ? demoLedger.update(id, patch) : realLedger.update(id, patch),
    remove: (id) => demoLedger.list().some((row) => row.id === id && (row.demo || row.sample)) ? demoLedger.remove(id) : realLedger.remove(id),
    clear: () => realLedger.clear(),
  }), [realLedger, demoLedger]);
  const store = hasDemoRecords ? combinedStore : realStore; const ledger = hasDemoRecords ? combinedLedger : realLedger;
  const flow = useMemo(() => createFlow({ store, ledger, getLang: () => langRef.current }), [store, ledger]);
  const ai = useMemo(() => createAI(), []);
  const getWeatherForecast = useCallback(async (intent) => {
    const cache = loadWeatherCache();
    const previouslyAllowed = cache?.savedAt && cache?.w?.label && ['gps', 'manual'].includes(cache.w.source);
    if (previouslyAllowed) return getWeatherWorkForecast(intent);
    try {
      const permission = await globalThis.navigator?.permissions?.query?.({ name: 'geolocation' });
      if (permission?.state === 'granted') return getWeatherWorkForecast(intent);
    } catch { /* unavailable permission API: do not prompt from Home Q&A */ }
    return { ok: false, reason: 'location' };
  }, []);
  const assistant = useMemo(() => createAssistant({ flow, ai, getLang: () => langRef.current, getWeatherForecast }), [flow, ai, getWeatherForecast]);

  const [screen, setScreen] = useState('home'); const [diaryTab, setDiaryTab] = useState('entries');
  const [entries, setEntries] = useState(() => store.list()); const [ledgerRecs, setLedgerRecs] = useState(() => ledger.list());
  const refresh = () => setEntries(store.list()); const refreshLedger = () => setLedgerRecs(ledger.list());
  useEffect(() => { setEntries(store.list()); setLedgerRecs(ledger.list()); }, [store, ledger]);

  // ---- Home / question flow
  const [phase, setPhase] = useState('idle'); const [text, setText] = useState(''); const [interim, setInterim] = useState('');
  const [answer, setAnswer] = useState(null); const [noteKey, setNoteKey] = useState(''); const [secs, setSecs] = useState(0);
  const [answerCards, setAnswerCards] = useState([]);
  const [pending, setPending] = useState(null); const [saving, setSaving] = useState(false); const [voiceNote, setVoiceNote] = useState(false); const [pendingVoiceKey, setPendingVoiceKey] = useState('');
  const diarySaveGuard = useRef(createSaveOnce());
  const [financeDraft, setFinanceDraft] = useState('');
  const stopRef = useRef(null); const alive = useRef(true); const awaiting = useRef(null); const voiceMode = useRef(false); const fails = useRef(0); const lastPrompt = useRef(''); const homeRequestId = useRef(0); const conversationRef = useRef([]);
  const timer = useRef(null); const inputRef = useRef(null); const voiceNoteDismissed = useRef(false);
  const supported = !!getSR();
  const [, tick] = useState(0); useEffect(() => speech.subscribe(() => tick((n) => n + 1)), []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stopRef.current?.(); speech.stop(); clearInterval(timer.current); }; }, []);

  const afterSpeak = () => { if (!voiceNoteDismissed.current && langRef.current === 'mr' && speech.attempted && speech.voicesReady && !speech.hasVoiceFor('mr')) setVoiceNote(true); };
  const speakAnswer = async (txt, aw, speakLang = langRef.current) => {
    setPhase('speaking'); const ok = await speech.speak(txt, speakLang); if (!alive.current) return;
    setPhase('idle'); afterSpeak();
    if (ok && aw && supported && voiceMode.current) startListen();
  };
  const submit = async (raw, conf = 1) => {
    if (assistant.busy || !String(raw ?? '').trim()) return;
    const requestId = ++homeRequestId.current; lastPrompt.current = String(raw).trim();
    stopRef.current?.(); speech.stop(); setInterim(''); setNoteKey(''); setPhase('processing');
    const advisorContext = buildAdvisorContext({ today: todayISO(), weatherCache: loadWeatherCache(), entries: store.list(), ledger: ledger.list(), turns: conversationRef.current });
    const r = await assistant.submit(raw, { conf, context: advisorContext, onAiStart: () => { setPhase('ai'); setSecs(0); clearInterval(timer.current); timer.current = setInterval(() => setSecs((s) => s + 1), 1000); } });
    clearInterval(timer.current); if (!alive.current || requestId !== homeRequestId.current) return;
    if (r.ignored) { setPhase('idle'); return; }
    setText(''); fails.current = 0;
    if (r.source === 'finance-entry') setFinanceDraft(r.transcript);
    const replyForHistory = r.source === 'plan' && r.reply?.crops ? (r.reply.crops.length ? tr('plan.spokenSummary', { crops: r.reply.crops.slice(0, 3).map((crop) => crop.name).join(', ') }) : tr('plan.noOptionsSpoken')) : typeof r.reply === 'string' ? (r.reply.startsWith('advisor.') ? tr(r.reply) : r.reply) : r.reply?.key ? tr(r.reply.key, { details: r.reply.details }) : '';
    if (r.source !== 'ai-failed') conversationRef.current = appendConversationPair(conversationRef.current, raw, replyForHistory, 6);
    awaiting.current = r.awaiting || null;
    setPending(r.card?.pending ? { ...r.card.pending } : null);
    if (r.card?.pending) { diarySaveGuard.current.reset(); setPendingVoiceKey(`${requestId}-${Date.now()}`); }
    if (r.saved) { refresh(); setPending(null); }
    let ans;
    if (r.source === 'weather-ai') ans = { kind: 'ai', text: r.reply, weatherMeta: r.weatherMeta };
    else if (r.source === 'finance-entry') ans = { kind: 'finance-handoff', text: tr('ledger.homeFinancialHandoff') };
    else if (r.source === 'plan') ans = { kind: 'plan', plan: r.reply, text: r.reply.crops.length ? tr('plan.spokenSummary', { crops: r.reply.crops.slice(0, 3).map((crop) => crop.name).join(', ') }) : tr('plan.noOptionsSpoken') };
    else if (r.source === 'ai-followup') ans = { kind: 'ai', text: r.reply };
    else if (r.source === 'advisor-confirm') ans = { kind: 'rule', text: typeof r.reply === 'string' ? tr(r.reply) : tr(r.reply.key, { details: r.reply.details }) };
    else if (r.source === 'weather-fallback') ans = { kind: 'rule', text: r.reply, note: tr('weatherWork.aiUnavailable'), weatherMeta: r.weatherMeta };
    else if (r.source === 'weather-unavailable') ans = { kind: 'rule', text: tr(r.reason === 'location' ? 'weatherWork.locationNeeded' : 'weatherWork.forecastUnavailable') };
    else if (r.source === 'ai-failed') ans = { kind: 'error', text: tr(aiFailureTranslationKey(r.error)) };
    else if (r.source === 'ai') {
      const detail = r.structuredAnswer;
      const firstSection = detail?.sections?.[0];
      const shortText = detail ? [detail.summary, firstSection?.heading, ...(firstSection?.points || [])].filter(Boolean).join('. ') : r.reply;
      ans = { kind: 'ai', text: detail?.summary || r.reply, sections: detail?.sections || [], fullText: r.reply, spokenText: shortText, followUps: r.followUps || [] };
    }
    else if (r.source === 'rule-fallback') ans = { kind: 'rule', text: r.reply || (r.unknown === 'noinfo' ? tr('ai.noInfo') : tr('ai.notFarm')), note: r.aiOff ? tr('ai.noKey') : '' };
    else ans = { kind: 'rule', text: r.code === 'saved' ? tr('diary.saved') : r.code === 'cancelled' ? tr('diary.cancelled') : typeof r.reply === 'string' && r.reply.startsWith('advisor.') ? tr(r.reply) : r.reply, ruleText: !r.code };
    setAnswer(ans);
    setAnswerCards((cards) => [{ id: `${requestId}-${Date.now()}`, question: String(raw).trim(), answer: ans }, ...cards].slice(0, 6));
    if (r.action === 'weather') { setScreen('weather'); loadWeather(); }
    if (ans.kind === 'error') { setPhase('idle'); return; }
    // Rule-engine replies are Marathi text: speak them with the Marathi voice chain whatever the UI language.
    const entryConfirmation = r.awaiting === 'yesno' && !!r.card?.pending;
    if (entryConfirmation && voiceConfirmationEnabled && !speech.muted) setPhase('idle');
    else await speakAnswer(ans.spokenText || ans.text, (r.awaiting === 'yesno' || r.awaiting === 'slot') && !entryConfirmation, ans.ruleText ? 'mr' : langRef.current);
  };
  const onError = (k) => {
    setPhase('idle'); setInterim(''); fails.current += 1; setNoteKey(`err.${['silence', 'denied', 'network', 'unsupported'].includes(k) ? k : 'other'}`);
  };
  function startListen() {
    stopRef.current?.(); setText(''); setAnswer(null); setInterim(''); setNoteKey(''); setPhase('listening');
    stopRef.current = listen({ lang: langRef.current, onInterim: setInterim,
      onResult: (tx, c) => { if (!alive.current) return; setInterim('');
        if (awaiting.current) submit(tx, c);            // short answer to a question the app just asked
        else { setText(tx); setPhase('idle'); setNoteKey('home.heardEdit'); inputRef.current?.focus(); } }, // transcript is editable; never auto-sent
      onError: (k) => { if (alive.current) onError(k); } });
  }
  const onMic = () => { if (phase === 'listening') { stopRef.current?.(); setPhase('idle'); return; } voiceMode.current = true; speech.stop(); startListen(); };
  const onSend = (e) => { e?.preventDefault(); voiceMode.current = false; submit(text); };
  const cancelAI = () => { homeRequestId.current++; ai.cancelAll?.(); assistant.resetAdvisor?.(); clearInterval(timer.current); setPhase('idle'); const cancelled = { kind: 'rule', text: tr('common.cancelled') }; setAnswer(cancelled); setAnswerCards((cards) => [{ id: `cancel-${Date.now()}`, question: lastPrompt.current, answer: cancelled }, ...cards].slice(0, 6)); };
  const retryAI = () => { if (lastPrompt.current) submit(lastPrompt.current); };
  const editPending = (patch) => { const r = flow.edit(patch); if (r) { setPending({ ...r.pending }); return r.pending; } return null; };
  const savePending = () => { if (saving) return; setSaving(true); const r = diarySaveGuard.current.run(() => flow.confirm()); setSaving(false);
    if (r?.saved) { refresh(); setPending(null); awaiting.current = null; const ans = { kind: 'rule', text: tr('diary.saved') }; setAnswer(ans); void speakAnswer(ans.text, false); return { done: true }; } return null; };
  const cancelPending = () => { flow.cancel(); diarySaveGuard.current.reset(); setPending(null); awaiting.current = null; const ans = { kind: 'rule', text: tr('diary.cancelled') }; setAnswer(ans); };
  const diaryVoiceResult = (transcript) => {
    const decision = classifyConfirmation(transcript);
    if (decision === 'yes') return savePending() || { done: true };
    if (decision === 'cancel') { cancelPending(); return { done: true }; }
    const corrected = applyDiaryVoiceCorrection(pending, transcript, todayISO());
    if (corrected) {
      const updated = editPending(corrected);
      if (updated) return { prompt: tr('voiceConfirm.diaryPrompt', { crop: tr(`crop.${updated.crop}`), activity: tr(`act.${updated.activity}`), date: updated.date }), resetAttempts: true };
    }
    return { prompt: decision === 'no' || decision === 'change' ? tr('voiceConfirm.askCorrection') : tr('voiceConfirm.retry') };
  };

  // ---- Weather
  const [wx, setWx] = useState(() => { const c = loadWeatherCache(); return c ? { ...weatherView({ ok: false }, c), tried: false } : { state: null, tried: false }; });
  const loadWeather = async (manualQuery = '') => {
    setWx((v) => ({ ...v, loading: true, why: null }));
    let result = { ok: false }, why = 'location';
    try {
      let loc;
      if (String(manualQuery).trim()) { const found = await lookupPlace(manualQuery, langRef.current); if (!found.ok) { why = 'manual'; throw new Error('manual'); } loc = found.location; }
      else loc = await getLocation();
      result = await fetchWeather(loc);
    } catch (e) { if (why !== 'manual') why = e?.code === 1 ? (window.isSecureContext ? 'permission' : 'https') : 'location'; }
    if (!alive.current) return;
    if (result.ok) saveWeatherCache(result);
    setWx({ ...weatherView(result, loadWeatherCache()), loading: false, tried: true, why: result.ok ? null : why });
  };
  useEffect(() => { try { navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') loadWeather(); }).catch(() => {}); } catch { /* ignore */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openWeather = () => { setScreen('weather'); loadWeather(); };

  // ---- Reminder (in-app only, at most once a day, opt-out kept locally)
  const [rem, setRem] = useState(() => loadReminder());
  const [showRem, setShowRem] = useState(() => reminderDue({ entries: store.list(), state: loadReminder() }));
  const closeRem = (st) => { setRem(st); saveReminder(st); setShowRem(false); };
  useEffect(() => { if (showRem) saveReminder(markShown(rem)); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- count "shown today" when first displayed

  const go = (s) => { if (s !== 'home' && s !== 'photo') { stopRef.current?.(); } setScreen(s); };
  const demo = () => { const ok = loadDemoData(demoStore, demoLedger); setDemoRevision((n) => n + 1); setDemoNoticeVisible(true); setDemoMode(true); setScreen('diary'); setDiaryTab('ledger'); setAnswer(null); flow.reset(); return ok; };
  const exitDemo = () => { setDemoMode(false); setScreen('home'); };
  const resetDemo = () => { resetDemoData(demoStore, demoLedger); setDemoRevision((n) => n + 1); setDemoMode(false); setScreen('home'); setEntries(realStore.list()); setLedgerRecs(realLedger.list()); };
  const resetAll = () => { realStore.clear(); realLedger.clear(); setDemoMode(false); setEntries([]); setLedgerRecs([]); setPending(null); setAnswer(null); flow.reset(); };
  const exportRealBackup = () => {
    try {
      const backupStore = { list: () => [...realStore.list(), ...demoStore.list()] };
      const backupLedger = { list: () => [...realLedger.list(), ...demoLedger.list()] };
      const blob = new Blob([JSON.stringify(createBackupPayload(backupStore, backupLedger), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = `shetkari-mitra-backup-${todayISO()}.json`; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000); return true;
    } catch { return false; }
  };
  const restoreRealBackup = (data) => {
    const result = restoreBackup(data, { store: realStore, ledger: realLedger, demoStore, demoLedger, confirmed: true });
    if (result.ok) { setDemoRevision((n) => n + 1); setEntries(store.list()); setLedgerRecs(ledger.list()); }
    return result;
  };
  const autoDemoHandled = useRef(false);
  useEffect(() => {
    const search = globalThis.location?.search || '';
    if (autoDemoHandled.current) return; autoDemoHandled.current = true;
    if (shouldAutoLoadDemo(search, false, hasDemoRecords)) demo();
  }, [hasDemoRecords]); // eslint-disable-line react-hooks/exhaustive-deps
  const workingText = phase === 'ai' ? `${tr('ai.working')} ${tr('ai.elapsed', { n: secs })}` : null;

  return (<div className="app">
    <header><h1>🌾 {tr('app.title')}</h1><LangSwitch lang={lang} setLang={setLang} tr={tr} /></header>
    <main>
      {demoMode && <div className="demo-banner" role="status">⚠️ {tr('demo.sampleData')}</div>}
      {screen === 'home' && <>
        {showRem && <ReminderCard tr={tr} onAdd={() => { closeRem(markShown(rem)); onMic(); }} onLater={() => closeRem(markShown(rem))} onOptOut={() => closeRem(markOptOut(rem))} />}
        {!supported && <div className="banner">{tr('home.noSpeech')}</div>}
        {!store.persistent && <div className="banner">{tr('home.memoryOnly')}</div>}
        <section className="hero"><h2>{tr('home.heading')}</h2><p>{tr('home.sub')}</p>
          <button type="button" className={`mic ${phase}`} aria-label={phase === 'listening' ? tr('home.micStop') : tr('home.micStart')} onClick={onMic}>{phase === 'listening' ? '⏹' : '🎤'}</button>
          <div className="state" role="status" aria-live="polite">{workingText || tr(`state.${phase === 'ai' ? 'processing' : phase}`)}</div>
          {interim && <p className="interim">{interim}…</p>}{noteKey && <p className="small">{tr(noteKey)}</p>}</section>
        <form className="card ask" onSubmit={onSend}>
          <label className="fld" htmlFor="q">{tr('home.inputLabel')}</label>
          <textarea id="q" ref={inputRef} rows={2} value={text} placeholder={tr('home.placeholder')} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="b" disabled={!text.trim() || phase === 'processing' || phase === 'ai'}>{tr('home.send')}</button>{phase === 'ai' && <button type="button" className="b light" onClick={cancelAI}>{tr('common.cancel')}</button>}</form>
        {voiceNote && <div className="banner" role="status">{tr('speech.noVoice')} <button type="button" className="linkbtn" onClick={() => { voiceNoteDismissed.current = true; setVoiceNote(false); }}>{tr('common.dismiss')}</button></div>}
        {speech.muted && <p className="small">{tr('speech.muted')}</p>}
        {answerCards.length > 0 && <div className="answer-history">
          <div className="answer-history-head"><h3>{tr('home.answers')}</h3><button type="button" className="b light" onClick={() => { setAnswerCards([]); setAnswer(null); conversationRef.current = []; awaiting.current = null; assistant.resetAdvisor?.(); speech.stop(); }}>{tr('home.newConversation')}</button></div>
          {answerCards.map((item) => <React.Fragment key={item.id}>{item.answer.kind === 'plan' ? <><p className="answer-question">{item.question}</p><CropPlanCard plan={item.answer.plan} summary={item.answer.text} tr={tr} lang={lang} /></> : <AnswerCard answer={item.answer} question={item.question} tr={tr} lang={lang} onFollowUp={(q) => { setText(q); setTimeout(() => { voiceMode.current = false; submit(q); }, 0); }} onFullAnswer={(spoken) => speakAnswer(spoken, false)} />}{item.answer.kind === 'error' && <div className="row"><button type="button" className="b light" onClick={retryAI}>{tr('common.retry')}</button><button type="button" className="b light" onClick={() => { setText(lastPrompt.current); inputRef.current?.focus(); }}>{tr('home.typeRetry')}</button></div>}</React.Fragment>)}
        </div>}
        {answer?.kind === 'finance-handoff' && <button type="button" className="b" onClick={() => { setDiaryTab('ledger'); setScreen('diary'); }}>{tr('ledger.continueInDiary')}</button>}
        {pending && <ConfirmCard pending={pending} ready={flow.mode === 'confirm'} saving={saving} tr={tr} lang={lang} voiceConfirmationEnabled={voiceConfirmationEnabled} autoKey={pendingVoiceKey} onVoiceResult={diaryVoiceResult} onEdit={editPending} onSave={savePending} onCancel={cancelPending} />}
        <button type="button" className="b big photo" onClick={() => setScreen('photo')}><span>📷 {tr('home.photoBtn')}</span><small>{tr('home.photoSub')}</small></button>
        <button type="button" className="b big alt" onClick={() => go('diary')}>📒 {tr('home.diaryBtn')}</button>
        <button type="button" className="b big light" onClick={() => go('schemes')}>🏛️ {tr('schemes.title')}</button>
        <WeatherPanel compact view={wx} tr={tr} lang={lang} onOpen={openWeather} />
      </>}
      {screen === 'photo' && <PhotoScreen tr={tr} lang={lang} ai={ai} photoContext={buildPhotoContext({ today: todayISO(), weatherCache: loadWeatherCache(), entries: store.list() })} onBack={() => setScreen('home')} />}
      {screen === 'schemes' && <SchemesScreen tr={tr} lang={lang} onBack={() => setScreen('home')} />}
      {screen === 'diary' && <DiaryScreen entries={entries} store={store} ledger={ledger} ledgerRecs={ledgerRecs} refresh={refresh} refreshLedger={refreshLedger} tr={tr} lang={lang} tab={diaryTab} setTab={setDiaryTab} demoMode={demoMode} hasDemoData={hasDemoRecords} demoNoticeVisible={demoNoticeVisible} onDismissDemoNotice={() => setDemoNoticeVisible(false)} voiceConfirmationEnabled={voiceConfirmationEnabled} initialLedgerText={financeDraft} onInitialLedgerTextConsumed={() => setFinanceDraft('')} />}
      {screen === 'weather' && <WeatherPanel view={wx} tr={tr} lang={lang} onRefresh={loadWeather} onManualSearch={loadWeather} />}
      {screen === 'settings' && <SettingsScreen tr={tr} lang={lang} setLang={setLang} voiceConfirmationEnabled={voiceConfirmationEnabled} onVoiceConfirmationChange={setVoiceConfirmation} onDemo={demo} onResetDemo={resetDemo} onExitDemo={exitDemo} demoMode={demoMode} hasDemoData={hasDemoRecords} onReset={resetAll} reminderOn={!rem.optOut}
        onExportBackup={exportRealBackup} onRestoreBackup={restoreRealBackup}
        setReminderOn={(on) => { const st = { ...rem, optOut: !on }; setRem(st); saveReminder(st); }}
        onSample={(s) => { setText(s); setScreen('home'); setTimeout(() => inputRef.current?.focus(), 0); }} />}
    </main>
    <NavBar screen={screen} go={go} tr={tr} />
  </div>);
}
