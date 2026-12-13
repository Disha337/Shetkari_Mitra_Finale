import React, { useEffect, useRef, useState } from 'react';
import { listen, speech } from '../lib/speech.js';
import { VOICE_CONFIRM_MAX_ATTEMPTS, waitUntilSpeechEnds } from '../lib/voiceConfirmation.js';

/** Confirmation listening begins only after prompt speech ends; manual mic remains available. */
export function VoiceConfirmationControls({ enabled = false, ready = true, prompt, autoKey, retryPrompt, lang, tr, onResult }) {
  const [status, setStatus] = useState('idle'); const [failureKind, setFailureKind] = useState(''); const [transcript, setTranscript] = useState(''); const [attempt, setAttempt] = useState(0); const [, redraw] = useState(0);
  const muted = speech.muted;
  const session = useRef({ seq: 0, tries: 0, stop: null, disposed: false, lang }); const latest = useRef({ onResult, prompt, retryPrompt, lang }); latest.current = { onResult, prompt, retryPrompt, lang };
  useEffect(() => speech.subscribe(() => redraw((n) => n + 1)), []);
  const beginListening = (seq) => {
    const s = session.current; if (s.disposed || s.seq !== seq) return;
    if (s.tries >= VOICE_CONFIRM_MAX_ATTEMPTS) { setStatus('fallback'); return; }
    speech.stop(); setTranscript(''); setStatus('listening'); s.tries += 1; setAttempt(s.tries);
    let started = false; let ended = false;
    const stop = listen({ lang: latest.current.lang, timeoutMs: 8000, onStart: () => { started = true; },
      onResult: (text) => {
        if (s.disposed || s.seq !== seq || ended) return; ended = true; s.stop = null; setTranscript(text); setStatus('processing');
        Promise.resolve(latest.current.onResult?.(text)).then((result) => {
          if (s.disposed || s.seq !== seq) return;
          if (result?.failed) { setStatus('fallback'); return; }
          if (result?.done) { if (result.spoken) void speech.speak(result.spoken, latest.current.lang); setStatus('done'); return; }
          if (result?.prompt) {
            if (result.resetAttempts) { s.tries = 0; setAttempt(0); }
            void speakThenListen(result.prompt, seq);
          } else if (s.tries < VOICE_CONFIRM_MAX_ATTEMPTS) void speakThenListen(latest.current.retryPrompt, seq);
          else setStatus('fallback');
        });
      },
      onError: (kind) => {
        if (s.disposed || s.seq !== seq || ended) return; ended = true; s.stop = null;
        if (!started || kind === 'denied' || kind === 'unsupported' || kind === 'silence') { setFailureKind(kind); setStatus('fallback'); }
        else if (s.tries < VOICE_CONFIRM_MAX_ATTEMPTS) void speakThenListen(latest.current.retryPrompt, seq);
        else setStatus('fallback');
      },
    });
    s.stop = stop;
  };
  const speakThenListen = async (text, seq) => {
    const s = session.current; if (s.disposed || s.seq !== seq || !text) { setStatus('fallback'); return; }
    setFailureKind(''); setStatus('speaking'); const ready = await waitUntilSpeechEnds(() => speech.speak(text, latest.current.lang), 350);
    if (s.disposed || s.seq !== seq) return;
    if (!ready) { speech.stop(); setFailureKind('speech'); setStatus('fallback'); return; }
    beginListening(seq);
  };
  useEffect(() => {
    const s = session.current; s.lang = lang; s.seq += 1; s.tries = 0; setAttempt(0); s.stop?.(); s.stop = null; setTranscript(''); setStatus('idle');
    const seq = s.seq;
    if (enabled && ready && !muted && prompt) void speakThenListen(prompt, seq);
    return () => { if (s.seq === seq) { s.seq += 1; s.stop?.(); s.stop = null; } };
  }, [autoKey, enabled, lang, muted, ready]);
  useEffect(() => () => { const s = session.current; s.disposed = true; s.seq += 1; s.stop?.(); }, []);
  const tapToAnswer = () => { if (!enabled || !ready || muted) return; const s = session.current; s.seq += 1; s.stop?.(); s.stop = null; speech.stop(); beginListening(s.seq); };
  return <div className="voice-confirm" aria-live="polite">
    <button type="button" className="b alt voice-confirm-mic" onClick={tapToAnswer} disabled={!enabled || !ready || muted || status === 'listening' || status === 'processing' || attempt >= VOICE_CONFIRM_MAX_ATTEMPTS}>🎤 {tr('voiceConfirm.answer')}</button>
    {!ready && <p className="small" role="status">{tr('voiceConfirm.completeFirst')}</p>}
    {ready && (!enabled || muted) && <p className="small" role="status">{tr(!enabled ? 'voiceConfirm.optInOff' : 'voiceConfirm.muted')}</p>}
    {status !== 'idle' && <p className="small" role="status">{tr(status === 'fallback' && ['denied', 'unsupported'].includes(failureKind) ? `voiceConfirm.${failureKind}` : `voiceConfirm.${status}`, { n: attempt })}{transcript ? `: “${transcript}”` : ''}</p>}
  </div>;
}
