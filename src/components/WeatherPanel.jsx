import React, { useState } from 'react';
import { conditionKey, advice } from '../lib/weather.js';
import { speech } from '../lib/speech.js';
import { SpeechBar } from './common.jsx';

const f1 = (n) => (n == null ? '—' : Math.round(n));
const locale = (lang) => lang === 'en' ? 'en-IN' : lang === 'hi' ? 'hi-IN' : 'mr-IN';
function DayRow({ d, tr, lang, label }) {
  if (!d) return null;
  const date = d.date ? new Date(`${d.date}T12:00:00`).toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' }) : label;
  return <div className="dayrow"><b>{date}</b><span>{tr(conditionKey(d.code))}</span><span>{f1(d.max)}°/{f1(d.min)}°</span><span>🌧️ {d.rain == null ? '—' : `${d.rain}%`}</span><span>💨 {f1(d.wind)}</span></div>;
}
function HourRow({ h, tr }) {
  const time = h.time?.split('T')[1]?.slice(0, 5) || h.time;
  return <div className="hourrow"><b>{time}</b><span>{f1(h.temp)}°</span><span>🌧️ {h.rainChance == null ? '—' : `${h.rainChance}%`}</span><span>{tr(conditionKey(h.code))}</span><span>💨 {f1(h.wind)}</span></div>;
}
/** view: { state:'fresh'|'stale'|'unavailable'|null, w, at, loading, why }. compact = Home summary. */
export function WeatherPanel({ view, tr, lang, compact, onOpen, onRefresh, onManualSearch }) {
  const { state, w, loading, why } = view; const [place, setPlace] = useState('');
  const time = (ms) => new Date(ms).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' });
  const say = () => { if (!w) return; const today = w.days?.[0]; const tomorrow = w.days?.[1]; const text = `${tr('weather.summary')}: ${w.label || ''}. ${tr('weather.temp')} ${f1(w.temp)}. ${tr('weather.rain')}: ${w.rain ?? '—'} percent. ${tr('weather.wind')}: ${f1(w.wind)}. ${today ? `${tr('weather.today')}: ${f1(today.min)} ${f1(today.max)}.` : ''} ${tomorrow ? `${tr('weather.tomorrow')}: ${f1(tomorrow.min)} ${f1(tomorrow.max)}.` : ''}`; speech.speak(text, lang); };
  let body;
  if (loading) body = <p>⏳ {tr('weather.loading')}</p>;
  else if (state === 'fresh' || state === 'stale') body = (<>
    {state === 'stale' && <p className="banner" role="status">{tr('weather.stale', { t: time(view.at) })}</p>}
    <p className="small">📍 {tr('weather.locationUsed')}: {w.label || tr('weather.gpsLocation')}</p>
    <p className="wxnow"><span className="big">{f1(w.temp)}°C</span> <span>{tr(conditionKey(w.code))}</span></p>
    <p className="wxline">🌧️ {tr('weather.rain')}: {w.rain == null ? '—' : `${w.rain}%`} · 💨 {tr('weather.wind')}: {f1(w.wind)} {tr('weather.kmh')} · {tr('weather.humidity')}: {f1(w.humidity)}%</p>
    {!compact && <><h3>{tr('weather.todayHours')}</h3><div className="hourlist">{(w.hourly || []).map((h) => <HourRow key={h.time} h={h} tr={tr} />)}</div></>}
    <h3>{compact ? tr('weather.today') : tr('weather.week')}</h3>{(compact ? w.days?.slice(0, 2) : w.days)?.map((d, i) => <DayRow key={d.date || i} d={d} tr={tr} lang={lang} label={compact && i === 1 ? tr('weather.tomorrow') : tr('weather.today')} />)}
    {!compact && <><p className="advice">{advice(w, lang)}</p><button type="button" className="b light" onClick={say}>🔊 {tr('weather.listen')}</button><SpeechBar tr={tr} lang={lang} /><p className="small">{tr('weather.source')}</p></>}
  </>);
  else if (state === 'unavailable') body = (<><p>{tr('weather.unavailable')}</p>
    {why === 'permission' && <p className="small">📍 {tr('weather.noPermission')}</p>}{why === 'https' && <p className="small">🔒 {tr('weather.needHttps')}</p>}{why === 'location' && <p className="small">📍 {tr('weather.noLocation')}</p>}{why === 'manual' && <p className="small">{tr('weather.placeNotFound')}</p>}</>);
  else body = <p>{tr('weather.prompt')}</p>;
  return (<section className="card weather" aria-label={tr('weather.title')}>
    <h2>⛅ {tr('weather.title')}</h2>{body}
    {compact ? <button type="button" className="b" onClick={onOpen}>{tr('home.weatherBtn')}</button> : <>
      <label className="fld">{tr('weather.manualLocation')}<input value={place} maxLength={100} onChange={(e) => setPlace(e.target.value)} placeholder={tr('weather.placePlaceholder')} /></label>
      <div className="row"><button type="button" className="b" disabled={loading || place.trim().length < 2} onClick={() => onManualSearch(place)}>{tr('weather.searchPlace')}</button><button type="button" className="b light" disabled={loading} onClick={() => onRefresh()}>{tr('weather.useGps')}</button></div>
    </>}
  </section>);
}
