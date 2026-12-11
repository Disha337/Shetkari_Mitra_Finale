import { parse, parseConfirmation } from './parser.js';
import { M, confirmText } from './messages.js';
import { answerRecall, answerLedgerRecall, isLedgerRecall } from './recall.js';
import { startAssist, continueAssist, symptomKnown, NO_RULE } from './cropEngine.js';
import { KB } from './knowledge.js';
import { kbAnswer, lookup, practiceAnswer, listAnswer } from '../crop/engine.js';
import { findDistrict } from '../crop/districts.js';
import { todayISO } from './dateUtils.js';

/** Pure conversation controller (no React/DOM). handle() -> { reply, awaiting, card, saved, action } */
export function createFlow({ store, ledger, today = todayISO, getLang = () => 'mr' }) {
  let mode = 'idle', pending = null, tries = 0, heard = null, assist = null, assistText = '', assistCrop = null, district = null, practice = null;
  const reset = () => { mode = 'idle'; practice = null; pending = null; tries = 0; heard = null; assist = null; };
  const R = (reply, x = {}) => ({ reply, awaiting: null, card: null, ...x });
  const askSlot = (q) => { mode = 'slot'; if (++tries > 3) { reset(); return R('ठीक आहे, नंतर परत सांगा.'); } return R(q, { awaiting: 'slot', card: { pending } }); };
  function evalEntry() {
    if (pending.ambCrop) return askSlot('तुम्ही दोन पिके सांगितली. कोणत्या पिकाला?');
    if (pending.ambAct) return askSlot('तुम्ही दोन कामे सांगितली. कोणते काम केले?');
    if (!pending.crop) return askSlot(M.askCrop);
    if (!pending.activity) return askSlot(M.askActivity);
    mode = 'confirm'; tries = 0;
    return R(confirmText(pending, today()), { awaiting: 'yesno', card: { pending } });
  }
  const ASK_SYM = 'काय त्रास आहे? उदा. पाने पिवळी झाली, पानांवर डाग, किंवा वाढ कमी.';
  function beginAssist(crop, t, first = true) {
    if (!KB[crop]) { reset(); return R(NO_RULE, { unknown: 'noinfo' }); }
    if (!symptomKnown(crop, t)) {
      if (first) { mode = 'assistsym'; assistCrop = crop; return R(ASK_SYM, { awaiting: 'slot' }); }
      reset(); return R(NO_RULE, { unknown: 'noinfo' });
    }
    return assistResult(startAssist(crop, t));
  }
  function doPractice(cropId, topic) {
    const r = practiceAnswer(cropId, topic, district);
    if (r.needsDistrict) { mode = 'practicedistrict'; practice = { cropId, topic }; tries = 0; return R(r.reply, { awaiting: 'slot' }); }
    reset(); return R(r.reply, topic === 'spraying' ? { action: 'weather' } : {});
  }
  function assistResult(r) {
    if (r.done) { reset(); return R(r.reply); }
    mode = 'assist'; assist = r.session; return R(r.reply, { awaiting: 'slot' });
  }
  function handle(text, conf = 1) {
    const dd = findDistrict(text); if (dd) district = dd;
    if (mode === 'heard') {
      const c = parseConfirmation(text);
      if (c === 'yes') { const t = heard; reset(); return handle(t, 1); }
      if (c === 'no') { reset(); return R('ठीक आहे, कृपया परत सांगा.'); }
      return R(M.askYesNo, { awaiting: 'yesno' });
    }
    if (conf < 0.6) { heard = text; mode = 'heard'; return R(`तुम्ही असं म्हणालात का: ${text}?`, { awaiting: 'yesno' }); }
    if (mode === 'confirm') {
      const c = parseConfirmation(text);
      if (c === 'yes') { const saved = store.add(pending); reset(); return R('नोंद जतन केली.', { saved, code: 'saved' }); }
      if (c === 'no') { reset(); return R('ठीक आहे, नोंद रद्द केली.', { code: 'cancelled' }); }
      if (++tries > 3) { reset(); return R('ठीक आहे, नोंद रद्द केली.'); }
      return R(M.askYesNo, { awaiting: 'yesno', card: { pending } });
    }
    if (mode === 'slot') {
      const q = parse(text, today());
      if (q.crop) { pending.crop = q.crop; pending.ambCrop = false; }
      if (q.activity) { pending.activity = q.activity; pending.ambAct = false; }
      if (q.dateFound) pending.date = q.date;
      if (q.ordinal) pending.ordinal = q.ordinal;
      return evalEntry();
    }
    if (mode === 'practicecrop') {
      const c = lookup(text).crops[0];
      if (!c) { if (++tries > 3) { reset(); return R(NO_RULE); } return R(M.askCrop, { awaiting: 'slot' }); }
      const t = practice.topic; reset(); return doPractice(c.id, t);
    }
    if (mode === 'practicedistrict') {
      const { cropId, topic } = practice;
      if (!district) { if (++tries > 2) { reset(); return R(practiceAnswer(cropId, topic, null, true).reply); } return R('कृपया जिल्ह्याचे नाव सांगा.', { awaiting: 'slot' }); }
      reset(); return doPractice(cropId, topic);
    }
    if (mode === 'assistsym') { const c = assistCrop; reset(); return beginAssist(c, text, false); }
    if (mode === 'assist') return assistResult(continueAssist(assist, text));
    if (mode === 'assistcrop') {
      const q = parse(text, today());
      if (!q.crop) { if (++tries > 3) { reset(); return R(NO_RULE); } return R(M.askCrop, { awaiting: 'slot' }); }
      const t = assistText; reset(); return beginAssist(q.crop, t);
    }
    const p = parse(text, today());
    if (p.intent === 'recall') return R(isLedgerRecall(text) ? answerLedgerRecall(text, ledger?.list?.() || [], today(), getLang(), p.crop) : answerRecall(p, store.list(), today(), getLang()));
    if (p.intent === 'practice_question') {
      const c = lookup(text).crops[0];
      if (!c) { mode = 'practicecrop'; practice = { topic: p.topic }; tries = 0; return R(M.askCrop, { awaiting: 'slot' }); }
      return doPractice(c.id, p.topic);
    }
    if (p.intent === 'weather') return R('हवामान पाहतो.', { action: 'weather' });
    if (p.intent === 'crop_question') {
      { const g = listAnswer(text); if (g) return R(g); }
      if (!p.crop || !KB[p.crop]) { const k = kbAnswer(text); if (k) return R(k); }
      if (!p.crop) { mode = 'assistcrop'; assistText = text; tries = 0; return R(M.askCrop, { awaiting: 'slot' }); }
      return beginAssist(p.crop, text);
    }
    if (p.intent === 'entry') {
      pending = { crop: p.crop, activity: p.activity, date: p.date, ordinal: p.ordinal, ambCrop: !!p.ambiguous.crop, ambAct: !!p.ambiguous.activity };
      tries = 0; return evalEntry();
    }
    { const k = kbAnswer(text); if (k) return R(k); }
    return R('मला समजले नाही. उदा. "कापसाला फवारणी केली" असे सांगा.', { unknown: 'unclear' });
  }
  /** Editable confirmation card: patch crop/activity/date while an entry is pending. */
  function edit(patch = {}) {
    if (!pending || (mode !== 'confirm' && mode !== 'slot')) return null;
    for (const k of ['crop', 'activity', 'date']) if (patch[k]) pending[k] = patch[k];
    if (patch.crop) pending.ambCrop = false; if (patch.activity) pending.ambAct = false;
    if (pending.crop && pending.activity && pending.date) { mode = 'confirm'; tries = 0; }
    return { pending: { ...pending }, ready: mode === 'confirm' };
  }
  /** Explicit save from the card button. Saves at most once: mode leaves 'confirm' immediately. */
  function confirm() {
    if (mode !== 'confirm' || !pending?.crop || !pending?.activity || !pending?.date) return null;
    const saved = store.add(pending); reset(); return R('नोंद जतन केली.', { saved, code: 'saved' });
  }
  function cancel() { const had = !!pending; reset(); return had ? R('ठीक आहे, नोंद रद्द केली.', { code: 'cancelled' }) : null; }
  return { handle, reset, edit, confirm, cancel, get mode() { return mode; }, get pending() { return pending ? { ...pending } : null; } };
}
