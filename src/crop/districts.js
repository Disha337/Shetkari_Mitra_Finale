// 36 districts of Maharashtra grouped by ADMINISTRATIVE division (geography only, no agronomy claims).
import { normalize } from '../lib/parser.js';
export const REGION_MR = { konkan: 'कोकण', north: 'उत्तर महाराष्ट्र (नाशिक विभाग)', western: 'पश्चिम महाराष्ट्र (पुणे विभाग)', marathwada: 'मराठवाडा', vidarbha: 'विदर्भ' };
// [id, Marathi, region, stems]
const D = [
['mumbai-city','मुंबई शहर','konkan','मुंबई'],['mumbai-suburban','मुंबई उपनगर','konkan','उपनगर'],['thane','ठाणे','konkan','ठाणे|thane'],['palghar','पालघर','konkan','पालघर|palghar'],
['raigad','रायगड','konkan','रायगड|raigad'],['ratnagiri','रत्नागिरी','konkan','रत्नागिरी|ratnagiri'],['sindhudurg','सिंधुदुर्ग','konkan','सिंधुदुर्ग|sindhudurg'],
['nashik','नाशिक','north','नाशिक|nashik|nasik'],['dhule','धुळे','north','धुळे|dhule'],['nandurbar','नंदुरबार','north','नंदुरबार|nandurbar'],['jalgaon','जळगाव','north','जळगाव|jalgaon'],
['ahilyanagar','अहिल्यानगर (अहमदनगर)','north','अहमदनगर|अहिल्यानगर|ahmednagar|ahilyanagar'],
['pune','पुणे','western','पुणे|pune'],['satara','सातारा','western','सातारा|satara'],['sangli','सांगली','western','सांगली|sangli'],['kolhapur','कोल्हापूर','western','कोल्हापूर|kolhapur'],['solapur','सोलापूर','western','सोलापूर|solapur'],
['sambhajinagar','छत्रपती संभाजीनगर (औरंगाबाद)','marathwada','संभाजीनगर|औरंगाबाद|aurangabad|sambhajinagar'],['jalna','जालना','marathwada','जालना|jalna'],['beed','बीड','marathwada','बीड|beed'],
['latur','लातूर','marathwada','लातूर|latur'],['dharashiv','धाराशिव (उस्मानाबाद)','marathwada','धाराशिव|उस्मानाबाद|osmanabad|dharashiv'],['nanded','नांदेड','marathwada','नांदेड|nanded'],
['parbhani','परभणी','marathwada','परभणी|parbhani'],['hingoli','हिंगोली','marathwada','हिंगोली|hingoli'],
['buldhana','बुलढाणा','vidarbha','बुलढाणा|buldhana'],['akola','अकोला','vidarbha','अकोला|akola'],['washim','वाशिम','vidarbha','वाशिम|washim'],['amravati','अमरावती','vidarbha','अमरावती|amravati'],
['yavatmal','यवतमाळ','vidarbha','यवतमाळ|yavatmal'],['nagpur','नागपूर','vidarbha','नागपूर|nagpur'],['wardha','वर्धा','vidarbha','वर्धा|wardha'],['bhandara','भंडारा','vidarbha','भंडारा|bhandara'],
['gondia','गोंदिया','vidarbha','गोंदिया|gondia'],['chandrapur','चंद्रपूर','vidarbha','चंद्रपूर|chandrapur'],['gadchiroli','गडचिरोली','vidarbha','गडचिरोली|gadchiroli'],
];
export const DISTRICTS = D.map(([id, mr, region, st]) => ({ id, mr, region, stems: st.split('|') }));
export const regionOf = (id) => DISTRICTS.find((d) => d.id === id)?.region ?? null;
export function findDistrict(text) {
  const toks = normalize(text).split(' ');
  return DISTRICTS.find((d) => d.stems.some((s) => toks.some((t) => t.startsWith(s.toLowerCase()))))?.id ?? null;
}
