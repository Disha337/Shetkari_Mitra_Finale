// This table is intentionally unverified and contains no product or dose information.
// Populate actives only after review against an authoritative source, as described in README.md.
export const ADVISORIES = [
  {
    crop: 'maize', problem: 'fall armyworm',
    symptoms: 'Look for irregular leaf feeding, window-like leaf damage and frass near the whorl; these signs are not a confirmed diagnosis.',
    stageNotes: 'Crop age and the extent of affected plants can change the appropriate advice; ask for these details before final recommendations when relevant.',
    nonChemicalSteps: ['Scout several parts of the field and inspect whorls.', 'Remove and safely destroy heavily affected plant parts when practical.', 'Use locally recommended cultural and biological practices after confirmation with an agriculture officer.'],
    actives: [], source: { name: null, year: null, page: null, url: null }, reviewedBy: null, lastChecked: null, verified: false,
  },
  {
    crop: 'gram', problem: 'gram pod borer',
    symptoms: 'Inspect flowers and pods for feeding holes, frass and larvae; similar damage can have other causes.',
    stageNotes: 'Flowering or pod stage and the affected area matter; ask about crop stage before final recommendations when relevant.',
    nonChemicalSteps: ['Scout plants across the field, including flowers and pods.', 'Remove visibly damaged pods where feasible.', 'Ask the local agriculture officer about locally suitable cultural and biological practices.'],
    actives: [], source: { name: null, year: null, page: null, url: null }, reviewedBy: null, lastChecked: null, verified: false,
  },
  {
    crop: 'onion', problem: 'onion thrips',
    symptoms: 'Look for silvery streaks, leaf scarring and tiny insects in leaf folds; confirm by close field inspection.',
    stageNotes: 'Crop age, leaf condition and spread through the field affect next steps; ask for these details when relevant.',
    nonChemicalSteps: ['Inspect leaf folds and compare affected and unaffected plants.', 'Keep the field and nearby field edges under regular observation.', 'Use only locally recommended cultural practices after expert confirmation.'],
    actives: [], source: { name: null, year: null, page: null, url: null }, reviewedBy: null, lastChecked: null, verified: false,
  },
  {
    crop: 'cotton', problem: 'cotton bollworm',
    symptoms: 'Inspect squares, flowers and bolls for holes, frass and larvae; several pests can cause similar injury.',
    stageNotes: 'Crop stage and the proportion of affected squares or bolls matter; ask for these details before final recommendations when relevant.',
    nonChemicalSteps: ['Scout multiple field locations and inspect flowers and bolls.', 'Record the affected area and changes over time.', 'Ask an agriculture officer or KVK about locally suitable non-chemical options.'],
    actives: [], source: { name: null, year: null, page: null, url: null }, reviewedBy: null, lastChecked: null, verified: false,
  },
  {
    crop: 'tomato', problem: 'tomato fruit borer',
    symptoms: 'Look for fruit entry holes, frass and larvae; confirm the pest in the field before deciding on treatment.',
    stageNotes: 'Fruit stage and the share of damaged plants or fruits affect advice; ask for these details when relevant.',
    nonChemicalSteps: ['Inspect fruits and nearby leaves across the field.', 'Remove and safely dispose of damaged fruits where practical.', 'Ask the local agriculture officer about cultural and biological options.'],
    actives: [], source: { name: null, year: null, page: null, url: null }, reviewedBy: null, lastChecked: null, verified: false,
  },
];

const MATCHERS = [
  { crop: 'maize', cropRe: /maize|corn|मका|मक्य|मकई/u, problemRe: /fall\s*armyworm|armyworm|लष्करी\s*अळी|अळी|caterpillar|leaf\s*eating/u },
  { crop: 'gram', cropRe: /gram|chickpea|chana|हरभरा|चना/u, problemRe: /pod\s*borer|शेंग\s*अळी|फली\s*छेदक|अळी|caterpillar/u },
  { crop: 'onion', cropRe: /onion|कांद|प्याज/u, problemRe: /thrips|थ्रिप्स|तुडतुडे|अळी/u },
  { crop: 'cotton', cropRe: /cotton|कापूस|कापस|कपास/u, problemRe: /bollworm|pink\s*worm|बोंड\s*अळी|अळी|caterpillar/u },
  { crop: 'tomato', cropRe: /tomato|टोमॅटो|टमाटर/u, problemRe: /fruit\s*borer|फल\s*छेदक|फळ\s*पोखरण|अळी|caterpillar/u },
];

/** Return only entries whose crop and problem are both present in the question. */
export function matchAdvisories(question, entries = ADVISORIES) {
  const text = String(question || '').toLowerCase();
  return entries.filter((entry) => {
    const rule = MATCHERS.find((candidate) => candidate.crop === entry.crop);
    return rule?.cropRe.test(text) && rule.problemRe.test(text);
  });
}

export function isCropProblemQuestion(question) {
  const text = String(question || '').toLowerCase();
  return /pest|thrips|aphid|whitefly|disease|insect|worm|caterpillar|fungus|fungal|weed|symptom|problem|fungicide|herbicide|pesticide|insecticide|spray|ipm|registered|registration|label|अळी|कीड|किड|रोग|डाग|त्रास|कीटकनाशक|बुरशीनाशक|तणनाशक|फवार|नोंदण|लेबल|कीट|कीटनाशक|फफूंद|खरपतवार|छिड़काव|पंजीकृत|आईपीएम|समस्या|keet|keeda|kida|favar|aushadh|ipm/u.test(text);
}
