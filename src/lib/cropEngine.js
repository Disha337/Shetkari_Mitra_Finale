import { KB, SOURCE } from './knowledge.js';
import { normalize, parseConfirmation } from './parser.js';
export const NOTE = 'ही प्राथमिक माहिती आहे, निश्चित निदान नाही.';
export const KVK = 'अधिक माहितीसाठी जवळचे कृषी अधिकारी किंवा कृषी विज्ञान केंद्र (KVK) यांचा सल्ला घ्या.';
export const NO_RULE = `या समस्येसाठी माझ्याकडे माहिती नाही. ${KVK}`;
const step = (s) => {
  const q = s.sym.questions.find((x) => !(x.id in s.ans));
  if (q) { s.last = q; return { done: false, reply: q.q, session: s }; }
  const r = s.sym.rules.find((x) => Object.entries(x.when).every(([k, v]) => s.ans[k] === v));
  return { done: true, reply: `${r.text} ${NOTE} ${KVK} (स्रोत: ${SOURCE})` };
};
const findSym = (crop, text) => { const t = normalize(text).split(' ');
  return Object.values(KB[crop]?.symptoms || {}).find((s) => s.keys.some((k) => t.some((x) => x.startsWith(k)))); };
export const symptomKnown = (crop, text) => !!findSym(crop, text);
export function startAssist(crop, text) {
  const sym = findSym(crop, text);
  return sym ? step({ crop, sym, ans: {}, last: null, retry: 0 }) : { done: true, reply: NO_RULE };
}
export function continueAssist(s, text) {
  const q = s.last; const t = normalize(text).split(' '); let v = null;
  if (q.yn) v = parseConfirmation(text);
  else if (q.num) { const m = normalize(text).match(/\d+/); v = m ? (Number(m[0]) <= q.cut ? 'young' : 'older') : null; }
  else v = Object.keys(q.opts).find((k) => t.some((x) => q.opts[k].some((p) => x.startsWith(p)))) ?? null;
  if (v === null) { if (++s.retry > 2) return { done: true, reply: `उत्तर समजले नाही. ${KVK}` }; return { done: false, reply: q.q, session: s }; }
  s.ans[q.id] = v; s.retry = 0; return step(s);
}
