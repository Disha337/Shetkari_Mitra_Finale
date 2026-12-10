// Pesticide framework. PESTICIDES is intentionally EMPTY: no product/label has been verified against CIB&RC or a label.
// A record is shown ONLY if every field below is filled AND status === 'verified' AND registeredCropPest === true.
export const NOT_VERIFIED_MR = 'या पिकासाठी आणि किडीसाठी योग्य नोंदणीकृत औषधाची माहिती सध्या पडताळलेली नाही. कृपया कृषी अधिकारी किंवा KVK यांचा सल्ला घ्या.';
export const REQUIRED = ['crop', 'problem', 'activeIngredient', 'formulation', 'registeredCropPest', 'labelDose', 'applicationMethod', 'phi', 'safety', 'source', 'verifiedOn', 'status'];
/* record shape: { crop:'cotton', problem:'whitefly', activeIngredient, formulation, registeredCropPest:true, labelDose,
   applicationMethod, phi, safety, source, verifiedOn:'YYYY-MM-DD', status:'verified' } */
export const PESTICIDES = [];
export const isDisplayable = (r) => !!r && r.status === 'verified' && r.registeredCropPest === true && REQUIRED.every((k) => r[k] !== null && r[k] !== undefined && r[k] !== '');
export const recommendationsFor = (crop, problem, list = PESTICIDES) => list.filter((r) => r.crop === crop && r.problem === problem && isDisplayable(r));
export function chemicalText(crop, problem, list = PESTICIDES) {
  const recs = recommendationsFor(crop, problem, list);
  if (!recs.length) return NOT_VERIFIED_MR;
  return recs.map((r) => `पडताळलेली शिफारस (तारीख ${r.verifiedOn}, स्रोत: ${r.source}): सक्रिय घटक ${r.activeIngredient} (${r.formulation}); लेबलनुसार मात्रा: ${r.labelDose}; पद्धत: ${r.applicationMethod}; काढणीपूर्व अंतर (PHI): ${r.phi}; सुरक्षा: ${r.safety}.`).join(' ');
}

// Review log: why no record exists. A source that lists chemicals is NOT enough; registration + label must be verified.
export const REVIEW_LOG = [
  { crop: 'cotton', source: 'cotton-cicr-2006', outcome: 'REJECTED: 2006-07 document lists products since banned/restricted (e.g. endosulfan, monocrotophos); no current CIB&RC/label verification possible here.' },
];
