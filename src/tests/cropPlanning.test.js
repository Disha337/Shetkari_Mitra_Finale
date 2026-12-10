import { describe, it, expect } from 'vitest';
import { detectCropPlanningQuestion, cropIdFromName } from '../lib/cropPlanning.js';

describe('crop planning intent', () => {
  it.each([
    ['Which crop should I grow now with less water?', 'low', null],
    ['आता कोणते पीक करावे? फायदा राहील आणि पाणी कमी आहे', 'low', 'profit_interested'],
    ['अभी कौन सी फसल लगाएँ? कम खर्च में जल्दी तैयार हो', null, 'low_cost'],
  ])('detects crop planning and stated constraints in %s', (question, water, goal) => {
    const result = detectCropPlanningQuestion(question); expect(result).not.toBeNull();
    if (question.startsWith('अभी')) expect(result.goal).toBe('low_cost'); else expect(result.waterSituation).toBe(water);
    if (goal === 'profit_interested') expect(result.goal).toBe(goal);
  });
  it('does not route ordinary crop questions to crop planning and resolves local crop names', () => {
    expect(detectCropPlanningQuestion('What is a maize leaf symptom?')).toBeNull();
    expect(cropIdFromName('प्याज')).toBe('onion'); expect(cropIdFromName('Maize')).toBe('maize'); expect(cropIdFromName('unknown plant')).toBeNull();
  });
});
