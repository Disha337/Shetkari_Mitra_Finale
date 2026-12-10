import React from 'react';
import { SpeechBar } from './common.jsx';

const rupees = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

export function CropPlanCard({ plan, tr, lang, summary }) {
  if (!plan) return null;
  const crops = Array.isArray(plan.crops) ? plan.crops : [];
  return <section className="card answer ai crop-plan" aria-label={tr('plan.title')}>
    <div className="tag ai">{tr('ai.label')}</div>
    <h3>{tr('plan.title')}</h3>
    {crops.slice(0, 4).map((crop) => {
      const saved = plan.recordedFinanceByCrop?.[crop.cropId];
      return <article className="crop-plan-card" key={crop.cropId}>
        <h3>{crop.name}</h3>
        <p><b>{tr('plan.why')}:</b> {crop.whySuitable}</p>
        <p><b>{tr('plan.waterNeed')}:</b> {tr(`plan.water.${crop.waterNeed}`)}</p>
        <p><b>{tr('plan.duration')}:</b> {crop.durationDaysMin}–{crop.durationDaysMax} {tr('plan.days')}</p>
        <p><b>{tr('plan.sowingWindow')}:</b> {crop.sowingWindow}</p>
        <p><b>{tr('plan.inputLevel')}:</b> {tr(`plan.input.${crop.inputLevel}`)}</p>
        {!!crop.costHeads?.length && <p><b>{tr('plan.costHeads')}:</b> {crop.costHeads.join(', ')}</p>}
        <p className="small"><b>{tr('plan.costLabel')}</b> {crop.costRangePerAcreMin !== null && crop.costRangePerAcreMax !== null ? `${rupees(crop.costRangePerAcreMin)}–${rupees(crop.costRangePerAcreMax)} / ${tr('plan.perAcre')}` : tr('plan.costUnavailable')}</p>
        <p className="small">{tr('plan.yieldIncomeUnavailable')}</p>
        {!!crop.pestsToWatch?.length && <p><b>{tr('plan.pests')}:</b> {crop.pestsToWatch.join(', ')}</p>}
        <p><b>{tr('plan.fieldCheck')}:</b> {crop.checkFieldAdvice}</p>
        <p><b>{tr('plan.risks')}:</b> {crop.risks}</p>
        {saved?.count > 0 && <p className="small"><b>{tr('plan.ownRecords')}:</b> {tr('plan.recordedExpense')} {rupees(saved.expense)} · {tr('plan.recordedIncome')} {rupees(saved.income)}</p>}
      </article>;
    })}
    {!crops.length && <article className="crop-plan-card"><p>{tr('plan.noOptions')}</p><p className="small">{tr('plan.yieldIncomeUnavailable')}</p></article>}
    {plan.caveats && <p className="small">{plan.caveats}</p>}
    <p className="small">{tr('plan.expertLine')}</p>
    <p className="atext">{summary}</p>
    <SpeechBar tr={tr} lang={lang} />
  </section>;
}
