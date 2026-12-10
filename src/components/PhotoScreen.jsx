import React, { useEffect, useRef, useState } from 'react';
import { resizeToJpeg } from '../lib/image.js';
import { appendPhotoAnswer, spokenPhoto } from '../lib/photoText.js';
import { AI_OFF } from '../lib/ai.js';
import { listen, speech } from '../lib/speech.js';
import { SpeechBar } from './common.jsx';

export const MAX_FOLLOW = 3;
function Section({ title, items, text }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : null;
  if (list ? !list.length : !text) return null;
  return (<div className="psec"><h3>{title}</h3>{list ? <ul>{list.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p>{text}</p>}</div>);
}
export function PhotoResultCard({ result, tr, lang }) {
  if (!result) return null;
  const uncertain = result.cropConfidence < 0.7 || result.problemConfidence < 0.7;
  const finding = (value, confidence) => `${confidence < 0.7 ? `${tr('photo.possibleLabel')} · ` : ''}${value || tr('photo.unknown')}`;
  return <section className="card answer ai" aria-live="polite">
    <div className="tag ai">{tr('ai.label')}</div>
    {result.notAPlantPhoto ? <p className="atext">{tr('photo.notPlant')}</p> : <>
      <article className="photo-part"><h3>{tr('photo.cardCrop')}</h3><p>{finding(result.likelyCrop, result.cropConfidence)} · {Math.round((result.cropConfidence || 0) * 100)}%</p></article>
      <article className="photo-part"><h3>{tr('photo.cardProblem')}</h3><p>{finding(result.likelyProblem, result.problemConfidence)} · {Math.round((result.problemConfidence || 0) * 100)}%</p>
        {uncertain && <><Section title={tr('photo.alternatives')} items={(result.otherPossibilities || []).map((p) => `${p.name}: ${p.reason}`)} /><Section title={tr('photo.questions')} items={result.questionsToConfirm} /></>}
      </article>
      <article className="photo-part"><h3>{tr('photo.cardWhy')}</h3><Section title={tr('photo.visible')} text={result.visibleEvidence} /><Section title={tr('photo.whyCauses')} items={result.whyItHappened} /></article>
      <article className="photo-part"><h3>{tr('photo.cardSolution')}</h3><Section title={tr('photo.doNow')} items={result.doNow} /><Section title={tr('photo.prevention')} items={result.prevention} /><Section title={tr('photo.monitor')} items={result.monitor} />
        <div className="psec"><h3>{tr('photo.medicine')}</h3>{result.verifiedAdvisory ? <><ul>{result.verifiedAdvisory.actives.map((a, i) => <li key={i}>{a.name} {a.dose} {a.doseUnit}</li>)}<li>{tr('photo.phi')}: {result.verifiedAdvisory.preHarvestInterval}</li>{result.verifiedAdvisory.safetyNotes.map((x, i) => <li key={`s${i}`}>{x}</li>)}</ul><p>{tr('photo.source')}: {result.verifiedAdvisory.source.name}, {result.verifiedAdvisory.source.year}</p></> : <p>{tr('photo.medicineAsk')}</p>}</div>
        <Section title={tr('photo.expertReferral')} text={result.expertReferral || tr('photo.kvk')} /></article>
    </>}
    <SpeechBar tr={tr} lang={lang} />
  </section>;
}
/** Photo assistant. The image lives only in this component's memory (never written to storage). */
export function PhotoScreen({ tr, lang, ai, photoContext = null, onBack }) {
  const img = useRef(null);
  const [preview, setPreview] = useState(null); const [note, setNote] = useState(''); const [status, setStatus] = useState('idle');
  const [result, setResult] = useState(null); const [err, setErr] = useState(''); const [secs, setSecs] = useState(0);
  const [follow, setFollow] = useState([]); const [q, setQ] = useState(''); const [voiceListening, setVoiceListening] = useState(false); const [voiceError, setVoiceError] = useState(''); const stopListen = useRef(null); const busy = useRef(false); const requestId = useRef(0);
  useEffect(() => () => { img.current = null; stopListen.current?.(); speech.stop(); }, []);
  useEffect(() => { if (status !== 'working') return undefined; setSecs(0); const id = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(id); }, [status]);

  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    requestId.current++; ai.cancelAll?.(); busy.current = false;
    try { const r = await resizeToJpeg(f); img.current = r; setPreview(r.dataUrl); setResult(null); setFollow([]); setErr(''); setStatus('ready'); }
    catch { img.current = null; setPreview(null); setErr(tr('photo.badFile')); setStatus('idle'); }
  }
  async function run(question) {
    if (busy.current || !img.current) return; busy.current = true; const rid = ++requestId.current; setStatus('working'); setErr(''); speech.stop();
    stopListen.current?.(); setVoiceListening(false);
    const answerHistory = question ? appendPhotoAnswer(follow, result?.questionsToConfirm?.[0] || tr('photo.questions'), question, MAX_FOLLOW) : follow;
    const r = await ai.photo({ image: img.current.base64, mimeType: img.current.mimeType, language: lang, note: note.trim(), question: '', followUps: answerHistory, ...(photoContext ? { context: photoContext } : {}) });
    if (rid !== requestId.current) return;
    busy.current = false;
    if (!r.ok) { setErr(AI_OFF.includes(r.error) ? tr('photo.noKey') : ['bad_image', 'too_large', 'bad_type'].includes(r.error) ? tr('photo.badFile') : r.error === 'unsafe_response' || r.error === 'bad_response' ? tr('photo.unsafe') : tr('ai.failed')); setStatus(result ? 'done' : 'ready'); return; }
    setResult(r.result); setStatus('done');
    if (question) { setFollow(answerHistory); setQ(''); }
    speech.speak(spokenPhoto(r.result, lang), lang);
  }
  function startVoiceAnswer() {
    if (voiceListening || status === 'working') return;
    setVoiceError(''); setVoiceListening(true);
    stopListen.current = listen({ lang, onResult: (transcript) => { stopListen.current = null; setVoiceListening(false); setQ(transcript); }, onInterim: setQ, onError: () => { stopListen.current = null; setVoiceListening(false); setVoiceError(tr('photo.voiceUnavailable')); } });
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
    {result && <>
      <PhotoResultCard result={result} tr={tr} lang={lang} />
      {!result.notAPlantPhoto && (left > 0 ? <div className="followup">
        <label className="fld">{tr('photo.answerConfirm')}<textarea rows={2} maxLength={300} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button type="button" className="b light" disabled={voiceListening || status === 'working'} onClick={startVoiceAnswer}>🎙️ {voiceListening ? tr('photo.voiceListening') : tr('photo.voiceAnswer')}</button>
        {voiceListening && <button type="button" className="b light" onClick={() => { stopListen.current?.(); stopListen.current = null; setVoiceListening(false); }}>{tr('common.cancel')}</button>}
        {voiceError && <p className="small" role="status">{voiceError}</p>}
        <button type="button" className="b" disabled={!q.trim() || status === 'working'} onClick={() => run(q.trim())}>{tr('photo.followAsk')}</button>
        <p className="small">{tr('photo.followLeft', { n: left })}</p></div> : <p className="small">{tr('photo.followDone')}</p>)}
    </>}
    <p className="small">🔒 {tr('photo.privacy')}</p>
  </>);
}
