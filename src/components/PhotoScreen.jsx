import React, { useEffect, useRef, useState } from 'react';
import { resizeToJpeg } from '../lib/image.js';
import { spokenPhoto, summarizePhoto } from '../lib/photoText.js';
import { AI_OFF } from '../lib/ai.js';
import { speech } from '../lib/speech.js';
import { SpeechBar } from './common.jsx';

export const MAX_FOLLOW = 3;
function Section({ title, items, text }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : null;
  if (list ? !list.length : !text) return null;
  return (<div className="psec"><h3>{title}</h3>{list ? <ul>{list.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p>{text}</p>}</div>);
}
/** Photo assistant. The image lives only in this component's memory (never written to storage). */
export function PhotoScreen({ tr, lang, ai, onBack }) {
  const img = useRef(null);
  const [preview, setPreview] = useState(null); const [note, setNote] = useState(''); const [status, setStatus] = useState('idle');
  const [result, setResult] = useState(null); const [err, setErr] = useState(''); const [secs, setSecs] = useState(0);
  const [follow, setFollow] = useState([]); const [q, setQ] = useState(''); const busy = useRef(false); const requestId = useRef(0);
  useEffect(() => () => { img.current = null; speech.stop(); }, []);
  useEffect(() => { if (status !== 'working') return undefined; setSecs(0); const id = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(id); }, [status]);

  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    requestId.current++; ai.cancelAll?.(); busy.current = false;
    try { const r = await resizeToJpeg(f); img.current = r; setPreview(r.dataUrl); setResult(null); setFollow([]); setErr(''); setStatus('ready'); }
    catch { img.current = null; setPreview(null); setErr(tr('photo.badFile')); setStatus('idle'); }
  }
  async function run(question) {
    if (busy.current || !img.current) return; busy.current = true; const rid = ++requestId.current; setStatus('working'); setErr(''); speech.stop();
    const r = await ai.photo({ image: img.current.base64, mimeType: img.current.mimeType, language: lang, note: note.trim(), question, followUps: follow });
    if (rid !== requestId.current) return;
    busy.current = false;
    if (!r.ok) { setErr(AI_OFF.includes(r.error) ? tr('photo.noKey') : ['bad_image', 'too_large', 'bad_type'].includes(r.error) ? tr('photo.badFile') : tr('ai.failed')); setStatus(result ? 'done' : 'ready'); return; }
    setResult(r.result); setStatus('done');
    if (question) { setFollow((f) => [...f, { q: question, a: summarizePhoto(r.result) }]); setQ(''); }
    speech.speak(spokenPhoto(r.result, lang), lang);
  }
  const left = MAX_FOLLOW - follow.length;
  return (<>
    <button type="button" className="b light" onClick={onBack}>{tr('common.back')}</button>
    <h2>📷 {tr('photo.title')}</h2>
    <p className="small">{tr('photo.hint')}</p>
    <div className="row">
      <label className="b filebtn">📸 {tr('photo.camera')}<input type="file" accept="image/*" capture="environment" onChange={pick} hidden /></label>
      <label className="b filebtn alt">🖼️ {tr('photo.gallery')}<input type="file" accept="image/*" onChange={pick} hidden /></label></div>
    {preview && <img className="preview" src={preview} alt="" />}
    {preview && <>
      <label className="fld">{tr('photo.noteLabel')}<textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button type="button" className="b big" disabled={status === 'working'} onClick={() => run('')}>{tr('photo.send')}</button></>}
    {preview && err && status !== 'working' && <button type="button" className="b light" onClick={() => run('')}>{tr('common.retry')}</button>}
    {status === 'working' && <div className="card working" role="status" aria-live="polite">⏳ {tr('photo.working')} <b>{tr('ai.elapsed', { n: secs })}</b></div>}
    {status === 'working' && <button type="button" className="b light" onClick={() => { requestId.current++; ai.cancelAll?.(); busy.current = false; setStatus(result ? 'done' : 'ready'); setErr(tr('common.cancelled')); }}>{tr('common.cancel')}</button>}
    {err && <div className="banner" role="alert">{err}</div>}
    {result && <section className="card answer ai" aria-live="polite">
      <div className="tag ai">{tr('ai.label')}</div>
      {result.notAPlantPhoto ? <p className="atext">{tr('photo.notPlant')}</p> : <>
        <Section title={tr('photo.crop')} text={`${result.likelyCrop || 'unknown'} · ${Math.round((result.cropConfidence || 0) * 100)}%`} />
        <Section title={tr('photo.problemConfidence')} text={`${Math.round((result.problemConfidence || 0) * 100)}%`} />
        <Section title={tr('photo.observations')} items={result.observations} />
        <Section title={tr('photo.possible')} items={result.possibleExplanations} />
        <Section title={tr('photo.uncertainty')} text={result.uncertainty} />
        <Section title={tr('photo.next')} items={result.safeNextSteps} />
        <Section title={tr('photo.productTypes')} items={result.productTypes} />
        <Section title={tr('photo.confirmBeforeSpray')} text={result.expertConfirmation} />
        <Section title={tr('photo.referral')} text={result.referral || tr('photo.kvk')} /></>}
      <SpeechBar tr={tr} lang={lang} />
      {!result.notAPlantPhoto && (left > 0 ? <div className="followup">
        <label className="fld">{tr('photo.followPlaceholder')}<textarea rows={2} maxLength={300} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button type="button" className="b" disabled={!q.trim() || status === 'working'} onClick={() => run(q.trim())}>{tr('photo.followAsk')}</button>
        <p className="small">{tr('photo.followLeft', { n: left })}</p></div> : <p className="small">{tr('photo.followDone')}</p>)}
    </section>}
    <p className="small">🔒 {tr('photo.privacy')}</p>
  </>);
}
