import { describe, it, expect, vi } from 'vitest';
import { createSpeech, pickVoice, listen } from '../lib/speech.js';
const V = (lang) => ({ lang, name: lang });
function rig(voices = [V('mr-IN')], opts = {}) {
  const log = [];
  const synth = { getVoices: () => voices, cancel: vi.fn(() => log.push('cancel')), speak: vi.fn((u) => { log.push(`speak:${u.text}`); if (!opts.hang) setTimeout(() => u.onend?.(), 0); }) };
  class U { constructor(text) { this.text = text; } }
  const ls = (() => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; })();
  return { log, synth, ls, sp: createSpeech({ synth, Utterance: U, storage: ls }) };
}
describe('voice fallback mr-IN -> hi-IN -> default', () => {
  it('prefers Marathi', () => expect(pickVoice([V('hi-IN'), V('mr-IN')], 'mr').lang).toBe('mr-IN'));
  it('falls back to Hindi', () => expect(pickVoice([V('en-US'), V('hi_IN')], 'mr').lang).toBe('hi_IN'));
  it('falls back to default (null) when neither exists', () => expect(pickVoice([V('en-US')], 'mr')).toBeNull());
  it('hi and en pick their own language, else default', () => { expect(pickVoice([V('hi-IN')], 'hi').lang).toBe('hi-IN'); expect(pickVoice([V('en-IN'), V('en-US')], 'en').lang).toBe('en-IN'); expect(pickVoice([V('mr-IN')], 'en')).toBeNull(); });
  it('utterance uses the fallback voice language, or the target language when no voice', async () => {
    let used; const { sp, synth } = rig([V('hi-IN')]); synth.speak.mockImplementation((u) => { used = u; setTimeout(() => u.onend(), 0); }); await sp.speak('नमस्कार', 'mr'); expect(used.lang).toBe('hi-IN');
    const r2 = rig([]); let u2; r2.synth.speak.mockImplementation((u) => { u2 = u; setTimeout(() => u.onend(), 0); }); await r2.sp.speak('नमस्कार', 'mr'); expect(u2.lang).toBe('mr-IN'); expect(u2.voice).toBeUndefined();
  });
  it('reports whether a Marathi voice exists and whether voices are loaded', () => { const a = rig([V('hi-IN')]).sp; expect(a.hasVoiceFor('mr')).toBe(false); expect(a.voicesReady).toBe(true); expect(rig([]).sp.voicesReady).toBe(false); });
});
describe('mute / replay / stop, no overlap', () => {
  it('cancels previous speech before speaking the next', async () => {
    const { sp, log } = rig([V('mr-IN')], { hang: true }); sp.speak('एक', 'mr'); sp.speak('दोन', 'mr');
    expect(log).toEqual(['cancel', 'speak:एक', 'cancel', 'speak:दोन']);
  });
  it('a cancelled utterance resolves false (stale), the latest resolves true', async () => {
    const { sp, synth } = rig([V('mr-IN')], { hang: true }); const us = []; synth.speak.mockImplementation((u) => us.push(u));
    const p1 = sp.speak('एक', 'mr'); const p2 = sp.speak('दोन', 'mr'); us[0].onend(); us[1].onend(); expect(await p1).toBe(false); expect(await p2).toBe(true);
  });
  it('mute: automatic speech is silent, but text is remembered and the call resolves false', async () => {
    const { sp, synth } = rig(); sp.setMuted(true); expect(await sp.speak('उत्तर', 'mr')).toBe(false); expect(synth.speak).not.toHaveBeenCalled(); expect(sp.muted).toBe(true); expect(sp.hasLast).toBe(true);
  });
  it('replay plays the last answer even while muted (explicit tap); unmute resumes automatic speech', async () => {
    const { sp, synth } = rig(); sp.setMuted(true); await sp.speak('उत्तर', 'mr'); expect(await sp.replay()).toBe(true); expect(synth.speak).toHaveBeenCalledTimes(1);
    sp.setMuted(false); await sp.speak('पुन्हा', 'mr'); expect(synth.speak).toHaveBeenCalledTimes(2);
  });
  it('replay with nothing to replay does nothing', async () => { const { sp, synth } = rig(); expect(await sp.replay()).toBe(false); expect(synth.speak).not.toHaveBeenCalled(); });
  it('stop cancels and makes the pending speak resolve false', async () => { const { sp, synth } = rig([V('mr-IN')], { hang: true }); let u; synth.speak.mockImplementation((x) => { u = x; }); const p = sp.speak('x', 'mr'); sp.stop(); u.onend(); expect(await p).toBe(false); expect(synth.cancel).toHaveBeenCalled(); });
  it('muting while speaking stops it; mute choice is persisted', () => { const { sp, synth, ls } = rig([V('mr-IN')], { hang: true }); sp.speak('x', 'mr'); const c = synth.cancel.mock.calls.length; sp.setMuted(true); expect(synth.cancel.mock.calls.length).toBeGreaterThan(c); expect(ls.getItem('shetkari.mute.v1')).toBe('1'); });
  it('works (returns false, no crash) with no speech synthesis at all', async () => { const sp = createSpeech({ synth: undefined, Utterance: undefined, storage: undefined }); expect(await sp.speak('x', 'mr')).toBe(false); sp.stop(); });
  it('notifies subscribers', () => { const { sp } = rig(); const f = vi.fn(); const off = sp.subscribe(f); sp.setMuted(true); expect(f).toHaveBeenCalled(); off(); });
});


