/** Preliminary rules only. Final eligibility always belongs to the scheme authority. */
export function evaluateSchemes(a = {}) {
  const r = [];
  const add = (id, reasonKey) => r.push({ id, status: 'may', reasonKey });
  if (a.role === 'owner') add('pm_kisan', 'schemes.reason.pmKisan');
  if (['owner', 'tenant', 'sharecropper'].includes(a.role)) add('pmfby', 'schemes.reason.pmfby');
  if (['owner', 'tenant', 'sharecropper'].includes(a.role)) add('kcc', 'schemes.reason.kcc');
  if (a.role !== 'none') add('soil_health_card', 'schemes.reason.soil');
  if (a.state === 'MH' && a.role === 'owner') add('namo_shetkari', 'schemes.reason.namo');
  if (a.activity === 'solar') add('pm_kusum', 'schemes.reason.kusum');
  if (a.role === 'owner' && a.land === 'up_to_2' && a.age === '18_40') add('pm_kmy', 'schemes.reason.kmy');
  if (a.activity === 'sell') add('enam', 'schemes.reason.enam');
  return r;
}
