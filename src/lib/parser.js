import { parseDate } from './dateUtils.js';
import { detectCropPlanningQuestion } from './cropPlanning.js';

const DIG = '०१२३४५६७८९';
export const normalize = (t) => String(t || '').toLowerCase()
  .replace(/[०-९]/g, (c) => DIG.indexOf(c))
  .replace(/[?.,!।"'()]/g, ' ').replace(/\s+/g, ' ').trim();

// Stems are matched at the START of a token so inflections (कापसाला, मक्याला) work.
export const CROPS = {
  cotton: ['कापू', 'कापस', 'कपाशी', 'कॉटन', 'कॉट्न', 'कपास', 'cotton', 'kapus', 'kapas'],
  maize: ['मका', 'मक्य', 'मकई', 'maize', 'corn', 'makka'],
  sugarcane: ['ऊस', 'उस', 'sugarcane', 'cane', 'ussa'],
  jowar: ['ज्वारी', 'जोंधळ', 'jowar'],
  wheat: ['गहू', 'गव्ह', 'wheat', 'gahu'],
  tomato: ['टोमॅटो', 'टमाटर', 'tomato'],
  onion: ['कांद', 'प्याज', 'प्याज़', 'onion', 'kanda'],
  soybean: ['सोयाबीन', 'सोयाबिन', 'soybean', 'soya'],
  brinjal: ['वांगी', 'वांग्य', 'वांगं', 'brinjal'],
  vegetable: ['भाजीपाला', 'भाजी', 'सब्जी', 'vegetable'],
};
export const ACTIVITIES = {
  sowing: ['पेरणी', 'पेरल', 'पेरले', 'लागवड', 'लावल', 'लावले', 'sowing', 'sow', 'plant'],
  irrigation: ['पाणी', 'सिंचन', 'वॉटर', 'ओलित', 'water', 'irrigat'],
  fertilizer: ['खत', 'fertilizer', 'fertiliser', 'युरिया', 'डीएपी', 'urea', 'dap'],
  spraying: ['फवारणी', 'फवारल', 'फवारा', 'फवारू', 'स्प्रे', 'spray', 'sprayed', 'spraying'],
  weeding: ['तण', 'निंद', 'weeding', 'weed'],
  harvesting: ['काढणी', 'कापणी', 'तोडणी', 'तोडल', 'harvest'],
  ploughing: ['नांगर', 'नांगरणी', 'plough', 'plowing', 'ploughing'],
  labour: ['मजूर', 'मजुर', 'मजुरी', 'कामगार', 'labour', 'labor', 'wages'],
  inspection: ['पाहणी', 'निरीक्षण', 'तपासणी', 'देखभाल', 'inspection', 'checked'],
};
const ORD = { 'पहिल': 1, 'दुसर': 2, 'तिसर': 3, 'चौथ': 4 };
const WEATHER = ['हवामान', 'weather', 'पाऊस', 'पावस', 'वारा'];
const SYMPTOM = ['पिवळ', 'डाग', 'सुकत', 'सुकल', 'खुंट', 'वाढ', 'रोग', 'अळी', 'सल्ला', 'कीड', 'किड', 'yellow'];
// Past-tense verbs => the farmer is reporting/recalling work. Advice markers => the farmer is asking how/how much/which.
const PAST = ['दिल', 'केल', 'टाकल', 'मारल', 'पेरल', 'लावल', 'काढल', 'फवारल', 'केले', 'sprayed', 'spraying', 'kela', 'keli', 'kiya', 'diya'];
const ADVICE = ['द्याव', 'द्यायच', 'करावी', 'करावे', 'करावा', 'किती', 'केव्हा', 'कोणत', 'कसे', 'कसं', 'लागत', 'गरज'];
// Farming-practice topic words (not diary activities): seed, spacing, varieties, land preparation.
const TOPICS = { seedRate: ['बियाण', 'seed'], spacing: ['अंतर', 'spacing'], varieties: ['वाण', 'variet'], landPreparation: ['मशागत', 'नांगरट', 'वखर'] };
const WEEK = ['मागच्या', 'मागील', 'गेल्या', 'last'];
// Use explicit historical/time phrasing, never punctuation alone, to route to local recall.
const RECALL = ['कधी', 'केव्हा', 'किती', 'कब', 'आखिरी', 'शेवट'];
const HISTORY = ['वही', 'नोंद', 'रेकॉर्ड', 'diary', 'record', 'history'];
const LAST = ['शेवट'];
const MONEY = ['खर्च', 'उत्पन्न', 'आमदनी', 'income', 'expense', 'expenses', 'spend', 'spent', 'cost', 'पैसे', 'रक्कम', 'transaction'];
const CROP_PROTECTION = [
  'pest', 'insect', 'worm', 'caterpillar', 'aphid', 'thrips', 'fungicide', 'fungus', 'fungal', 'herbicide', 'weed', 'pesticide', 'insecticide', 'crop protection', 'ipm', 'cibrc', 'cib&rc', 'registered', 'registration', 'approved', 'label', 'spray', 'spraying', 'safety', 'precaution',
  'कीड', 'किड', 'कीटक', 'किटक', 'अळी', 'बोंडअळी', 'तुडतुडे', 'थ्रिप्स', 'कीटकनाशक', 'किटकनाशक', 'बुरशी', 'बुरशीनाशक', 'रोग', 'डाग', 'पिवळ', 'तणनाशक', 'तण', 'फवारणी', 'फवार', 'औषध', 'कीडनियंत्रण', 'एकात्मिक', 'आयपीएम', 'नोंदणीकृत', 'नोंदणी', 'मान्य', 'लेबल', 'सुरक्षा', 'काळजी', 'खबरदारी', 'वापरता',
  'कीट', 'कीड़े', 'कीटाणु', 'इल्ली', 'मक्खी', 'सफेदमक्खी', 'सफेद मक्खी', 'फफूंद', 'फफूंदनाशक', 'रोग', 'धब्बे', 'पीले', 'खरपतवार', 'खरपतवारनाशक', 'छिड़काव', 'कीटनाशक', 'दवा', 'एकीकृत', 'आईपीएम', 'पंजीकृत', 'पंजीकरण', 'स्वीकृत', 'लेबल', 'सुरक्षा', 'सावधानी', 'इस्तेमाल',
  'keet', 'keeda', 'kida', 'ali', 'kida-nashak', 'keetnashak', 'aushadh', 'favarn', 'fawarn', 'favarni', 'dav', 'rog', 'dag', 'tannashak', 'tana', 'suraksha', 'label vach', 'ipm', 'cibrc', 'cib&rc', 'registered',
];
const YES = ['हो', 'होय', 'बरोबर', 'बरोबर आहे', 'जतन करा', 'सेव्ह करा', 'हा', 'हां', 'हाँ', 'सही है', 'सेव करें', 'yes', 'confirm', 'save it', 'correct', 'ho', 'ok'];
const NO = ['नाही', 'नाहीं', 'नहीं', 'नको', 'चूक', 'चुकीचे', 'चुकीचं', 'no', 'nahi', 'cancel', 'थांबा', 'रुकिए'];
const hasPhrase = (text, values) => values.some((word) => (` ${text} `).includes(` ${normalize(word)} `));
const onlyPhrases = (text, values) => {
  let rest = ` ${text} `;
  for (const phrase of [...values].sort((a, b) => b.length - a.length)) rest = rest.replaceAll(` ${normalize(phrase)} `, ' ');
  return !rest.trim();
};

const has = (tokens, stems) => tokens.some((t) => stems.some((s) => t.startsWith(s)));
const findAll = (tokens, table) => Object.keys(table).filter((k) => has(tokens, table[k]));

/** 'yes' | 'no' | null. Mixed yes/no and amount-plus-yes are deliberately unclear. */
export function parseConfirmation(text) {
  const value = normalize(text); const yes = hasPhrase(value, YES); const no = hasPhrase(value, NO);
  const numberWords = ['एक','दोन','तीन','चार','पाच','सहा','सात','आठ','नऊ','दहा','हजार','लाख','one','two','three','four','five','six','seven','eight','nine','ten','thousand','lakh'];
  const hasNumber = /\d/u.test(value) || hasPhrase(value, numberWords);
  if ((yes && no) || (yes && hasNumber)) return null;
  if (no) return 'no';
  if (yes && onlyPhrases(value, [...YES, 'कृपया', 'please'])) return 'yes';
  return null;
}

export function parse(text, today) {
  const norm = normalize(text);
  const tokens = norm ? norm.split(' ') : [];
  const crops = findAll(tokens, CROPS);
  // तणनाशक (herbicide) is spraying, not weeding
  const actTokens = tokens.filter((t) => !t.startsWith('तणनाशक'));
  const acts = findAll(actTokens, ACTIVITIES);
  if (tokens.some((t) => t.startsWith('तणनाशक')) && !acts.includes('spraying')) acts.push('spraying');
  const { date, found } = parseDate(tokens, today);
  let ordinal = null;
  for (const t of tokens) for (const k of Object.keys(ORD)) if (t.startsWith(k)) ordinal = ORD[k];
  const m = norm.match(/(\d+)\s*री/);
  if (!ordinal && m) ordinal = Number(m[1]);

  const base = {
    text, crop: crops.length === 1 ? crops[0] : null, activity: acts.length === 1 ? acts[0] : null,
    date, dateFound: found, ordinal,
    ambiguous: { crop: crops.length > 1 ? crops : null, activity: acts.length > 1 ? acts : null },
  };
  const topicKey = Object.keys(TOPICS).find((k) => has(tokens, TOPICS[k])) || null;
  const week = tokens.some((t) => WEEK.includes(t)) && tokens.some((t) => t.startsWith('आठवड'));
  const protectionQuery = has(tokens, CROP_PROTECTION);
  const planningQuery = Boolean(detectCropPlanningQuestion(text));
  const financialSummaryWords = ['किती', 'कितना', 'कितने', 'total', 'एकूण', 'कुल', 'how', 'much'];
  const financePast = has(tokens, ['झाल', 'हुआ', 'हुई', 'गया', 'गई', 'did', 'spent', 'paid', 'received', 'earned']);
  const financePeriod = /(?:या|इस)\s*महिन|this\s+month|this\s+week|या\s*वर्ष|इस\s*साल/u.test(norm);
  const financePersonal = /\b(?:i|my|we|our|did\s+i|have\s+i)\b|मी|माझ|आपल्या|मैंने|मेरा|मेरे|मेरी|हमने/u.test(String(text));
  const futureEstimate = /येईल|येणार|आएगा|आएगी|होगा|होगी|will\s+cost|expected\s+cost|estimate|योजना/u.test(norm);
  const financialRecordQuery = has(tokens, MONEY) && !futureEstimate && (
    (has(tokens, financialSummaryWords) && (financePast || financePeriod || financePersonal))
    || (has(tokens, ['उत्पन्न', 'आमदनी', 'income']) && has(tokens, ['एकूण', 'कुल', 'total']))
  );
  const explicitHistory = has(tokens, [...RECALL, ...HISTORY, ...LAST]) || /\b(?:when did i|when was|what did i|last time|latest)\b/i.test(String(text));
  const activityStatement = acts.length > 0 && (has(tokens, PAST) || (found && !has(tokens, ADVICE)));
  const financialMention = has(tokens, MONEY);
  let intent = 'unknown';
  if (has(tokens, WEATHER)) intent = 'weather';
  else if (financialRecordQuery) intent = 'recall';
  else if (planningQuery) intent = 'crop_planning';
  else if (has(tokens, SYMPTOM) && acts.length === 0) intent = 'crop_question';
  else if ((topicKey || (acts.length === 1 && has(tokens, ADVICE))) && !has(tokens, PAST)) intent = 'practice_question';
  else if (protectionQuery && !explicitHistory && !activityStatement && !financialMention) intent = 'crop_protection';
  else if (has(tokens, MONEY) || (has(tokens, RECALL) && !(acts.length > 0 && found))
    || (has(tokens, ['काय']) && (has(tokens, PAST) || week || has(tokens, HISTORY)))
    || (has(tokens, ['कोणत', 'which']) && has(tokens, PAST) && crops.length > 0)
    || (week && has(tokens, PAST))
    || (/\b(?:when did i|when was|what did i|last time|latest)\b/i.test(String(text)))
    || (has(tokens, LAST) && !found)) intent = 'recall';
  else if (acts.length > 0) intent = 'entry';
  const missing = [];
  if (intent === 'entry') {
    if (!base.crop && !base.ambiguous.crop) missing.push('crop');
    if (!base.activity && !base.ambiguous.activity) missing.push('activity');
  }
  return { ...base, intent, missing, topic: intent === 'practice_question' ? (topicKey || acts[0]) : null, rangeDays: week ? 7 : null };
}
