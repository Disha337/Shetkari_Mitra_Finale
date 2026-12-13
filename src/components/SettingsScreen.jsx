import React, { useState } from 'react';
import { LANGS } from '../i18n/index.js';
import { SpeechBar } from './common.jsx';
import { parseBackupText } from '../lib/backup.js';

export function SettingsScreen({ tr, lang, setLang, onSample, onDemo, onResetDemo, onExitDemo, demoMode = false, hasDemoData = false, voiceConfirmationEnabled = false, onVoiceConfirmationChange, onReset, reminderOn, setReminderOn, onExportBackup, onRestoreBackup }) {
  const [msg, setMsg] = useState(''); const [ask, setAsk] = useState(false); const [askDemo, setAskDemo] = useState(false);
  const [backupPreview, setBackupPreview] = useState(null); const [backupError, setBackupError] = useState('');
  const readBackup = async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try { const parsed = parseBackupText(await file.text()); if (!parsed.ok) { setBackupPreview(null); setBackupError(tr('settings.backupInvalid')); return; } setBackupPreview(parsed.data); setBackupError(''); }
    catch { setBackupPreview(null); setBackupError(tr('settings.backupInvalid')); }
  };
  const confirmRestore = () => {
    if (!backupPreview) return;
    const result = onRestoreBackup?.(backupPreview);
    if (result?.ok) { setMsg(tr('settings.backupDone', result.restored)); setBackupPreview(null); setBackupError(''); }
    else setBackupError(tr('settings.backupFailed'));
  };
  return (<>
    <h2>⚙️ {tr('settings.title')}</h2>
    <section className="card"><h3>{tr('settings.language')}</h3>
      <div className="seg" role="group">{LANGS.map((l) => <button key={l} type="button" className={l === lang ? 'on' : ''} aria-pressed={l === lang} onClick={() => setLang(l)}>{tr(`lang.${l}`)}</button>)}</div></section>
    <section className="card"><h3>{tr('settings.voice')}</h3><SpeechBar tr={tr} lang={lang} /><label className="check"><input type="checkbox" checked={voiceConfirmationEnabled} onChange={(e) => onVoiceConfirmationChange?.(e.target.checked)} /> {tr('settings.voiceConfirmation')}</label><p className="small">{tr('settings.voiceConfirmationHelp')}</p></section>
    <section className="card"><h3>{tr('settings.samples')}</h3>
      {[1, 2, 3, 4].map((n) => <button key={n} type="button" className="b light left" onClick={() => onSample(tr(`sample.${n}`))}>{tr(`sample.${n}`)}</button>)}</section>
    <section className="card"><label className="check"><input type="checkbox" checked={reminderOn} onChange={(e) => setReminderOn(e.target.checked)} /> {tr('settings.reminderOn')}</label>
      <p className="small">{tr('settings.noPush')}</p></section>
    <section className="card"><h3>{tr('settings.demoTitle')}</h3><button type="button" className="b alt" onClick={() => setMsg(onDemo() ? tr('settings.demoDone') : tr('settings.demoExists'))}>{tr('settings.demo')}</button>
      {hasDemoData && <><p className="banner">{tr('demo.notice')}</p><div className="row">{demoMode && <button type="button" className="b light" onClick={onExitDemo}>{tr('settings.demoExit')}</button>}<button type="button" className="b no" onClick={() => setAskDemo(true)}>{tr('settings.demoRemove')}</button></div></>}
      {askDemo && <div><p>{tr('settings.demoResetAsk')}</p><div className="row"><button type="button" className="b no" onClick={() => { onResetDemo(); setAskDemo(false); setMsg(tr('settings.demoResetDone')); }}>{tr('common.yes')}</button><button type="button" className="b light" onClick={() => setAskDemo(false)}>{tr('common.no')}</button></div></div>}
      {ask ? <div><p>{tr('settings.resetAsk')}</p><div className="row"><button type="button" className="b no" onClick={() => { onReset(); setAsk(false); setMsg(tr('settings.resetDone')); }}>{tr('common.yes')}</button><button type="button" className="b light" onClick={() => setAsk(false)}>{tr('common.no')}</button></div></div>
        : <button type="button" className="b no" onClick={() => setAsk(true)}>{tr('settings.reset')}</button>}
      {msg && <p role="status">{msg}</p>}</section>
    <section className="card" aria-label={tr('settings.backupTitle')}>
      <h3>{tr('settings.backupTitle')}</h3><p className="small">{tr('settings.privacyStorage')}</p><p className="small">{tr('settings.backupHelp')}</p>
      <div className="row"><button type="button" className="b light" onClick={() => { setBackupError(''); setMsg(onExportBackup?.() ? tr('settings.backupExported') : tr('settings.backupFailed')); }}>{tr('settings.backupExport')}</button>
        <label className="b light filebtn">{tr('settings.backupImport')}<input type="file" accept="application/json,.json" onChange={readBackup} hidden /></label></div>
      {backupError && <p className="err" role="alert">{backupError}</p>}
      {backupPreview && <div className="card confirm" role="group" aria-label={tr('settings.backupConfirm')}>
        <p>{tr('settings.backupReplaceAsk', { diary: backupPreview.diary.length, ledger: backupPreview.ledger.length })}</p>
        <div className="row"><button type="button" className="b no" onClick={confirmRestore}>{tr('settings.backupConfirm')}</button><button type="button" className="b light" onClick={() => setBackupPreview(null)}>{tr('common.cancel')}</button></div>
      </div>}
    </section>
    <section className="card"><h3>{tr('settings.about')}</h3><p className="small">{tr('settings.aboutText')}</p></section>
  </>);
}
