import { normalize } from '../lib/parser.js';
import { CROPS } from './crops.js';
import { PROBLEMS } from './problems.js';
import { SAFETY } from './safety.js';
import { getAgronomy } from './agronomy.js';
import { chemicalText } from './pesticides.js';
import { regionOf, REGION_MR } from './districts.js';

const score = (toks, item, joined) => item.stems.reduce((b, s) => {
  const x = s.toLowerCase();
  const hit = x.includes(' ') ? joined.includes(x) : toks.some((t) => t.startsWith(x));
  return hit ? Math.max(b, x.length) : b; }, 0);
const rank = (toks, list) => list.map((item) => ({ item, s: score(toks, item, toks.join(' ')) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).map((r) => r.item);

/** Search crops/problems by Marathi, English or Latin-script spelling. */
export function lookup(text) {
  const toks = normalize(text).split(' ').filter(Boolean);
  return { crops: rank(toks, CROPS), problems: rank(toks, PROBLEMS) };
}
/** Pest/disease/crop answer. Never confirms a diagnosis; chemical text comes ONLY from the verified pesticide module. */
export function kbAnswer(text) {
  const { crops, problems } = lookup(text); const c = crops[0], p = problems[0];
  if (!c && !p) return null;
  const head = c ? `ओळखलेले पीक: ${c.mr} (${c.en}, ${c.sci}). ` : 'पीक ओळखता आले नाही. ';
  if (!p && c) {
    const t = normalize(text).split(' '); const key = Object.keys(ASK).find((k) => ASK[k].some((s) => t.some((x) => x.startsWith(s))));
    if (key) { const fl = getAgronomy(c.id)[key];
      return fl.value !== null ? `${head}${fieldText(fl)} ${SAFETY.prelim} ${SAFETY.kvk}` : `${head}याची पडताळलेली माहिती सध्या माझ्याकडे नाही, म्हणून मी आकडे सांगत नाही. जिल्हा, जमीन आणि वाणानुसार हे बदलते. ${SAFETY.kvk}`; }
  }
  if (!p) return `${head}श्रेणी: ${c.category}, हंगाम: ${c.season} (सामान्य माहिती, पडताळलेली नाही; तुमच्या भागानुसार बदलू शकते). कोणता त्रास आहे ते सांगा, उदा. पाने पिवळी, डाग, अळी. ${SAFETY.kvk}`;
  const sci = p.sci ? ` (${p.sci})` : '';
  return `${head}संभाव्य कारण (निश्चित नाही): ${p.mr} — ${p.en}${sci}. त्याची सामान्य लक्षणे: ${p.symptoms} इतर कारणेही असू शकतात. आत्ता सुरक्षित उपाय: ${p.nonChem} अधिक माहिती हवी: पिकाचे वय/अवस्था, समस्या कधीपासून, ओलिताचे की कोरडवाहू, आधी कोणते औषध वापरले का, आणि तुमचा जिल्हा. ${chemicalText(c ? c.id : null, p.id)} ${SAFETY.label} ${SAFETY.prelim} (माहितीची स्थिती: पडताळलेली नाही.) ${SAFETY.kvk}`;
}
const STATUS_MR = { verified: 'पडताळलेली माहिती', 'source-accessed': 'स्रोत दस्तऐवज वाचला आहे, पण तो जुना असू शकतो; तुमच्या जिल्ह्यासाठी KVK कडून खात्री करा' };
const fieldText = (v) => `${v.value}${v.conditions ? ` (अटी: ${v.conditions})` : ''} [स्रोत: ${v.source}; स्थिती: ${STATUS_MR[v.status] || 'पडताळलेली नाही'}]`;
const ASK = { seedRate: ['बियाण', 'seed'], spacing: ['अंतर', 'spacing'], varieties: ['वाण', 'variet'], landPreparation: ['मशागत', 'नांगरट', 'वखर'] };
const TOPIC_MR = { seedRate: 'बियाणे प्रमाण', spacing: 'लागवडीचे अंतर', varieties: 'वाण', landPreparation: 'पूर्वमशागत', commonPests: 'प्रमुख किडी', commonDiseases: 'प्रमुख रोग', irrigation: 'पाणी व्यवस्थापन', fertilizer: 'खत व्यवस्थापन', sowing: 'पेरणी/लागवड', weeding: 'तण नियंत्रण', spraying: 'फवारणी', harvesting: 'काढणी' };
const TOPIC_FIELD = { seedRate: 'seedRate', spacing: 'spacing', varieties: 'varieties', landPreparation: 'landPreparation', commonPests: 'commonPests', commonDiseases: 'commonDiseases', irrigation: 'irrigation', fertilizer: 'fertilizerManagement', sowing: 'sowingWindow', weeding: 'weedManagement', harvesting: 'harvesting' };
/** "How much water / which fertilizer ..." questions. Asks district ONLY when region-specific data exists and district is unknown. */
export function practiceAnswer(cropId, topic, district = null, skipAsk = false) {
  const c = CROPS.find((x) => x.id === cropId), a = getAgronomy(cropId);
  const head = `ओळखलेले पीक: ${c.mr} (${c.en}). विषय: ${TOPIC_MR[topic]}. `;
  if (topic === 'spraying') return { reply: `${head}फवारणी करावी का हे कीड/रोगाची खात्री, पिकाची अवस्था आणि हवामान (वारा, पावसाची शक्यता, उष्णता) यावर अवलंबून आहे. कोणती कीड किंवा रोग आहे ते सांगा, किंवा "हवामान" म्हणा. ${SAFETY.label} ${SAFETY.prelim} ${SAFETY.kvk}` };
  const f = a[TOPIC_FIELD[topic]]; const region = district ? regionOf(district) : null;
  if (!skipAsk && !region && Object.keys(f.byRegion || {}).length > 1) return { needsDistrict: true, reply: `${head}हे जिल्ह्यानुसार बदलते. तुमचा जिल्हा कोणता?` };
  const v = (region && f.byRegion?.[region]) || (f.value !== null ? f : null);
  const fu = topic === 'commonPests' || topic === 'commonDiseases' ? ' तुम्हाला कोणती लक्षणे दिसतात? (पाने पिवळी, डाग, अळी, पाने वळणे…) लक्षणांवरून मी फक्त शक्यता सांगू शकतो, निश्चित निदान नाही.' : '';
  const ss = a.sowingSeason;
  const season = topic === 'sowing' ? `पेरणीचा सामान्य हंगाम: ${ss.value} (${ss.status === 'unverified' ? 'अंतर्गत वर्गीकरण, पडताळलेले नाही' : `स्रोत: ${ss.source}`}). ` : '';
  if (v) return { reply: `${head}${fieldText(v)}${region ? ` विभाग: ${REGION_MR[region]}.` : ''}${fu} ${SAFETY.prelim} ${SAFETY.kvk}` };
  return { reply: `${head}${season}याची पडताळलेली माहिती सध्या माझ्याकडे नाही, म्हणून मी आकडे किंवा प्रमाण सांगत नाही. हे माती, हवामान, पिकाची अवस्था, पाण्याची उपलब्धता आणि जिल्ह्यानुसार बदलते. अचूक सल्ल्यासाठी पिकाचे वय, जिल्हा, जमिनीचा प्रकार आणि ओलिताचे की कोरडवाहू हे सांगा.${fu} ${SAFETY.kvk}` };
}

/** "कोणती कीड येते / कोणता रोग झाला" with a crop named -> answer from agronomy (or say unavailable) and ask for symptoms. */
export function listAnswer(text) {
  const t = normalize(text).split(' '); if (!t.some((x) => x.startsWith('कोणत'))) return null;
  const key = t.some((x) => x.startsWith('कीड') || x.startsWith('किड')) ? 'commonPests' : t.some((x) => x.startsWith('रोग')) ? 'commonDiseases' : null;
  const c = lookup(text).crops[0]; return key && c ? practiceAnswer(c.id, key).reply : null;
}
