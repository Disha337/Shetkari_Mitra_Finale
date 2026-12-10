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
      const yieldRange = crop.yield?.tonnesPerHa;
      return <article className="crop-plan-card" key={crop.cropId}>
        <h3>{crop.name}</h3>
        {crop.suitability && <p><b>{tr('plan.why')}:</b> {crop.suitability}</p>}
        {crop.soilNote && <p><b>{tr('plan.soil')}:</b> {crop.soilNote}</p>}
        {!!yieldRange && <p><b>{tr('plan.yield')}:</b> {yieldRange.min}–{yieldRange.max} {tr('plan.tonnesPerHa')} ({crop.yield.variety}, {crop.yield.season}). {tr('plan.source')} <a href={crop.yield.source.url} target="_blank" rel="noreferrer">{crop.yield.source.name}, {crop.yield.source.year}</a></p>}
        <p><b>{tr('plan.costLabel')}</b> {crop.cost ? `${rupees(crop.cost.min)}–${rupees(crop.cost.max)} / ${tr('plan.perAcre')}` : tr('plan.costUnavailable')}</p>
        <p><b>{tr('plan.marketPrice')}:</b> {crop.marketPrice ? `${rupees(crop.marketPrice.pricePerQuintal)} / ${tr('plan.quintal')} (${crop.marketPrice.asOf})` : tr('plan.marketUnavailable')}</p>
        <p><b>{tr('plan.grossRevenue')}:</b> {crop.grossRevenue ? `${rupees(crop.grossRevenue.min)}–${rupees(crop.grossRevenue.max)}` : tr('plan.revenueUnavailable')}</p>
        {!!crop.assumptions?.length && <p><b>{tr('plan.assumptions')}:</b> {crop.assumptions.join(' ')}</p>}
        {!!crop.missing?.length && <p><b>{tr('plan.missing')}:</b> {crop.missing.join(' ')}</p>}
        {!!crop.risks?.length && <p><b>{tr('plan.risks')}:</b> {Array.isArray(crop.risks) ? crop.risks.join(' ') : crop.risks}</p>}
        {crop.source?.url && <p className="small">{tr('plan.source')} <a href={crop.source.url} target="_blank" rel="noreferrer">{crop.source.name}, {crop.source.year}</a></p>}
        {saved?.count > 0 && <p className="small"><b>{tr('plan.ownRecords')}:</b> {tr('plan.recordedExpense')} {rupees(saved.expense)} · {tr('plan.recordedIncome')} {rupees(saved.income)}</p>}
      </article>;
    })}
    {!crops.length && <article className="crop-plan-card"><p>{tr('plan.noOptions')}</p>{(plan.unavailable || []).map((item) => <p className="small" key={item}>{item}</p>)}</article>}
    {plan.caveats && <p className="small">{plan.caveats}</p>}
    <p className="small">{tr('plan.expertLine')}</p>
    <p className="atext">{summary}</p>
    <SpeechBar tr={tr} lang={lang} />
  </section>;
}
