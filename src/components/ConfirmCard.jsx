import React from 'react';
import { CROPS, ACTS, cropName, actName } from '../lib/format.js';
import { VoiceConfirmationControls } from './VoiceConfirmationControls.jsx';

/** Editable diary confirmation. Nothing is saved until the Save button (or a spoken/typed "yes"). */
export function ConfirmCard({ pending, ready, saving, tr, lang, voiceConfirmationEnabled = false, autoKey, onVoiceResult, onEdit, onSave, onCancel }) {
  const ok = ready && pending.crop && pending.activity && pending.date;
  return (<section className="card confirm" aria-label={tr('diary.confirmTitle')}>
    <p><b>{tr('diary.confirmTitle')}</b></p>
    <label className="fld">{tr('diary.crop')}
      <select value={pending.crop || ''} onChange={(e) => onEdit({ crop: e.target.value })}><option value="" disabled>{tr('diary.choose')}</option>{CROPS.map((c) => <option key={c} value={c}>{cropName(lang, c)}</option>)}</select></label>
    <label className="fld">{tr('diary.activity')}
      <select value={pending.activity || ''} onChange={(e) => onEdit({ activity: e.target.value })}><option value="" disabled>{tr('diary.choose')}</option>{ACTS.map((a) => <option key={a} value={a}>{actName(lang, a)}</option>)}</select></label>
    <label className="fld">{tr('diary.date')}<input type="date" value={pending.date || ''} onChange={(e) => onEdit({ date: e.target.value })} /></label>
    {!ok && <p className="small">{tr('diary.incomplete')}</p>}
    <div className="row"><VoiceConfirmationControls enabled={voiceConfirmationEnabled} ready={!!ok} autoKey={autoKey} lang={lang} tr={tr} prompt={tr('voiceConfirm.diaryPrompt', { crop: pending.crop ? cropName(lang, pending.crop) : '', activity: pending.activity ? actName(lang, pending.activity) : '', date: pending.date || '' })} retryPrompt={tr('voiceConfirm.retry')} onResult={onVoiceResult} /><button type="button" className="b" disabled={!ok || saving} onClick={onSave}>{saving ? tr('diary.saving') : `✅ ${tr('diary.save')}`}</button>
      <button type="button" className="b no" disabled={saving} onClick={onCancel}>{tr('diary.cancel')}</button></div>
  </section>);
}