describe('one-shot confirmation recognition reliability', () => {
  const withRecognition = (run) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, 'SpeechRecognition'); const instances = [];
    class Recognition { constructor() { instances.push(this); } start() {} abort() { this.aborted = true; } }
    Object.defineProperty(globalThis, 'SpeechRecognition', { configurable: true, value: Recognition });
    return Promise.resolve(run(instances)).finally(() => { if (old) Object.defineProperty(globalThis, 'SpeechRecognition', old); else delete globalThis.SpeechRecognition; });
  };
  it('ignores a late yes callback after listening was cancelled', async () => withRecognition((instances) => {
    const result = vi.fn(); const errors = vi.fn(); const stop = listen({ onResult: result, onError: errors, onStart: vi.fn(), timeoutMs: 8000 });
    const recognizer = instances[0]; stop(); recognizer.onresult?.({ results: [{ 0: { transcript: 'yes', confidence: 1 }, isFinal: true }] });
    expect(result).not.toHaveBeenCalled(); expect(errors).not.toHaveBeenCalled();
  }));
  it('uses the requested eight-second silence timeout', async () => withRecognition(async (instances) => {
    vi.useFakeTimers(); try {
      const errors = vi.fn(); listen({ onError: errors, timeoutMs: 8000 });
      await vi.advanceTimersByTimeAsync(7999); expect(errors).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1); expect(errors).toHaveBeenCalledWith('silence');
    } finally { vi.useRealTimers(); }
  }));
  it('maps denied microphone access and reports unsupported recognition', async () => {
    await withRecognition((instances) => { const errors = vi.fn(); listen({ onError: errors }); instances[0].onerror?.({ error: 'not-allowed' }); expect(errors).toHaveBeenCalledWith('denied'); });
    const oldSR = Object.getOwnPropertyDescriptor(globalThis, 'SpeechRecognition'); const oldWebkit = Object.getOwnPropertyDescriptor(globalThis, 'webkitSpeechRecognition');
    try { delete globalThis.SpeechRecognition; delete globalThis.webkitSpeechRecognition; const errors = vi.fn(); listen({ onError: errors }); expect(errors).toHaveBeenCalledWith('unsupported'); }
    finally { if (oldSR) Object.defineProperty(globalThis, 'SpeechRecognition', oldSR); if (oldWebkit) Object.defineProperty(globalThis, 'webkitSpeechRecognition', oldWebkit); }
  });
});
