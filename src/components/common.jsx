import React, { useEffect, useState } from 'react';
import { speech } from '../lib/speech.js';
import { LANGS } from '../i18n/index.js';

export function LangSwitch({ lang, setLang, tr }) {
  const short = { mr: 'म', hi: 'हि', en: 'EN' };
  return (<div className="langsw" role="group" aria-label={tr('lang.label')}>
    {LANGS.map((l) => <button key={l} type="button" className={l === lang ? 'on' : ''} aria-pressed={l === lang} aria-label={tr(`lang.${l}`)} onClick={() => setLang(l)}>{short[l]}</button>)}
  </div>);
}

export function NavBar({ screen, go, tr }) {
  const items = [['home', '🏠', 'nav.home'], ['diary', '📒', 'nav.diary'], ['weather', '⛅', 'nav.weather'], ['settings', '⚙️', 'nav.settings']];
  const cur = ['photo', 'schemes'].includes(screen) ? 'home' : screen;
  return (<nav className="nav" aria-label={tr('nav.label')}>
    {items.map(([id, ic, k]) => <button key={id} type="button" className={cur === id ? 'on' : ''} aria-current={cur === id ? 'page' : undefined} onClick={() => go(id)}><span aria-hidden="true">{ic}</span><span>{tr(k)}</span></button>)}
  </nav>);
}

/** Mute / replay / stop. Mute silences automatic speech only; Replay always plays when tapped. */
export function SpeechBar({ tr, lang, onChange, text }) {
  const [, force] = useState(0);
  useEffect(() => speech.subscribe(() => force((n) => n + 1)), []);
  const muted = speech.muted;
  return (<div className="speechbar" role="group" aria-label={tr('settings.voice')}>
    <button type="button" className="b light" onClick={() => { if (text) speech.speak(text, lang); else speech.replay(); onChange?.(); }}>🔁 {tr('speech.replay')}</button>
    <button type="button" className="b light" onClick={() => speech.stop()}>⏹ {tr('speech.stop')}</button>
    <button type="button" className={`b ${muted ? 'alt' : 'light'}`} aria-pressed={muted} onClick={() => speech.setMuted(!muted)}>{muted ? '🔇' : '🔊'} {muted ? tr('speech.unmute') : tr('speech.mute')}</button>
  </div>);
}

export function AnswerCard({ answer, question, tr, lang, onFollowUp, onFullAnswer }) {
  if (!answer) return null;
  return (<section className={`card answer ${answer.kind}`} aria-live="polite">
    {answer.kind === 'ai' && <div className="tag ai">{tr('ai.label')}</div>}
    {question && <h3 className="answer-question">{question}</h3>}
    <p className="atext">{answer.text}</p>
    {Array.isArray(answer.sections) && answer.sections.map((section, index) => <div className="answer-section" key={`${section.heading}-${index}`}><h4>{section.heading}</h4><ul>{section.points.map((point, i) => <li key={`${i}-${point}`}>{point}</li>)}</ul></div>)}
    {answer.fullText && answer.fullText !== answer.text && <button type="button" className="linkbtn" onClick={() => onFullAnswer?.(answer.fullText)}>{tr('home.fullAnswerListen')}</button>}
    {Array.isArray(answer.followUps) && answer.followUps.length > 0 && <div className="answer-followups" aria-label={tr('home.followUps')}>
      {answer.followUps.slice(0, 3).map((item, i) => <button type="button" className="b light" key={`${i}-${item}`} onClick={() => onFollowUp?.(item)}>{item}</button>)}
    </div>}
    {answer.weatherMeta && <p className="small">{tr('weatherWork.forecastMeta', { day: tr(answer.weatherMeta.dayKey), date: answer.weatherMeta.date, location: answer.weatherMeta.location, minutes: answer.weatherMeta.ageMinutes })}{answer.weatherMeta.stale ? ` ${tr('weatherWork.staleNote')}` : ''}</p>}
    {answer.note && <p className="small">{answer.note}</p>}
    {answer.kind !== 'error' && <SpeechBar tr={tr} lang={lang} text={answer.spokenText || answer.text} />}
  </section>);
}

export function ReminderCard({ tr, onAdd, onLater, onOptOut }) {
  return (<section className="card reminder" role="status">
    <p>{tr('reminder.text')}</p>
    <div className="row"><button type="button" className="b" onClick={onAdd}>{tr('reminder.add')}</button>
      <button type="button" className="b light" onClick={onLater}>{tr('reminder.later')}</button></div>
    <button type="button" className="linkbtn" onClick={onOptOut}>{tr('reminder.optout')}</button>
  </section>);
}
