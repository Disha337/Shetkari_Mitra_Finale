import React, { useRef, useState } from 'react';
import { listen, getSR } from '../lib/speech.js';
import { SCHEMES, SCHEME_VERIFICATION } from '../data/schemes.js';
import { evaluateSchemes } from '../lib/schemeRules.js';

const KEY_OPTIONS = {
  state: ['MH', 'OTHER', 'UNKNOWN'], role: ['owner', 'tenant', 'sharecropper', 'none'], land: ['up_to_2', 'over_2', 'unknown'],
  activity: ['crop', 'solar', 'sell', 'other'], age: ['18_40', 'under_18', 'over_40', 'skip'],
};
export function SchemesScreen({ tr, lang, onBack }) {
  const [stage, setStage] = useState('intro'); const [step, setStep] = useState('state'); const [answers, setAnswers] = useState({}); const [value, setValue] = useState(''); const [error, setError] = useState(''); const [results, setResults] = useState(null);
  const stop = useRef(null);
  const goNext = (key, val) => {
    const next = { ...answers, [key]: val }; setAnswers(next); setError(''); setValue('');
    if (key === 'state') setStep('district');
    else if (key === 'district') setStep('role');
    else if (key === 'role') setStep('land');
    else if (key === 'land') setStep('activity');
    else if (key === 'activity' && next.role === 'owner' && next.land === 'up_to_2') setStep('age');
    else if (key === 'activity' || key === 'age') setStage('review');
  };
  const voice = () => {
    if (!getSR()) { setError(tr('schemes.voiceUnavailable')); return; }
    stop.current?.(); setValue(''); stop.current = listen({ lang, onInterim: setValue, onResult: (v) => { setValue(v); if (step === 'district') goNext('district', v.trim()); else if (step === 'state') { const m = /महाराष्ट्र|maharashtra/i.test(v); goNext('state', m ? 'MH' : 'OTHER'); } }, onError: () => setError(tr('err.other')) });
  };
  const sendText = () => { if (step === 'district' && value.trim()) goNext('district', value.trim().slice(0, 80)); else if (step === 'state' && value.trim()) goNext('state', /महाराष्ट्र|maharashtra/i.test(value) ? 'MH' : 'OTHER'); };
  const start = () => { setAnswers({}); setResults(null); setStep('state'); setStage('question'); };
  const confirmAnswers = () => { setResults(evaluateSchemes(answers)); setStage('results'); };
  const restart = () => { setStage('intro'); setResults(null); setAnswers({}); };
  const field = (key, val) => key === 'state' ? tr(`schemes.state.${val}`) : key === 'role' ? tr(`schemes.role.${val}`) : key === 'land' ? tr(`schemes.land.${val}`) : key === 'activity' ? tr(`schemes.activity.${val}`) : key === 'age' ? tr(`schemes.age.${val}`) : val;
  const ask = (key) => <section className="card"><h3>{tr(`schemes.question.${key}`)}</h3>
    {['state', 'district'].includes(key) ? <><label className="fld">{tr('schemes.answer')}<input value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} placeholder={key === 'district' ? tr('schemes.districtPlaceholder') : tr('schemes.statePlaceholder')} /></label><div className="row"><button type="button" className="b" onClick={sendText} disabled={!value.trim()}>{tr('schemes.next')}</button><button type="button" className="b light" onClick={voice}>🎤 {tr('schemes.speak')}</button></div></>
      : <div className="col">{KEY_OPTIONS[key]?.map((v) => <button type="button" className="b light left" key={v} onClick={() => goNext(key, v)}>{tr(`schemes.${key}.${v}`)}</button>)}</div>}
    {error && <p className="small err" role="alert">{error}</p>}</section>;
  return <>
    <button type="button" className="b light" onClick={onBack}>{tr('common.back')}</button><h2>🏛️ {tr('schemes.title')}</h2><p className="small">{tr('schemes.disclaimer')}</p>
    {stage === 'intro' && <section className="card"><p>{tr('schemes.intro')}</p><p className="small">{tr('schemes.privateNote')}</p><button type="button" className="b" onClick={start}>{tr('schemes.start')}</button></section>}
    {stage === 'question' && ask(step)}
    {stage === 'review' && <section className="card"><h3>{tr('schemes.reviewTitle')}</h3><dl>{['state', 'district', 'role', 'land', 'activity', ...(answers.age ? ['age'] : [])].map((k) => <div className="scheme-answer" key={k}><dt>{tr(`schemes.question.${k}`)}</dt><dd>{field(k, answers[k])}</dd></div>)}</dl><p className="small">{tr('schemes.privateNote')}</p><div className="row"><button type="button" className="b" onClick={confirmAnswers}>{tr('schemes.confirmAndCheck')}</button><button type="button" className="b light" onClick={start}>{tr('schemes.editAnswers')}</button></div></section>}
    {stage === 'results' && <section className="card"><h3>{tr('schemes.resultsTitle')}</h3><p>{tr('schemes.mayEligible')}</p>{results?.length ? results.map((r) => { const s = SCHEMES.find((x) => x.id === r.id); return s ? <p key={s.id}>• <b>{s.name[lang]}</b> — {tr(r.reasonKey)}</p> : null; }) : <p>{tr('schemes.noMatches')}</p>}<p className="small">{tr('schemes.finalCheck')}</p><button type="button" className="b light" onClick={restart}>{tr('schemes.startOver')}</button></section>}
    <h3>{tr('schemes.allSchemes')}</h3>{SCHEMES.map((s) => <details className="card scheme-card" key={s.id}><summary><b>{s.name[lang]}</b></summary>
      <p>{s.benefit[lang]}</p><p><b>{tr('schemes.who')}:</b> {s.who[lang]}</p><p><b>{tr('schemes.conditions')}:</b> {s.conditions[lang]}</p><p><b>{tr('schemes.documents')}:</b> {s.documents[lang]}</p><p><b>{tr('schemes.apply')}:</b> {s.apply[lang]}</p>
      <p className="small">{tr('schemes.verifiedOn', { date: SCHEME_VERIFICATION.lastChecked })}</p>
      {s.id === 'pm_kusum' && <p className="banner">{tr('schemes.checkWindow')}</p>}
      <p><a href={s.url} target="_blank" rel="noreferrer">{tr('schemes.officialLink')}</a></p><p className="small">{tr('schemes.source')}: <a href={s.source} target="_blank" rel="noreferrer">{tr('schemes.openSource')}</a></p>
    </details>)}
    <p className="small">{tr('schemes.checkedLabel')} {SCHEME_VERIFICATION.lastChecked} · {tr('schemes.linksAreOfficial')}</p>
  </>;
}
