import { SPEECH_LANG } from '../i18n/index.js';
export const getSR = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
const nl = (l) => String(l || '').replace('_', '-').toLowerCase();
// Preference order per interface language; mr -> hi -> browser default (null).
const PREF = { mr: ['mr', 'hi'], hi: ['hi'], en: ['en-in', 'en'] };
/** Returns the best installed voice, or null meaning "let the browser use its default voice". */
export function pickVoice(voices = [], lang = 'mr') {
  for (const p of PREF[lang] || PREF.mr) { const v = voices.find((x) => nl(x.lang).startsWith(p)); if (v) return v; }
  return null;
}
export const hasMarathiVoice = () => !!globalThis.speechSynthesis?.getVoices?.().some((v) => nl(v.lang).startsWith('mr'));

/**
 * Speech controller (one voice at a time). Injectable for tests.
 * mute silences AUTOMATIC speech only; replay is an explicit tap and always plays.
 */
export function createSpeech({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance, storage = globalThis.localStorage } = {}) {
  let token = 0, muted = false, last = null, attempted = false;
  try { muted = storage?.getItem('shetkari.mute.v1') === '1'; } catch { /* ignore */ }
  const subs = new Set(); const emit = () => subs.forEach((f) => f());
  function stop() { token++; try { synth?.cancel(); } catch { /* ignore */ } emit(); }
  function say(text, lang) {
    return new Promise((resolve) => {
      if (!synth || !Utterance) return resolve(false);
      stop(); const my = token;
      const u = new Utterance(text); const v = pickVoice(synth.getVoices?.() || [], lang);
      u.lang = v ? v.lang : (SPEECH_LANG[lang] || 'mr-IN'); if (v) u.voice = v; u.rate = 0.9;
      let done = false; let tm;
      const fin = (ok) => { if (done) return; done = true; clearTimeout(tm); resolve(ok && my === token); };
      tm = setTimeout(() => { try { synth.cancel(); } catch { /* ignore */ } fin(false); }, 15000);
      u.onend = () => fin(true); u.onerror = () => fin(false);
      try { synth.speak(u); } catch { fin(false); }
    });
  }
  return {
    /** Automatic speech: remembers the text for replay; does nothing audible when muted. */
    speak(text, lang = 'mr') {
      attempted = true; last = { text, lang };
      if (muted) { stop(); return Promise.resolve(false); }
      return say(text, lang);
    },
    replay() { if (!last) return Promise.resolve(false); attempted = true; return say(last.text, last.lang); },
    stop,
    setMuted(b) { muted = !!b; try { storage?.setItem('shetkari.mute.v1', muted ? '1' : '0'); } catch { /* ignore */ } if (muted) stop(); emit(); },
    get muted() { return muted; },
    get attempted() { return attempted; },
    get voicesReady() { return (synth?.getVoices?.() || []).length > 0; },
    get hasLast() { return !!last; },
    hasVoiceFor(lang) { const vs = synth?.getVoices?.() || []; return vs.some((v) => nl(v.lang).startsWith(lang)); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
}
const main = createSpeech();
export const speech = main;
export const cancelSpeech = () => main.stop();
export const speak = (text, lang) => main.speak(text, lang);

/** One-shot recognition. kinds: silence | denied | network | unsupported | other */
export function listen({ lang = 'mr', onInterim, onResult, onError, onStart, timeoutMs = 9000 }) {
  const SR = getSR(); if (!SR) { onError('unsupported'); return () => {}; }
  main.stop();
  const r = new SR(); r.lang = SPEECH_LANG[lang] || 'mr-IN'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let finished = false;
  const stop = () => { finished = true; clearTimeout(silence); try { r.abort(); } catch { /* ignore */ } };
  const silence = setTimeout(() => { if (!finished) { stop(); onError('silence'); } }, timeoutMs);
  r.onresult = (e) => {
    const res = e.results[e.results.length - 1]; const alt = res[0];
    if (!res.isFinal) { onInterim?.(alt.transcript); return; }
    if (finished) return; stop(); onResult(alt.transcript.trim(), alt.confidence || 1);
  };
  r.onerror = (e) => { if (finished) return; stop(); const k = e.error;
    onError(k === 'not-allowed' || k === 'service-not-allowed' ? 'denied' : k === 'network' ? 'network' : k === 'no-speech' ? 'silence' : 'other'); };
  r.onend = () => { if (!finished) { stop(); onError('silence'); } };
  try { r.start(); onStart?.(); } catch { stop(); onError('other'); }
  return stop;
}
