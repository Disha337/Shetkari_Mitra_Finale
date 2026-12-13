const PLAN_QUESTION = /which\s+(?:crop|crops)\s+(?:should|can)\s+i\s+(?:grow|plant|sow)|what\s+(?:crop|crops)\s+should\s+i\s+(?:grow|plant|sow)|which crop is suitable|crop planning|what should i plant|(?:कांदा|कांद्याचे|कांद्याचं|प्याज|kanda|kandyache|kandyacha).{0,35}(?:आता|आज|इस मौसम|अभी|atta|ata).{0,20}(?:पीक|लागवड|लाव|पेर|करू|घेऊ|karu|lavu)|(?:कांदा|कांद्याचे|प्याज|kanda|kandyache).{0,55}(?:खर्च|उत्पन्न|आमदनी|किती येईल|kharch|utpann)|आता\s*कांदा\s*(?:लावू|पेरू|करू|घेऊ)|(?:या|ह्या)\s*हंगामात\s*कोणते?\s*पीक|कापूस\s*काढल्यानंतर\s*कोणते?\s*पीक|आता?\s*कोणतं?\s*पीक|कोणते\s*पीक\s*(?:करावे|लावावे|पेरावे|घ्यावे)|कोणतं\s*पीक\s*(?:लावू|पेरू|घ्यावं)|कमी\s*पाण्यात\s*कोणते\s*पीक|अभी\s*कौन\s*सी\s*फसल|कौन\s*सी\s*फसल\s*(?:लगाएँ|बोएँ|उगाएँ)|कौनसा\s*फसल/u;
const LOW_WATER = /less\s+water|low\s+water|water\s+scarcity|कम\s*पाणी|पाणी\s*कमी|पाण्याची\s*कमतरता|कमी\s*पाण्यात|कम\s*पानी|पानी\s*कम|कम\s*पानी\s*में/u;
const AMPLE_WATER = /ample\s+water|plenty\s+of\s+water|भरपूर\s*पाणी|जास्त\s*पाणी|पर्याप्त\s*पानी|भरपूर\s*पानी/u;
const MEDIUM_WATER = /medium\s+water|moderate\s+water|मध्यम\s*पाणी|मध्यम\s*पानी/u;
const PROFIT_GOAL = /profit|लाभ|नफा|फायदा|मुनाफा|उत्पन्न|आमदनी|income|revenue/u;
const LOW_COST_GOAL = /low\s*cost|less\s*cost|कमी\s*खर्च|कमी\s*खर्चात|कम\s*खर्च/u;
const SHORT_DURATION_GOAL = /short\s*(?:duration|season)|quick\s*(?:crop|harvest)|लवकर\s*(?:पीक|काढणी)|कमी\s*कालावधी|जल्दी\s*(?:फसल|तैयार)|कम\s*अवधि/u;

export function detectCropPlanningQuestion(input) {
  const text = String(input || '').trim().toLowerCase();
  if (!PLAN_QUESTION.test(text)) return null;
  const waterSituation = LOW_WATER.test(text) ? 'low' : AMPLE_WATER.test(text) ? 'ample' : MEDIUM_WATER.test(text) ? 'medium' : null;
  const goal = PROFIT_GOAL.test(text) ? 'profit_interested' : LOW_COST_GOAL.test(text) ? 'low_cost' : SHORT_DURATION_GOAL.test(text) ? 'short_duration' : null;
  return { waterSituation, goal };
}

const CROP_NAME_ALIASES = {
  cotton: ['cotton', 'कापूस', 'कापस', 'कपास'], sugarcane: ['sugarcane', 'sugar cane', 'ऊस', 'गन्ना'],
  onion: ['onion', 'कांदा', 'कांद्य', 'प्याज'], cucumber: ['cucumber', 'काकडी', 'खीरा'], maize: ['maize', 'corn', 'मका', 'मकई'],
  chilli: ['chilli', 'chili', 'green chilli', 'मिरची', 'मिरच्या', 'मिर्च'],
  jowar: ['jowar', 'sorghum', 'ज्वारी', 'ज्वार'], wheat: ['wheat', 'गहू', 'गेहूं'],
  soybean: ['soybean', 'सोयाबीन'], tomato: ['tomato', 'टोमॅटो', 'टमाटर'],
  brinjal: ['brinjal', 'eggplant', 'वांगी', 'बैंगन'], vegetable: ['vegetable', 'भाजीपाला', 'सब्जी'],
  chickpea: ['chickpea', 'gram', 'chana', 'हरभरा', 'चना'], tur: ['pigeon pea', 'tur', 'तूर', 'अरहर'],
  groundnut: ['groundnut', 'peanut', 'भुईमूग', 'मूंगफली'], bajra: ['bajra', 'pearl millet', 'बाजरी', 'बाजरा'],
};
export function cropIdFromName(value) {
  const name = String(value || '').trim().toLowerCase();
  return Object.entries(CROP_NAME_ALIASES).find(([, aliases]) => aliases.some((alias) => name.includes(alias)))?.[0] || null;
}
